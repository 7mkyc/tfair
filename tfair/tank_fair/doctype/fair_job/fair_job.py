# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

import re

import frappe
from frappe import _
from frappe.model.document import Document

from tfair.jobs import TYPES, split_tracks

CODE = re.compile(r"^[A-Za-z0-9-]{1,20}$")  # goes into the page address, so letters, digits and dashes only


class FairJob(Document):
	def autoname(self):
		self.job_code = (self.job_code or "").strip() or self.next_code()
		if not CODE.match(self.job_code):
			frappe.throw(_("Job Code can only use English letters, numbers and dashes (20 at most)."))
		self.name = self.job_code

	def next_code(self):
		prefix = TYPES[self.opportunity_type][1]
		codes = frappe.get_all("Fair Job", filters={"name": ["like", prefix + "%"]}, pluck="name", limit_page_length=0)
		# a deleted job's code stays on its applications, so never hand it out again
		codes += frappe.get_all("Expo Application", filters={"job_code": ["like", prefix + "%"]}, pluck="job_code", limit_page_length=0)
		numbers = [int(c[len(prefix) :]) for c in codes if c[len(prefix) :].isdigit()]
		width = 2 if prefix == "TP27-" else 3
		return f"{prefix}{max(numbers, default=0) + 1:0{width}d}"

	def validate(self):
		if self.opportunity_type == "Internship" and not split_tracks(self.tracks):
			frappe.throw(_("Add at least one internship track."))
