# Copyright (c) 2026, Tank Group and contributors
# For license information, please see license.txt

"""Serves the candidate portal at /rfare (the booth QR code points here), also /careers and /expo."""

import json
import os

import frappe
from frappe.website.page_renderers.base_renderer import BaseRenderer
from werkzeug.wrappers import Response

import tfair
from tfair.api import get_boot

PATHS = ("rfare", "careers", "expo")
ASSETS = "/assets/tfair/portal"


def asset_version():
	base = frappe.get_app_path("tfair", "public", "portal")
	try:
		stamp = max(int(os.path.getmtime(os.path.join(base, f))) for f in ("portal.css", "portal.js"))
		return f"{tfair.__version__}-{stamp}"
	except (OSError, ValueError):
		return tfair.__version__


HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b6cb8">
<title>Tank Careers · AmCham Career Expo 2026</title>
<link rel="icon" href="__A__/logo.jpg">
<link rel="stylesheet" href="__A__/portal.css?v=__V__">
</head>
<body>
<header class="top"><div class="wrap">
  <div class="logo" onclick="go('#/')" title="Tank"></div>
  <div class="sep"></div><div class="ttl">Careers</div>
  <div class="sp"></div>
  <span class="badge">AmCham Expo · 11–12 Dec</span>
  __HR__
</div></header>
<main id="app"></main>
<div class="toast" id="toast"></div>
<script>window.TFAIR_BOOT = __BOOT__;</script>
<script src="__A__/portal.js?v=__V__"></script>
</body>
</html>
"""


class PortalRenderer(BaseRenderer):
	def can_render(self):
		return self.path.strip("/") in PATHS

	def render(self):
		boot = get_boot()
		hr = '<a class="hrbtn" href="/app/expo-application" style="text-decoration:none">HR</a>' if boot["is_hr"] else ""
		html = (
			HTML.replace("__BOOT__", json.dumps(boot, ensure_ascii=False).replace("</", r"<\/"))
			.replace("__HR__", hr)
			.replace("__V__", asset_version())
			.replace("__A__", ASSETS)
		)
		return Response(
			html, status=200, content_type="text/html; charset=utf-8", headers={"Cache-Control": "no-store"}
		)
