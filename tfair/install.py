# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

import frappe

ROLES = ("HR Manager", "HR User")


def before_install():
	"""Expo Application gives access to the HR roles; make sure they exist before the DocType is synced."""
	for role in ROLES:
		if not frappe.db.exists("Role", role):
			frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": 1}).insert(ignore_permissions=True)
