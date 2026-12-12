# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

"""Jobs admin at /rfare/admin.

Two kinds of people use it:
- Owners: signed in to ERPNext as System Manager or HR Manager. They can do everything.
- Fair Users: a username and password made by an owner, with only the rights ticked for them.
  They have no ERPNext account. Their password is stored hashed by Frappe.
Every call checks the rights again on the server.
"""

import hashlib
import hmac
import time
from collections import Counter

import frappe
from frappe import _
from frappe.rate_limiter import rate_limit
from frappe.utils.password import check_password, delete_all_passwords_for, get_encryption_key, update_password

from tfair.jobs import DOCTYPE as JOB
from tfair.jobs import FAIR, fair_summary

USER = "Fair User"
APPLICATION = "Expo Application"
TTL = 12 * 3600
MIN_PASSWORD = 8
RIGHTS = ("can_add", "can_delete", "can_dashboard")
JOB_FIELDS = (
	"job_title", "opportunity_type", "department", "status", "location", "period", "section", "sort_order",
	"purpose", "duties", "requirements", "kpis", "tracks", "hide_names",
)
FAIR_FIELDS = ("fair_name", "badge", "location", "start_date", "end_date", "status", "is_current")


def is_manager():
	return frappe.session.user != "Guest" and bool({"System Manager", "HR Manager"} & set(frappe.get_roles()))


def _sign(name, exp, token_key):
	return hmac.new(get_encryption_key().encode(), f"user:{name}:{exp}:{token_key}".encode(), hashlib.sha256).hexdigest()


def user_from_token(token):
	"""The Fair User this token belongs to, read fresh, so removed rights stop working at once."""
	try:
		_u, name, exp, sig = (token or "").split(":")
		exp = int(exp)
	except ValueError:
		return None
	user = frappe.db.get_value(USER, {"name": name, "enabled": 1}, ["name", "full_name", "token_key", *RIGHTS], as_dict=True)
	if not user or exp <= time.time() or not hmac.compare_digest(sig, _sign(name, exp, user.token_key)):
		return None
	return user


def _me(token):
	if is_manager():
		return frappe._dict(name=frappe.session.user, full_name="", owner=1, can_add=1, can_delete=1, can_dashboard=1)
	user = user_from_token(token)
	if not user:
		frappe.throw(_("Please sign in again."), frappe.AuthenticationError)
	user.owner = 0
	return user


def _need(token, right):
	me = _me(token)
	if not me.get(right):
		frappe.throw(_("You do not have permission to do this."), frappe.PermissionError)
	return me


def _data(data):
	return frappe._dict(frappe.parse_json(data) or {})


@frappe.whitelist(allow_guest=True, methods=["POST"])
@rate_limit(limit=10, seconds=300)
def login(username=None, password=None):
	name = str(username or "").strip().lower()
	try:
		check_password(name, str(password or ""), doctype=USER, delete_tracker_cache=False)
		ok = True
	except frappe.AuthenticationError:
		ok = False
	user = ok and frappe.db.get_value(USER, {"name": name, "enabled": 1}, ["name", "token_key"], as_dict=True)
	if not user:
		frappe.throw(_("Wrong username or password."), frappe.ValidationError)
	exp = int(time.time()) + TTL
	return {"token": f"u:{user.name}:{exp}:{_sign(user.name, exp, user.token_key)}"}


@frappe.whitelist(allow_guest=True, methods=["POST"])
def load(token=None):
	me = _me(token)
	counts = Counter(frappe.get_all(APPLICATION, pluck="job_code", limit_page_length=0))
	links = frappe.get_all("Fair Job Event", filters={"parenttype": JOB}, fields=["parent", "fair"], limit_page_length=0)
	jobs = frappe.get_all(JOB, fields=["name", "changed_by", *JOB_FIELDS], order_by="sort_order asc, creation asc", limit_page_length=0)
	for j in jobs:
		j.fairs = [l.fair for l in links if l.parent == j.name]
		j.applications = counts.get(j.name, 0)
	summary = {
		s["code"]: s for s in fair_summary(Counter(frappe.get_all(APPLICATION, pluck="fair", limit_page_length=0)))
	}
	fairs = frappe.get_all(FAIR, fields=["name", *FAIR_FIELDS], order_by="creation desc", limit_page_length=0)
	for f in fairs:
		f.start_date, f.end_date = str(f.start_date or ""), str(f.end_date or "")
		f.applications, f.jobs = summary[f.name]["applications"], summary[f.name]["jobs"]
	out = {"me": {k: me.get(k) for k in ("name", "full_name", "owner", *RIGHTS)}, "jobs": jobs, "fairs": fairs}
	if me.owner:
		out["users"] = frappe.get_all(USER, fields=["name", "full_name", "enabled", *RIGHTS], order_by="name asc", limit_page_length=0)
	return out


