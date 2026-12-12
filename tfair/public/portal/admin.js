/* Jobs admin for /rfare/admin. The server checks every right again; hiding a button here is only for clarity. */
const BOOT = window.TFAIR_ADMIN || {};
const KEY = 'tfair-admin-token', DASH_KEY = 'tfair-dash-token';
const TYPES = {'2026 Role': 'roles', '2027 Talent Pool': 'pool', 'Internship': 'intern'};
const app = document.getElementById('app'), $ = s => app.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
let S = null, tab = 'jobs', flt = {fair: '', type: '', status: '', q: ''};

async function call(method, data){
  const r = await fetch('/api/method/tfair.admin.' + method, {method: 'POST', credentials: 'same-origin',
    headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-Frappe-CSRF-Token': BOOT.csrf_token || ''},
    body: JSON.stringify({token: localStorage.getItem(KEY) || '', ...data})});
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j.message;
  let msg = r.status === 429 ? 'Too many attempts. Wait a few minutes and try again.' : 'Could not save. Check the connection and try again.';
  try { if (j._server_messages) msg = JSON.parse(JSON.parse(j._server_messages)[0]).message.replace(/<[^>]+>/g, ''); } catch (e) {}
  const err = new Error(msg); err.status = r.status;
  if (r.status === 401) { forget(); login('Please sign in again.'); }
  throw err;
}
function forget(){
  localStorage.removeItem(KEY);
  if ((localStorage.getItem(DASH_KEY) || '').startsWith('u:')) localStorage.removeItem(DASH_KEY);
}
function toast(t){ const e = document.createElement('div'); e.className = 'toast on'; e.setAttribute('role', 'status'); e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 2600); }
function ask(title, text, action){
  return new Promise(done => {
    const d = document.createElement('dialog');
    d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="bar"><button class="b" value="">Cancel</button><button class="b p d" value="y">${esc(action)}</button></div>`;
    const end = yes => { d.remove(); done(yes); };
    d.onclick = e => { if (e.target.tagName === 'BUTTON') end(e.target.value === 'y'); };
    d.oncancel = () => end(false);  // Esc
    document.body.append(d); d.showModal();
  });
}

/* ---------- sign-in ---------- */
function login(msg){
  app.innerHTML = `<div class="login"><form><div class="logo"></div><h1>Fair admin</h1>
    <label class="f">Username<input name="u" autocomplete="username" autocapitalize="none" autofocus></label>
    <label class="f">Password<input name="p" type="password" autocomplete="current-password"></label>
    <div class="er" role="alert">${esc(msg || '')}</div><button class="b p">Sign in</button></form></div>`;
  const f = $('form');
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('button'); b.disabled = true;
    try { localStorage.setItem(KEY, (await call('login', {username: f.u.value, password: f.p.value})).token); await reload(); }
    catch (x) { const er = $('.er'); if (er) { er.textContent = x.message; b.disabled = false; f.p.select(); } }
  };
}
async function reload(){
  S = await call('load');
  const T = Object.keys(TYPES); S.jobs.sort((a, b) => T.indexOf(a.opportunity_type) - T.indexOf(b.opportunity_type) || a.sort_order - b.sort_order);
  if (S.me.can_dashboard && !S.me.owner) localStorage.setItem(DASH_KEY, localStorage.getItem(KEY));
  if (flt.fair && !S.fairs.some(f => f.name === flt.fair)) flt.fair = '';
  shell();
}

/* ---------- frame ---------- */
const VIEWS = {jobs: jobs, fairs: fairs, users: users};
function shell(){
  const tabs = [['jobs', 'Jobs'], ...(S.me.owner ? [['fairs', 'Fairs'], ['users', 'Users']] : [])];
  app.innerHTML = `<header><div class="wrap"><div class="logo"></div><span class="sp"></span><span class="who">${esc(S.me.full_name || S.me.name)}</span>
    <a class="b s" href="/rfare" target="_blank">Open portal</a>${S.me.can_dashboard ? '<a class="b s" href="/rfare/dashboard" target="_blank">Dashboard</a>' : ''}
    ${BOOT.owner ? '' : '<button class="b s" id="out">Sign out</button>'}</div></header>
    <main class="wrap"><nav role="tablist">${tabs.map(([k, t]) => `<button role="tab" data-t="${k}" aria-selected="${k === tab}">${t}</button>`).join('')}</nav><div id="v"></div></main>`;
  if ($('#out')) $('#out').onclick = () => { forget(); login(); };
  app.querySelectorAll('nav button').forEach(b => b.onclick = () => { tab = b.dataset.t; shell(); });
  VIEWS[tab]();
}
async function act(fn, done){ try { await fn(); await reload(); toast(done); } catch (e) { if (e.status !== 401) toast(e.message); } }
const opts = (list, v) => list.map(x => { const [a, b] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`; }).join('');
const fairName = c => (S.fairs.find(f => f.name === c) || {}).fair_name || c;
const num = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* A form page: fields html, collect() reads it, save(data) sends it. */
function page(title, body, save, done){
  $('#v').innerHTML = `<div class="bar"><button class="b" id="bk">← Back</button><h1>${esc(title)}</h1><button class="b p" id="sv">Save</button></div>
    <div class="er" role="alert"></div><form class="card">${body}</form>`;
  const f = $('form.card'), sv = $('#sv');
  $('#bk').onclick = shell; f.onsubmit = e => { e.preventDefault(); sv.click(); };
  sv.onclick = async () => {
    const d = {};
    for (const x of f.elements) if (x.name && !x.dataset.multi) d[x.name] = x.type === 'checkbox' ? +x.checked : x.value.trim();
    const miss = [...f.elements].filter(x => x.required && x.offsetParent && !x.value.trim()).map(x => x.dataset.label);
    if (miss.length) { $('.er').textContent = 'Please fill in: ' + miss.join(', '); return; }
    sv.disabled = true;
    try { await save(d, f); await reload(); toast(done); }
    catch (e) { if (e.status !== 401) { $('.er').textContent = e.message; sv.disabled = false; scrollTo(0, 0); } }
  };
  scrollTo(0, 0);
  return f;
}
const field = (label, name, v, o = {}) => `<label class="f ${o.cls || ''}">${label}${o.req ? ' *' : ''}${
  o.options ? `<select name="${name}">${opts(o.options, v)}</select>`
  : o.area ? `<textarea name="${name}" data-label="${label}" ${o.req ? 'required' : ''}>${esc(v)}</textarea>`
  : `<input name="${name}" data-label="${label}" type="${o.type || 'text'}" value="${esc(v)}" ${o.req ? 'required' : ''} ${o.attr || ''}>`}${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
const check = (label, name, on, hint) => `<label class="c"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;

/* ---------- jobs ---------- */
function jobs(){
  $('#v').innerHTML = `<div class="bar"><input id="q" type="search" placeholder="Search jobs" aria-label="Search jobs" value="${esc(flt.q)}">
    <select id="ff" aria-label="Fair">${opts([['', 'All fairs'], ...S.fairs.map(f => [f.name, f.fair_name])], flt.fair)}</select>
    <select id="ft" aria-label="Type">${opts([['', 'All types'], ...Object.keys(TYPES)], flt.type)}</select>
    <select id="fs" aria-label="Status">${opts([['', 'Open and closed'], 'Open', 'Closed'], flt.status)}</select>
    ${S.me.can_add ? '<button class="b p" id="ad">+ Add job</button>' : ''}</div><div class="m" id="n"></div><div class="list" id="ls"></div>`;
  const draw = () => {
    const q = flt.q.toLowerCase();
    const r = S.jobs.filter(j => (!flt.fair || j.fairs.includes(flt.fair)) && (!flt.type || j.opportunity_type === flt.type) && (!flt.status || j.status === flt.status)
      && (!q || [j.job_title, j.department, j.name, j.location].join(' ').toLowerCase().includes(q)));
    $('#n').innerHTML = `<p class="who">${num(r.length, 'job')}</p>`;
    $('#ls').innerHTML = r.map(j => { const c = j.status === 'Closed', i = S.jobs.indexOf(j); return `<div class="it ${c ? 'off' : ''}"><div><b>${esc(j.job_title)}</b><span class="t ${c ? 'x' : ''}">${esc(j.status)}</span>
      <div class="m">${esc([j.name, j.opportunity_type, j.department, j.location].filter(Boolean).join(' · '))} · ${num(j.applications, 'application')}</div><div class="m">${esc(j.fairs.map(fairName).join(', ') || 'No fair')}</div></div>
      <div class="a">${S.me.can_add ? `<button class="b s" data-a="edit" data-i="${i}">Edit</button><button class="b s" data-a="flip" data-i="${i}">${c ? 'Reopen' : 'Close'}</button>` : ''}${S.me.can_delete ? `<button class="b s d" data-a="del" data-i="${i}">Delete</button>` : ''}</div></div>`; }).join('')
      || '<div class="empty">No jobs match.</div>';
  };
  $('#q').oninput = e => { flt.q = e.target.value; draw(); };
  [['#ff', 'fair'], ['#ft', 'type'], ['#fs', 'status']].forEach(([s, k]) => $(s).onchange = e => { flt[k] = e.target.value; draw(); });
  if ($('#ad')) $('#ad').onclick = () => jobForm();
  $('#ls').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const j = S.jobs[b.dataset.i];
    if (b.dataset.a === 'edit') jobForm(j);
    if (b.dataset.a === 'flip') { const st = j.status === 'Closed' ? 'Open' : 'Closed'; act(() => call('save_job', {name: j.name, data: {status: st}}), st === 'Closed' ? 'Job closed. It is off the portal.' : 'Job reopened.'); }
    if (b.dataset.a === 'del' && await ask('Delete this job?', `“${j.job_title}” will be removed from every fair. ${j.applications ? `Its ${num(j.applications, 'application')} will be kept. ` : ''}To only hide it, use Close instead.`, 'Delete job'))
      act(() => call('delete_job', {name: j.name}), 'Job deleted.');
  };
  draw();
}
function jobForm(j){
  const n = !j; j = j || {opportunity_type: flt.type || '2027 Talent Pool', status: 'Open', sort_order: 0, fairs: [flt.fair || (S.fairs.find(f => f.is_current) || {}).name]};
  const depts = [...new Set(S.jobs.map(x => x.department))].sort();
  const list = S.fairs.filter(f => f.status === 'Open' || j.fairs.includes(f.name));
  const f = page(n ? 'Add job' : j.job_title, `<div class="g">
    ${field('Job title', 'job_title', j.job_title, {req: 1})}
    ${field('Show under', 'opportunity_type', j.opportunity_type, {options: Object.keys(TYPES)})}
    ${field('Function', 'department', j.department, {req: 1, attr: 'list="dp"', hint: 'Candidates filter by this. Pick an existing one when you can.'})}
    ${field('Status', 'status', j.status, {options: ['Open', 'Closed'], hint: 'Closed jobs are kept here but hidden from the portal.'})}
    ${field('Location', 'location', j.location)}
    ${field('Order', 'sort_order', j.sort_order, {type: 'number', hint: 'Smaller numbers come first.'})}
    ${field('Areas or section', 'section', j.section, {cls: 'ni'})}${field('Hiring period', 'period', j.period, {cls: 'ro', hint: 'For example Q4 2026.'})}</div>
    <datalist id="dp">${depts.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <fieldset><legend>Show at these fairs *</legend>${list.map(x => `<label class="c"><input type="checkbox" data-multi="1" name="fair" value="${esc(x.name)}" ${j.fairs.includes(x.name) ? 'checked' : ''}><span>${esc(x.fair_name)}${x.is_current ? ' <span class="t now">Current</span>' : ''}</span></label>`).join('')}</fieldset>
    ${field('Job purpose', 'purpose', j.purpose, {area: 1, req: 1})}
    ${field('Key accountabilities', 'duties', j.duties, {area: 1, hint: 'One point per line.'})}
    ${field('Minimum requirements', 'requirements', j.requirements, {area: 1, hint: 'One point per line.'})}
    ${field('Success measures', 'kpis', j.kpis, {area: 1, cls: 'ni', hint: 'One point per line. Optional.'})}
    ${field('Internship tracks', 'tracks', j.tracks, {area: 1, req: 1, cls: 'io', hint: 'One track per line: Name | Months | Who can apply | Description'})}
    ${check('Hide applicant names', 'hide_names', j.hide_names, 'Keeps names off the dashboard and Telegram, for roles where applying is itself sensitive.')}`,
    (d, fm) => { d.fairs = [...fm.querySelectorAll('[name=fair]:checked')].map(x => x.value); d.sort_order = +d.sort_order || 0; return call('save_job', {name: n ? '' : j.name, data: d}); },
    n ? 'Job added.' : 'Job saved.');
  const t = () => { const v = f.opportunity_type.value, show = (c, on) => f.querySelectorAll(c).forEach(x => x.style.display = on ? '' : 'none'); show('.io', v === 'Internship'); show('.ni', v !== 'Internship'); show('.ro', v === '2026 Role'); };
  f.opportunity_type.onchange = t; t();
}

