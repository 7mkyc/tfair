# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

"""Telegram notifications: one message per new Expo Application, sent in the background.

Set up in Tank Fair Settings: bot token (from @BotFather), chat ID, and the on/off switch.
The message never includes the National ID.
"""

import html

import frappe
import requests
from frappe import _
from frappe.utils import get_url
from frappe.utils.password import get_decrypted_password

SETTINGS = "Tank Fair Settings"
API = "https://api.telegram.org/bot{token}/{method}"


def _token():
	return get_decrypted_password(SETTINGS, SETTINGS, "telegram_bot_token", raise_exception=False) or ""


def _send(token, chat_id, text):
	r = requests.post(
		API.format(token=token, method="sendMessage"),
		json={"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True},
		timeout=15,
	)
	data = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
	if not data.get("ok"):
		raise Exception(f"Telegram error {r.status_code}: {data.get('description') or r.text[:200]}")
	return data


def queue_notification(name):
	"""Called after a submission is saved. Sends nothing unless Telegram is switched on."""
	if not frappe.db.get_single_value(SETTINGS, "telegram_enabled"):
		return
	frappe.enqueue(
		"tfair.telegram.notify", queue="short", name=name, enqueue_after_commit=True, job_id=f"tfair-tg-{name}"
	)


def notify(name):
	s = frappe.get_cached_doc(SETTINGS)
	token, chat_id = _token(), (s.telegram_chat_id or "").strip()
	if not (s.telegram_enabled and token and chat_id):
		return
	d = frappe.get_doc("Expo Application", name)
	e = lambda v: html.escape(str(v or ""))
	from tfair.jobs import hidden_name_codes

	private = d.job_code in hidden_name_codes()
	shown_name = "Name hidden, open the record" if private else e(d.applicant_name)
	total = frappe.db.count("Expo Application")
	lines = [
		f"🆕 <b>New application</b> · #{total}",
		"",
		f"👤 <b>{shown_name}</b>",
		f"💼 {e(d.job_title)}" + (f" — {e(d.internship_track)}" if d.internship_track else ""),
		f"🏷 {e(d.opportunity_type)} · {e(d.department)}",
		f"🎓 {e(d.career_level)} · 📍 {e(d.governorate)}",
	]
	if s.telegram_include_mobile and d.mobile and not private:
		lines.append(f"📞 {e(d.mobile)}")
	if d.cv:
		lines.append("📄 CV attached")
	if d.possible_duplicate:
		lines.append("⚠️ Possible duplicate (same National ID applied before)")
	lines += ["", f'<a href="{e(get_url("/app/expo-application/" + name))}">Open {e(name)}</a>']
	try:
		_send(token, chat_id, "\n".join(lines))
	except Exception:
		frappe.log_error(title="Tank Fair: Telegram message failed", message=frappe.get_traceback())


def _require_manager():
	if not ({"System Manager", "HR Manager"} & set(frappe.get_roles())):
		frappe.throw(_("Not permitted"), frappe.PermissionError)


@frappe.whitelist(methods=["POST"])
def send_test():
	_require_manager()
	s = frappe.get_doc(SETTINGS)
	token, chat_id = _token(), (s.telegram_chat_id or "").strip()
	if not token or not chat_id:
		frappe.throw(_("Save the Bot Token and Chat ID first."))
	try:
		_send(token, chat_id, "✅ Tank Fair is connected. New applications from the booth QR will appear here.")
	except Exception as ex:
		frappe.throw(str(ex))
	return "sent"


@frappe.whitelist(methods=["POST"])
def find_chats():
	"""Chats that recently wrote to the bot, so HR can pick the chat ID without looking it up."""
	_require_manager()
	token = _token()
	if not token:
		frappe.throw(_("Save the Bot Token first."))
	r = requests.get(API.format(token=token, method="getUpdates"), timeout=15)
	data = r.json() if r.ok else {}
	if not data.get("ok"):
		frappe.throw(_("Telegram did not accept this token: {0}").format(data.get("description") or r.status_code))
	chats = {}
	for u in data.get("result", []):
		msg = u.get("message") or u.get("channel_post") or u.get("my_chat_member") or {}
		c = msg.get("chat") or {}
		if c.get("id"):
			chats[c["id"]] = {
				"id": str(c["id"]),
				"type": c.get("type"),
				"title": c.get("title") or " ".join(filter(None, [c.get("first_name"), c.get("last_name")])) or c.get("username") or "",
			}
	return list(chats.values())
