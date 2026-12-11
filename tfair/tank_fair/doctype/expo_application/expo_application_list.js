frappe.listview_settings["Expo Application"] = {
	add_fields: ["status", "possible_duplicate"],
	get_indicator(doc) {
		const colors = {
			New: "blue", Screening: "orange", Shortlisted: "purple", Interview: "yellow",
			Offer: "cyan", Hired: "green", "On Hold": "gray", Rejected: "red",
		};
		return [__(doc.status), colors[doc.status] || "gray", "status,=," + doc.status];
	},
	formatters: {
		applicant_name(value, df, doc) {
			return doc.possible_duplicate ? `${value} <span class="text-danger" title="Same National ID applied before">● dup</span>` : value;
		},
	},
};