/* ---------- fairs ---------- */
function fairs(){
  $('#v').innerHTML = `<div class="bar"><h1>Fairs</h1><button class="b p" id="ad">+ Add fair</button></div><div class="list" id="ls">${S.fairs.map((f, i) => { const link = location.origin + '/rfare' + (f.is_current ? '' : '?fair=' + f.name); return `<div class="it ${f.status === 'Closed' ? 'off' : ''}"><div>
    <b>${esc(f.fair_name)}</b>${f.is_current ? '<span class="t now">Current</span>' : ''}${f.status === 'Closed' ? '<span class="t x">Closed</span>' : ''}
    <div class="m">${esc([f.location, [f.start_date, f.end_date].filter(Boolean).join(' to ')].filter(Boolean).join(' · '))}</div><div class="m">${num(f.jobs, 'open job')} · ${num(f.applications, 'application')}</div>${f.status === 'Open' ? `<div class="m">${esc(link)}</div>` : ''}</div>
    <div class="a"><button class="b s" data-a="jobs" data-i="${i}">See jobs</button>${f.is_current || f.status === 'Closed' ? '' : `<button class="b s" data-a="cur" data-i="${i}">Make current</button>`}<button class="b s" data-a="edit" data-i="${i}">Edit</button>${f.is_current ? '' : `<button class="b s d" data-a="del" data-i="${i}">Delete</button>`}</div></div>`; }).join('')}</div>`;
  $('#ad').onclick = () => fairForm();
  $('#ls').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const f = S.fairs[b.dataset.i];
    if (b.dataset.a === 'jobs') { flt = {fair: f.name, type: '', status: '', q: ''}; tab = 'jobs'; shell(); }
    if (b.dataset.a === 'edit') fairForm(f);
    if (b.dataset.a === 'cur' && await ask('Make this the current fair?', `The main QR code (/rfare) will open “${f.fair_name}” with its ${num(f.jobs, 'open job')}.`, 'Make current')) act(() => call('save_fair', {name: f.name, data: {is_current: 1}}), 'Current fair changed.');
    if (b.dataset.a === 'del' && await ask('Delete this fair?', `“${f.fair_name}” will be removed.`, 'Delete fair')) act(() => call('delete_fair', {name: f.name}), 'Fair deleted.');
  };
}
function fairForm(f){
  const n = !f; f = f || {status: 'Open'};
  page(n ? 'Add fair' : f.fair_name, `<div class="g">${field('Fair name', 'fair_name', f.fair_name, {req: 1})}${field('Badge text', 'badge', f.badge, {hint: 'Short text at the top of the portal, e.g. AmCham Expo · 11–12 Dec.'})}
    ${field('Start date', 'start_date', f.start_date, {type: 'date'})}${field('End date', 'end_date', f.end_date, {type: 'date'})}${field('Location', 'location', f.location)}
    ${n ? field('Start with the jobs of', 'copy_from', '', {options: [['', 'No jobs, I will choose them'], ...S.fairs.map(x => [x.name, x.fair_name])]}) : f.is_current ? '' : field('Status', 'status', f.status, {options: ['Open', 'Closed']})}</div>`,
    d => call('save_fair', {name: n ? '' : f.name, data: d}), n ? 'Fair added.' : 'Fair saved.');
}

