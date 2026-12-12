# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

"""Candidate portal API. /careers posts here; each submission becomes one Expo Application.

Guests (no ERPNext account) can submit. Files are saved as private attachments.
The National ID is kept in an encrypted Password field; a keyed hash finds duplicates
and only a masked copy is shown in lists.
"""

import hashlib
import hmac
import json
import os
import re
import time
from functools import lru_cache

import frappe
from frappe import _
from frappe.rate_limiter import rate_limit
from frappe.utils.password import get_encryption_key

DOCTYPE = "Expo Application"
EVENT = "AmCham Career Expo 2026"
HR_ROLES = {"HR Manager", "HR User", "System Manager"}

ROUTE_LABEL = {"roles": "2026 Role", "pool": "2027 Talent Pool", "intern": "Internship"}
LEVELS = {"Student", "Fresh graduate", "1–3 years", "3–5 years", "5+ years"}
GOVERNORATES = {
	"Cairo", "Giza", "Alexandria", "Qalyubia", "Sharqia", "Dakahlia", "Gharbia", "Monufia", "Beheira",
	"Kafr El Sheikh", "Damietta", "Port Said", "Ismailia", "Suez", "Faiyum", "Beni Suef", "Minya", "Asyut",
	"Sohag", "Qena", "Luxor", "Aswan", "Red Sea", "Matrouh", "North Sinai", "South Sinai", "New Valley",
	"Outside Egypt",
}
MB = 1024 * 1024
FILES = {
	# form key: (doctype field, allowed extensions, max size, required)
	"cv": ("cv", {"pdf", "doc", "docx", "png", "jpg", "jpeg"}, 10 * MB, False),
	"supporting": ("supporting_document", {"pdf", "doc", "docx", "png", "jpg", "jpeg"}, 10 * MB, False),
	"photo": ("photo", {"png", "jpg", "jpeg", "webp", "heic"}, 5 * MB, False),
	"voice": ("voice_intro", {"webm", "ogg", "mp4", "m4a", "mpeg", "mp3", "wav", "aac"}, 10 * MB, False),
}

NAME_RE = re.compile(r"^[A-Za-z][A-Za-z.'-]*(\s+[A-Za-z][A-Za-z.'-]*){2,}$")
MOBILE_RE = re.compile(r"^(?:\+?20|0)?(1[0125]\d{8})$")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
NID_RE = re.compile(r"^\d{14}$")


@lru_cache(maxsize=1)
def _jobs_file():
	with open(frappe.get_app_path("tfair", "data", "jobs.json"), encoding="utf-8") as f:
		return json.load(f)


def get_jobs(fair=None):
	"""Jobs come from the Fair Job list in ERPNext. The bundled file is only a fallback until it is filled."""
	from tfair.jobs import pool_title, portal_jobs

	try:
		jobs = portal_jobs(fair)
	except Exception:
		frappe.log_error(title="Tank Fair: could not read Fair Job", message=frappe.get_traceback())
		jobs = None
	if jobs is None:
		src = _jobs_file()
		jobs = dict(src, pool=[dict(j, title=pool_title(j)) for j in src["pool"]])
	return jobs


def resolve_fair(code=None):
	"""The open fair with this link code, otherwise the current fair. None until a fair exists."""
	from tfair.jobs import find_fair

	try:
		return find_fair(code)
	except Exception:
		frappe.log_error(title="Tank Fair: could not read Fair Event", message=frappe.get_traceback())
		return None


def is_hr(user=None):
	user = user or frappe.session.user
	return user != "Guest" and bool(set(frappe.get_roles(user)) & HR_ROLES)


DEFAULT_LINKS = {
	"linkedin": "https://www.linkedin.com/company/tankgroup/posts/",
	"website": "https://www.tankwaters.com",
}


def _safe_url(value, default):
	value = (value or "").strip()
	if not value:
		return default
	if not value.lower().startswith(("http://", "https://")):
		value = "https://" + value
	return value


def get_links():
	"""Links HR can change in Tank Fair Settings without a deploy."""
	try:
		s = frappe.db.get_singles_dict("Tank Fair Settings")
	except Exception:
		s = {}
	return {
		"linkedin": _safe_url(s.get("linkedin_url"), DEFAULT_LINKS["linkedin"]),
		"website": _safe_url(s.get("website_url"), DEFAULT_LINKS["website"]),
	}


def get_boot(fair_code=None):
	fair = resolve_fair(fair_code)
	return {
		"links": get_links(),
		"fair": fair.name if fair else "",
		"jobs": get_jobs(fair.name if fair else None),
		"csrf_token": frappe.sessions.get_csrf_token() if frappe.session.user != "Guest" else "",
		"is_hr": is_hr(),
	}


