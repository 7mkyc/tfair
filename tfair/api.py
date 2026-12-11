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


def get_jobs():
	return _jobs_file()


def is_hr(user=None):
	user = user or frappe.session.user
	return user != "Guest" and bool(set(frappe.get_roles(user)) & HR_ROLES)


def get_boot():
	return {
		"jobs": get_jobs(),
		"csrf_token": frappe.sessions.get_csrf_token() if frappe.session.user != "Guest" else "",
		"is_hr": is_hr(),
	}


def find_job(route, job_id):
	key = {"roles": "vacancies", "pool": "pool", "intern": "internships"}.get(route)
	if not key:
		return None
	return next((j for j in get_jobs()[key] if j["id"] == job_id), None)


def job_title(route, job):
	if route == "pool":
		return f"Future Opportunities – {job['title']}"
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
	job = find_job(route, job_id)
	if not job:
		fail("Please choose a role.")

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
			"source": EVENT,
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

	return {
		"ref": doc.name,
		"name": name,
		"role": doc.job_title,
		"track": track,
		"cv": checked["cv"][1] if "cv" in checked else "",
		"email": email,
		"future": bool(doc.talent_pool_opt_in),
	}
