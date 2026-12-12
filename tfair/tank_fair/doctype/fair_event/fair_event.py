# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

import re

import frappe
from frappe import _
from frappe.model.document import Document


class FairEvent(Document):
	def autoname(self):
		code = re.sub(r"[^a-z0-9]+", "-", (self.fair_code or self.fair_name or "").lower()).strip("-")[:50] or "fair"
		n, base = 2, code
		while frappe.db.exists("Fair Event", code):
			code, n = f"{base}-{n}", n + 1
		self.name = self.fair_code = code

	def validate(self):
		if self.start_date and self.end_date and str(self.end_date) < str(self.start_date):
			frappe.throw(_("The end date is before the start date."))
		if self.is_current and self.status == "Closed":
			frappe.throw(_("This is the current fair. Make another fair current first, then close this one."))
		if not self.is_current and frappe.db.get_value("Fair Event", self.name, "is_current"):
			frappe.throw(_("One fair must stay current. Make another fair current instead."))

	def on_update(self):
		if self.is_current:
			frappe.db.set_value(
				"Fair Event", {"is_current": 1, "name": ["!=", self.name]}, "is_current", 0, update_modified=False
			)

	def on_trash(self):
		if self.is_current:
			frappe.throw(_("The current fair cannot be deleted. Make another fair current first."))