# ---------------------------------------------------------------- jobs


@frappe.whitelist(allow_guest=True, methods=["POST"])
def save_job(token=None, name=None, data=None):
	me, d = _need(token, "can_add"), _data(data)
	doc = frappe.get_doc(JOB, name) if name else frappe.new_doc(JOB)
	for f in JOB_FIELDS:
		if f in d:
			doc.set(f, d[f])
	if "fairs" in d:
		doc.set("fairs", [{"fair": x} for x in dict.fromkeys(d.fairs)])
	if not doc.fairs:
		frappe.throw(_("Tick at least one fair."))
	doc.changed_by = me.name
	doc.save(ignore_permissions=True)
	return doc.name


@frappe.whitelist(allow_guest=True, methods=["POST"])
def delete_job(token=None, name=None):
	me = _need(token, "can_delete")
	frappe.db.set_value(JOB, name, "changed_by", me.name)  # kept in Deleted Document
	frappe.delete_doc(JOB, name, ignore_permissions=True)


# ---------------------------------------------------------------- fairs (owners)


@frappe.whitelist(allow_guest=True, methods=["POST"])
def save_fair(token=None, name=None, data=None):
	me, d = _need(token, "owner"), _data(data)
	doc = frappe.get_doc(FAIR, name) if name else frappe.new_doc(FAIR)
	for f in FAIR_FIELDS:
		if f in d:
			doc.set(f, d[f] or None if f.endswith("_date") else d[f])
	doc.changed_by = me.name
	doc.save(ignore_permissions=True)
	if not name and d.copy_from:
		for job in frappe.get_all("Fair Job Event", filters={"parenttype": JOB, "fair": d.copy_from}, pluck="parent", limit_page_length=0):
			j = frappe.get_doc(JOB, job)
			j.append("fairs", {"fair": doc.name})
			j.save(ignore_permissions=True)
	return doc.name


@frappe.whitelist(allow_guest=True, methods=["POST"])
def delete_fair(token=None, name=None):
	_need(token, "owner")
	if frappe.db.exists("Fair Job Event", {"fair": name}) or frappe.db.exists(APPLICATION, {"fair": name}):
		frappe.throw(_("This fair has jobs or applications. Close it instead, so nothing is lost."))
	frappe.delete_doc(FAIR, name, ignore_permissions=True)


# ---------------------------------------------------------------- users (owners)


@frappe.whitelist(allow_guest=True, methods=["POST"])
def save_user(token=None, name=None, data=None):
	_need(token, "owner")
	d = _data(data)
	password = str(d.password or "")
	if (password or not name) and len(password) < MIN_PASSWORD:
		frappe.throw(_("The password needs at least {0} characters.").format(MIN_PASSWORD))
	doc = frappe.get_doc(USER, name) if name else frappe.new_doc(USER)
	if not name:
		doc.username = str(d.username or "").strip().lower()
		if frappe.db.exists(USER, doc.username):
			frappe.throw(_("This username is already taken."))
	doc.full_name = d.full_name
	for f in ("enabled", *RIGHTS):
		doc.set(f, 1 if d.get(f) else 0)
	if password:
		doc.token_key = frappe.generate_hash(length=32)  # a new password signs the person out everywhere
	doc.save(ignore_permissions=True)
	if password:
		update_password(doc.name, password, doctype=USER)
	return doc.name


@frappe.whitelist(allow_guest=True, methods=["POST"])
def delete_user(token=None, name=None):
	_need(token, "owner")
	frappe.delete_doc(USER, name, ignore_permissions=True)
	delete_all_passwords_for(USER, name)
