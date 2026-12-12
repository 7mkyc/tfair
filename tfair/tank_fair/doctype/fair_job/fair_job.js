frappe.ui.form.on("Fair Job", {
	refresh(frm) {
		if (frm.is_new() || frm.doc.status !== "Open") return;
		const route = { "2026 Role": "roles", "2027 Talent Pool": "pool", Internship: "intern" }[frm.doc.opportunity_type];
		frm.add_custom_button(__("View on Portal"), () => window.open(`/rfare?fair=${encodeURIComponent((frm.doc.fairs[0] || {}).fair || "")}#/${route}/${encodeURIComponent(frm.doc.name)}`, "_blank"));
	},
});
