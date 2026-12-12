frappe.ui.form.on("Tank Fair Settings", {
	refresh(frm) {
		frm.add_custom_button(__("Open Live Dashboard"), () => window.open("/rfare/dashboard", "_blank"));
		frm.add_custom_button(__("Manage Jobs and Fairs"), () => window.open("/rfare/admin", "_blank"));

		if (!frm.doc.telegram_enabled) return;

		frm.add_custom_button(__("Find Chat ID"), async () => {
			if (frm.is_dirty()) await frm.save();
			const r = await frappe.call({ method: "tfair.telegram.find_chats", freeze: true });
			const chats = r.message || [];
			if (!chats.length) {
				frappe.msgprint(__("No chats found yet. Send any message to your bot in Telegram (or add the bot to your HR group and write a message there), then click Find Chat ID again."));
				return;
			}
			const d = new frappe.ui.Dialog({
				title: __("Pick the chat for notifications"),
				fields: [{
					fieldname: "chat", fieldtype: "Select", label: __("Chat"), reqd: 1,
					options: chats.map((c) => ({ value: c.id, label: `${c.title || c.id} (${c.type})` })),
					default: chats[chats.length - 1].id,
				}],
				primary_action_label: __("Use this chat"),
				primary_action(v) {
					frm.set_value("telegram_chat_id", v.chat);
					d.hide();
					frm.save();
				},
			});
			d.show();
		}, __("Telegram"));

		frm.add_custom_button(__("Send Test Message"), async () => {
			if (frm.is_dirty()) await frm.save();
			await frappe.call({ method: "tfair.telegram.send_test", freeze: true });
			frappe.show_alert({ message: __("Test message sent to Telegram"), indicator: "green" });
		}, __("Telegram"));
	},
	telegram_enabled(frm) {
		frm.refresh();
	},
});