def find_job(route, job_id, fair=None):
	key = {"roles": "vacancies", "pool": "pool", "intern": "internships"}.get(route)
	if not key:
		return None
	return next((j for j in get_jobs(fair)[key] if j["id"] == job_id), None)


def job_title(route, job):
	if route == "intern":
		return f"{job['title']} Internship"
	return job["title"]


def nid_hash(nid):
	key = get_encryption_key()
	return hmac.new(key.encode(), nid.encode(), hashlib.sha256).hexdigest()


def clean(v, limit=140):
	return (v or "").strip()[:limit]


def fail(msg):
	frappe.throw(_(msg), frappe.ValidationError)


@frappe.whitelist(allow_guest=True, methods=["POST"])
@rate_limit(limit=600, seconds=60)  # one shared fair Wi-Fi IP can carry many candidates
def submit():
	f = frappe.form_dict
	route, job_id = clean(f.get("route"), 10), clean(f.get("job_id"), 20)
	if not job_id:
		fail("Please choose a role.")
	fair = resolve_fair(clean(f.get("fair"), 60))
	job = find_job(route, job_id, fair.name if fair else None)
	if not job:
		fail("This role is no longer open. Please choose another one.")

	track = ""
	if route == "intern":
		try:
			track = job["tracks"][int(f.get("track") or 0)]["name"]
		except (ValueError, IndexError):
			fail("Please choose an internship track.")

	name = re.sub(r"\s+", " ", clean(f.get("applicant_name")))
	if not NAME_RE.match(name):
		fail("Please enter your full name in English letters (at least 3 names).")
	m = MOBILE_RE.match(re.sub(r"[\s-]", "", f.get("mobile") or ""))
	if not m:
		fail("Enter a valid Egyptian mobile number.")
	mobile = "0" + m.group(1)
	email = clean(f.get("email")).lower()
	if not EMAIL_RE.match(email):
		fail("Enter a valid email address.")
	gov = clean(f.get("governorate"))
	if gov not in GOVERNORATES:
		fail("Please choose where you live.")
	level = clean(f.get("career_level"))
	if level not in LEVELS:
		fail("Please choose your career level.")
	nid = re.sub(r"\D", "", (f.get("national_id") or "").translate(ARABIC_DIGITS))[:20]
	if not NID_RE.match(nid):
		fail("National ID must be exactly 14 digits.")
	if str(f.get("privacy_ack")) != "1":
		fail("Please accept the privacy notice.")

	uploads = frappe.request.files if frappe.request else {}
	checked = {}
	for key, (field, exts, limit, _req) in FILES.items():
		up = uploads.get(key)
		if not up or not up.filename:
			continue
		ext = os.path.splitext(up.filename)[1].lower().lstrip(".")
		if ext not in exts:
			fail(f"File type .{ext or '?'} is not allowed for {key}.")
		content = up.stream.read()
		if len(content) > limit:
			fail(f"The {key} file is over {limit // MB} MB.")
		checked[key] = (field, up.filename, content)

	h = nid_hash(nid)
	duplicate = frappe.db.exists(DOCTYPE, {"nid_hash": h})

	doc = frappe.get_doc(
		{
			"doctype": DOCTYPE,
			"applicant_name": name,
			"email": email,
			"mobile": mobile,
			"governorate": gov,
			"career_level": level,
			"national_id": nid,
			"national_id_masked": nid[0] + "•" * 9 + nid[-4:],
			"nid_hash": h,
			"possible_duplicate": 1 if duplicate else 0,
			"duplicate_of": duplicate or None,
			"opportunity_type": ROUTE_LABEL[route],
			"job_code": job["id"],
			"job_title": job_title(route, job),
			"department": job.get("dept"),
			"location": job.get("location") or "",
			"internship_track": track,
			"linkedin": clean(f.get("linkedin"), 200),
			"university_or_employer": clean(f.get("organization")),
			"talent_pool_opt_in": 1 if str(f.get("talent_pool_opt_in")) == "1" else 0,
			"privacy_ack": 1,
			"fair": fair.name if fair else None,
			"source": fair.fair_name if fair else EVENT,
			"status": "New",
		}
	)
	doc.insert(ignore_permissions=True)

	for _key, (field, filename, content) in checked.items():
		fdoc = frappe.get_doc(
			{
				"doctype": "File",
				"file_name": filename,
				"attached_to_doctype": DOCTYPE,
				"attached_to_name": doc.name,
				"attached_to_field": field,
				"is_private": 1,
				"content": content,
			}
		).insert(ignore_permissions=True)
		doc.db_set(field, fdoc.file_url, update_modified=False)

	try:  # a Telegram problem must never block a candidate's submission
		from tfair.telegram import queue_notification

		queue_notification(doc.name)
	except Exception:
		frappe.log_error(title="Tank Fair: could not queue Telegram message", message=frappe.get_traceback())

	return {
		"ref": doc.name,
		"name": name,
		"role": doc.job_title,
		"track": track,
		"cv": checked["cv"][1] if "cv" in checked else "",
		"email": email,
		"future": bool(doc.talent_pool_opt_in),
	}


