# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

"""Portal jobs and fairs. HR keeps them in Fair Job and Fair Event; jobs.json only fills them once."""

import json

import frappe

DOCTYPE = "Fair Job"
FAIR = "Fair Event"
FIRST_FAIR = {
	"fair_code": "amcham-2026",
	"fair_name": "AmCham Career Expo 2026",
	"badge": "AmCham Expo · 11–12 Dec",
	"start_date": "2026-12-11",
	"end_date": "2026-12-12",
}
SEEDED = "tfair_jobs_seeded"
# opportunity type -> (key the portal uses, job code prefix)
TYPES = {
	"2026 Role": ("vacancies", "TK-"),
	"2027 Talent Pool": ("pool", "TP27-"),
	"Internship": ("internships", "IP-"),
}


def split_lines(text):
	"""One point per line; a bullet or dash pasted from Word at the start of a line is dropped."""
	return [x for x in (l.strip().lstrip("•●▪-–*·").strip() for l in (text or "").splitlines()) if x]


def split_tracks(text):
	tracks = []
	for line in split_lines(text):
		p = [x.strip() for x in line.split("|", 3)] + [""] * 4
		tracks.append({"name": p[0], "months": p[1], "who": p[2], "desc": p[3]})
	return tracks


def _file():
	with open(frappe.get_app_path("tfair", "data", "jobs.json"), encoding="utf-8") as f:
		return json.load(f)


def pool_title(j):
	return j["title"] if j.get("full_title") else f"Future Opportunities – {j['title']}"


def to_portal(r):
	job = {
		"id": r.job_code,
		"title": r.job_title,
		"dept": r.department or "",
		"location": r.location or "",
		"purpose": r.purpose or "",
		"duties": split_lines(r.duties),
		"reqs": split_lines(r.requirements),
	}
	if r.opportunity_type == "Internship":
		job["tracks"] = split_tracks(r.tracks)
	else:
		job["kpis"] = split_lines(r.kpis)
		job.update(section=r.section or "", period=r.period or "")
	return job


def portal_jobs(fair=None):
	"""Open jobs of this fair in the shape the page expects, or None while the Fair Job list has never been filled."""
	if not frappe.db.get_default(SEEDED):
		return None
	src = _file()
	out = {"poolIntro": src["poolIntro"], "about": src["about"], "vacancies": [], "pool": [], "internships": []}
	here = None
	if fair:
		here = set(frappe.get_all("Fair Job Event", filters={"parenttype": DOCTYPE, "fair": fair}, pluck="parent", limit_page_length=0))
	rows = frappe.get_all(
		DOCTYPE,
		filters={"status": "Open"},
		fields=[
			"job_code", "job_title", "opportunity_type", "department", "location", "section", "period",
			"purpose", "duties", "requirements", "kpis", "tracks",
		],
		order_by="sort_order asc, creation asc",
		limit_page_length=0,
	)
	for r in rows:
		if r.opportunity_type in TYPES and (here is None or r.job_code in here):
			out[TYPES[r.opportunity_type][0]].append(to_portal(r))
	return out


def seed_rows():
	src = _file()
	for kind, (key, _prefix) in TYPES.items():
		for n, j in enumerate(src[key], 1):
			yield {
				"doctype": DOCTYPE,
				"job_code": j["id"],
				"job_title": pool_title(j) if key == "pool" else j["title"],
				"opportunity_type": kind,
				"status": "Open",
				"hide_names": j.get("hide_names") or 0,
				"fairs": [{"fair": FIRST_FAIR["fair_code"]}],
				"sort_order": n * 10,
				"department": j["dept"],
				"location": j.get("location") or "",
				"section": j.get("section") or "",
				"period": j.get("period") or "",
				"purpose": j["purpose"],
				"duties": "\n".join(j["duties"]),
				"requirements": "\n".join(j["reqs"]),
				"kpis": "\n".join(j.get("kpis") or []),
				"tracks": "\n".join(
					" | ".join([t["name"], t["months"], t["who"], t.get("desc") or ""]) for t in j.get("tracks") or []
				),
			}


def seed():
	"""Runs on install and on every update, but fills the list only once, so HR's edits are never overwritten."""
	if frappe.db.get_default(SEEDED):
		return
	frappe.db.savepoint("tfair_seed")
	try:
		if not frappe.db.exists(FAIR, FIRST_FAIR["fair_code"]):
			frappe.get_doc({"doctype": FAIR, "status": "Open", "is_current": 1, **FIRST_FAIR}).insert(ignore_permissions=True)
		for row in seed_rows():
			if not frappe.db.exists(DOCTYPE, row["job_code"]):
				frappe.get_doc(row).insert(ignore_permissions=True)
		# applications received before fairs existed all came from the first one
		frappe.db.set_value(
			"Expo Application", {"fair": ["is", "not set"]}, "fair", FIRST_FAIR["fair_code"], update_modified=False
		)
		frappe.db.set_default(SEEDED, "1")
	except Exception:  # keep the update going; the portal stays on the bundled file
		frappe.db.rollback(save_point="tfair_seed")
		frappe.log_error(title="Tank Fair: could not fill the job list", message=frappe.get_traceback())


def find_fair(code=None):
	fields = ["name", "fair_name", "badge"]
	for filters in ([{"name": code, "status": "Open"}] if code else []) + [{"is_current": 1}]:
		rows = frappe.get_all(FAIR, filters=filters, fields=fields, limit_page_length=1)
		if rows:
			return rows[0]
	return None


def hidden_name_codes():
	return set(frappe.get_all(DOCTYPE, filters={"hide_names": 1}, pluck="name", limit_page_length=0))


def fair_summary(applications):
	"""Every fair with its number of applications and open jobs, newest first."""
	open_jobs = set(frappe.get_all(DOCTYPE, filters={"status": "Open"}, pluck="name", limit_page_length=0))
	links = frappe.get_all("Fair Job Event", filters={"parenttype": DOCTYPE}, fields=["parent", "fair"], limit_page_length=0)
	fairs = frappe.get_all(
		FAIR, fields=["name", "fair_name", "status", "is_current"], order_by="creation desc", limit_page_length=0
	)
	return [
		{
			"code": f.name,
			"name": f.fair_name,
			"status": f.status,
			"current": f.is_current,
			"applications": applications.get(f.name, 0),
			"jobs": sum(1 for l in links if l.fair == f.name and l.parent in open_jobs),
		}
		for f in fairs
	]
