# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

import re

import frappe
from frappe import _
from frappe.model.document import Document


class FairUser(Document):
	def autoname(self):
		self.username = (self.username or "").strip().lower()
		if not re.match(r"^[a-z0-9._-]{3,40}$", self.username):
			frappe.throw(_("Username: 3 to 40 English letters, numbers, dots or dashes."))
		self.name = self.username

	def validate(self):
		if not self.token_key:
			self.token_key = frappe.generate_hash(length=32)