# ---------------------------------------------------------------- live dashboard (/rfare/dashboard)

SETTINGS = "Tank Fair Settings"
DASH_TTL = 12 * 3600  # a sign-in lasts 12 hours on that device


def _dashboard_password():
	from frappe.utils.password import get_decrypted_password

	return get_decrypted_password(SETTINGS, SETTINGS, "dashboard_password", raise_exception=False) or ""


def _sign(exp, password):
	pw_key = hashlib.sha256(password.encode()).hexdigest()
	return hmac.new(get_encryption_key().encode(), f"dash:{exp}:{pw_key}".encode(), hashlib.sha256).hexdigest()


def _check_token(token):
	if is_hr():
		return
	if (token or "").startswith("u:"):  # a Fair User signed in at /rfare/admin
		from tfair.admin import user_from_token

		user = user_from_token(token)
		if user and user.can_dashboard:
			return
		frappe.throw(_("Please sign in again."), frappe.AuthenticationError)
	password = _dashboard_password()
	try:
		exp, sig = (token or "").split(".", 1)
		ok = password and int(exp) > int(time.time()) and hmac.compare_digest(sig, _sign(int(exp), password))
	except ValueError:
		ok = False
	if not ok:
		frappe.throw(_("Please sign in again."), frappe.AuthenticationError)


@frappe.whitelist(allow_guest=True, methods=["POST"])
@rate_limit(limit=10, seconds=300)
def dashboard_login(password=None):
	expected = _dashboard_password()
	if not expected:
		fail("The dashboard password is not set yet. Set it in Tank Fair Settings.")
	if not hmac.compare_digest((password or "").encode(), expected.encode()):
		fail("Wrong password.")
	exp = int(time.time()) + DASH_TTL
	return {"token": f"{exp}.{_sign(exp, expected)}"}


def _top(counter, n=None):
	items = sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))
	return [{"label": k, "count": v} for k, v in (items[:n] if n else items)]


@frappe.whitelist(allow_guest=True, methods=["POST"])
@rate_limit(limit=1200, seconds=60)
def dashboard_stats(token=None, fair=None):
	_check_token(token)
	from collections import Counter

	from frappe.utils import add_to_date, get_datetime, now_datetime

	rows = frappe.get_all(
		DOCTYPE,
		fields=[
			"name", "creation", "applicant_name", "opportunity_type", "department", "job_title",
			"career_level", "governorate", "talent_pool_opt_in", "possible_duplicate", "fair", "job_code",
		],
		order_by="creation desc",
		limit_page_length=0,
	)
	from tfair.jobs import fair_summary, hidden_name_codes

	fairs = fair_summary(Counter(r.fair for r in rows))
	if fair:
		rows = [r for r in rows if r.fair == fair]
	private = hidden_name_codes()
	now = now_datetime()
	today = now.date()
	hour_ago = add_to_date(now, hours=-1)
	types, depts, jobs, levels, govs, hours = Counter(), Counter(), Counter(), Counter(), Counter(), Counter()
	today_n = last_hour = opt_in = dups = 0
	for r in rows:
		c = get_datetime(r.creation)
		types[r.opportunity_type or "Other"] += 1
		depts[r.department or "Other"] += 1
		jobs[r.job_title or "Other"] += 1
		levels[r.career_level or "Not given"] += 1
		govs[r.governorate or "Not given"] += 1
		opt_in += 1 if r.talent_pool_opt_in else 0
		dups += 1 if r.possible_duplicate else 0
		if c.date() == today:
			today_n += 1
			hours[c.hour] += 1
		if c >= hour_ago:
			last_hour += 1
	return {
		"total": len(rows),
		"today": today_n,
		"last_hour": last_hour,
		"opt_in": opt_in,
		"duplicates": dups,
		"by_type": {t: types.get(t, 0) for t in ("2026 Role", "2027 Talent Pool", "Internship")},
		"by_function": _top(depts),
		"top_roles": _top(jobs, 10),
		"by_level": _top(levels),
		"by_residence": _top(govs, 8),
		"per_hour": [{"hour": h, "count": hours[h]} for h in sorted(hours)],
		"latest": [
			{
				"ref": r.name,
				"first_name": "Candidate" if r.job_code in private else (r.applicant_name or "").split(" ")[0],
				"role": r.job_title,
				"at": str(r.creation)[11:16],
				"date": str(r.creation)[:10],
			}
			for r in rows[:8]
		],
		"fairs": fairs,
		"server_time": now.strftime("%H:%M:%S"),
	}
