app_name = "tfair"
app_title = "Tank Fair"
app_publisher = "Tank Group"
app_description = "Candidate portal for career fairs: QR → browse roles → apply with CV → HR screens in ERPNext"
app_email = "careers@tankgroup.com"
app_license = "mit"

# Apps screen
add_to_apps_screen = [
	{
		"name": "tfair",
		"logo": "/assets/tfair/portal/logo.jpg",
		"title": "Expo Applications",
		"route": "/app/expo-application",
		"has_permission": "tfair.api.is_hr",
	}
]

# Public candidate portal: /rfare (booth QR), also /careers and /expo
page_renderer = ["tfair.web_app.PortalRenderer"]

# Installation
before_install = "tfair.install.before_install"
after_install = "tfair.jobs.seed"
after_migrate = "tfair.jobs.seed"