/* ---------- users ---------- */
function users(){
  const R = u => [u.can_add && 'Add and edit jobs', u.can_delete && 'Delete jobs', u.can_dashboard && 'Dashboard'].filter(Boolean).join(' · ') || 'View jobs only';
  $('#v').innerHTML = `<div class="bar"><h1>Users</h1><button class="b p" id="ad">+ Add user</button></div><div class="list" id="ls">${S.users.map((u, i) => `<div class="it ${u.enabled ? '' : 'off'}"><div><b>${esc(u.full_name || u.name)}</b>${u.enabled ? '' : '<span class="t x">Blocked</span>'}
    <div class="m">${esc(u.name)}</div><div class="m">${R(u)}</div></div><div class="a"><button class="b s" data-a="edit" data-i="${i}">Edit</button><button class="b s d" data-a="del" data-i="${i}">Delete</button></div></div>`).join('') || '<div class="empty">No users yet. Add someone and choose what they can do.</div>'}</div>`;
  $('#ad').onclick = () => userForm();
  $('#ls').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const u = S.users[b.dataset.i];
    if (b.dataset.a === 'edit') userForm(u);
    if (b.dataset.a === 'del' && await ask('Delete this user?', `${u.full_name || u.name} will not be able to sign in any more.`, 'Delete user')) act(() => call('delete_user', {name: u.name}), 'User deleted.');
  };
}
function userForm(u){
  const n = !u; u = u || {enabled: 1};
  page(n ? 'Add user' : u.full_name || u.name, `<div class="g">${field('Full name', 'full_name', u.full_name)}${n ? field('Username', 'username', '', {req: 1, attr: 'autocapitalize="none" autocomplete="off"', hint: 'English letters, numbers, dots or dashes.'}) : '<span></span>'}
    ${field(n ? 'Password' : 'New password', 'password', '', {type: 'password', req: n, attr: 'autocomplete="new-password"', hint: n ? 'At least 8 characters.' : 'Leave empty to keep the current one.'})}</div>
    <fieldset><legend>What they can do</legend>${check('Add and edit jobs', 'can_add', u.can_add, 'Also closes and reopens them.')}${check('Delete jobs', 'can_delete', u.can_delete)}${check('See the dashboard', 'can_dashboard', u.can_dashboard)}</fieldset>
    ${check('Can sign in', 'enabled', u.enabled, 'Untick to block this person without deleting them.')}`,
    d => call('save_user', {name: n ? '' : u.name, data: d}), n ? 'User added.' : 'User saved.');
}

if (BOOT.owner || localStorage.getItem(KEY)) reload().catch(e => { if (e.status !== 401) app.innerHTML = `<p class="empty">${esc(e.message)}</p>`; }); else login();
