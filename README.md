# Tank Fair — candidate portal

A Frappe / ERPNext app for Tank's booth at career fairs (first used at AmCham Career Expo 2026, 11–12 December).

Candidates scan the booth QR code → open **`/rfare`** → browse **2026 open roles**, the **2027 future talent pool** or **internships** → apply with their details and CV → get a reference number (e.g. `TNK-26-00001`).

Every submission becomes an **Expo Application** record in ERPNext, where HR screens, filters and exports it.

## What's inside

| Part | Where |
|---|---|
| Portal page (`/rfare`, also `/careers` and `/expo`) | `tfair/web_app.py`, `tfair/public/portal/` |
| Job content the first time the app is installed (later edits are made on the site) | `tfair/data/jobs.json` |
| Submit API (guest, rate-limited) | `tfair/api.py` → `tfair.api.submit` |
| HR records | DocType **Expo Application** (module *Tank Fair*) |
| Live dashboard (`/rfare/dashboard`, password) | `tfair/public/portal/dashboard.*`, API `tfair.api.dashboard_*` |

- CV, supporting file, photo and 30–60 s voice intro are saved as **private** attachments.
- The National ID is stored **encrypted** (Password field). Lists show only a masked copy, and a keyed hash flags **possible duplicates**.
- Access: HR Manager, HR User, System Manager.
- Export: Expo Application → Report view → Menu → Export (Excel / CSV).

## Install on Frappe Cloud

1. Frappe Cloud → Benches → your bench → **Apps → Add App** → GitHub → `7mkyc/tfair`, branch `main`.
2. **Deploy** the bench.
3. Sites → your site → **Install App** → *Tank Fair*.
4. Open `https://tankgroup.f.frappe.cloud/rfare` (the booth QR code points here).

Live dashboard: set a password in **Tank Fair Settings** (`/app/tank-fair-settings`), then open `/rfare/dashboard` on any screen. It refreshes every 10 seconds. Changing the password signs everyone out. HR users signed in to ERPNext open it without the password.

Telegram: in **Tank Fair Settings**, tick *Send a Telegram message for every new application*, paste the bot token from @BotFather, send the bot a message, click **Telegram > Find Chat ID**, then **Send Test Message**. After that every submission is announced automatically (never with the National ID).

Jobs, fairs and users: `/rfare/admin`. System Managers and HR Managers open it straight from ERPNext and can do everything. Anyone else needs a username and password made in its **Users** tab, with the rights ticked there (add and edit jobs, delete jobs, see the dashboard). Closing a job hides it at once, no deploy. `/rfare` shows the current fair; every other open fair has its own link, `/rfare?fair=<code>`.
