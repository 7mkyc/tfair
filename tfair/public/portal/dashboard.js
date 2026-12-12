/* Live dashboard for /rfare/dashboard: password sign-in, then counts refreshed every 10 seconds. */
const BOOT = window.TFAIR_DASH || {};
const TOKEN_KEY = 'tfair-dash-token';
const REFRESH_MS = 10000;
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Number(n || 0).toLocaleString('en-US');
let timer = null, last = null, built = false, fair = '';

async function call(method, data){
  const r = await fetch('/api/method/tfair.api.' + method, {
    method:'POST', credentials:'same-origin',
    headers:{'Content-Type':'application/json', Accept:'application/json', 'X-Frappe-CSRF-Token': BOOT.csrf_token || ''},
    body: JSON.stringify(data || {})
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    let msg = r.status === 429 ? 'Too many attempts. Wait a few minutes and try again.' : 'Something went wrong. Try again.';
    try { if (j._server_messages) msg = JSON.parse(JSON.parse(j._server_messages)[0]).message.replace(/<[^>]+>/g, ''); } catch (e) {}
    const err = new Error(msg); err.status = r.status; throw err;
  }
  return j.message;
}

/* ---------- sign-in ---------- */
function login(msg){
  clearInterval(timer); built = false; last = null;
  app.innerHTML = `<div class="login"><form id="lf">
    <div class="logo"></div>
    <h1>Live dashboard</h1>
    <p>${esc(BOOT.fair_name || 'Career fair')} · applications as they come in.</p>
    <input type="password" name="pw" placeholder="Dashboard password" autocomplete="current-password" autofocus>
    <div class="err" id="er">${esc(msg || '')}</div>
    <button class="btn" id="go">Open dashboard</button>
  </form></div>`;
  const f = document.getElementById('lf');
  f.onsubmit = async e => {
    e.preventDefault();
    const b = document.getElementById('go'); b.disabled = true; b.textContent = 'Checking…';
    try {
      const r = await call('dashboard_login', {password: f.pw.value});
      localStorage.setItem(TOKEN_KEY, r.token);
      start();
    } catch (err) {
      document.getElementById('er').textContent = err.message;
      b.disabled = false; b.textContent = 'Open dashboard'; f.pw.select();
    }
  };
}

/* ---------- dashboard ---------- */
function shell(){
  app.innerHTML = `
  <header class="top"><div class="wrap">
    <div class="logo"></div><div class="ttl">Expo live dashboard</div><select id="fair" class="out" aria-label="Fair"><option value="">All fairs</option></select><div class="sp"></div>
    <div class="live" id="live"><i></i><span>Connecting…</span></div>
    ${BOOT.signed_in_hr ? '' : '<button class="out" id="out">Sign out</button>'}
  </div></header>
  <main class="wrap">
    <section class="hero">
      <div class="big" id="bigc"><small>Applications so far</small><b id="total">–</b><span id="sub">&nbsp;</span></div>
      <div class="tiles">
        <div class="tile" id="t-today"><small>Today</small><b>–</b></div>
        <div class="tile" id="t-hour"><small>Last hour</small><b>–</b></div>
        <div class="tile" id="t-opt"><small>Joined talent pool</small><b>–</b></div>
        <div class="tile" id="t-roles"><small>2026 roles</small><b>–</b></div>
        <div class="tile" id="t-pool"><small>2027 talent pool</small><b>–</b></div>
        <div class="tile" id="t-intern"><small>Internships</small><b>–</b></div>
      </div>
    </section>
    <section class="grid">
      <div class="panel wide"><h2>Applications per hour <span>· today</span></h2><div id="hours"></div></div>
      <div class="panel"><h2>Latest applications</h2><ul class="latest" id="latest"></ul></div>
      <div class="panel"><h2>By function</h2><div id="func"></div></div>
      <div class="panel"><h2>Top roles</h2><div id="roles"></div></div>
      <div class="panel"><h2>Career level</h2><div id="level"></div><h2 style="margin-top:18px">Residence <span>· top 8</span></h2><div id="res"></div></div>
      <div class="panel wide"><h2>By fair <span>· applications and open jobs</span></h2><div id="fairs"></div></div>
    </section>
  </main>`;
  const out = document.getElementById('out');
  if (out) out.onclick = () => { localStorage.removeItem(TOKEN_KEY); login(); };
  document.getElementById('fair').onchange = e => { fair = e.target.value; last = null; refresh(); };
  built = true;
}

function setTile(id, v, prev){
  const el = document.getElementById(id); const b = el.querySelector('b');
  b.textContent = fmt(v);
  if (prev != null && v !== prev) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
}

function bars(id, items){
  const el = document.getElementById(id);
  if (!items.length) { el.innerHTML = '<div class="empty">No applications yet.</div>'; return; }
  const max = Math.max(...items.map(x => x.count), 1);
  el.innerHTML = items.map(x => `<div class="hb" title="${esc(x.label)}: ${fmt(x.count)}">
    <span class="l">${esc(x.label)}</span><span class="t"><i style="width:${(x.count / max * 100).toFixed(1)}%"></i></span><span class="n">${fmt(x.count)}</span></div>`).join('');
}

function hoursChart(per){
  const el = document.getElementById('hours');
  if (!per.length) { el.innerHTML = '<div class="empty">No applications today yet.</div>'; return; }
  const lo = Math.min(9, ...per.map(p => p.hour)), hi = Math.max(lo + 8, ...per.map(p => p.hour));
  const map = Object.fromEntries(per.map(p => [p.hour, p.count]));
  const hrs = []; for (let h = lo; h <= hi; h++) hrs.push(h);
  const max = Math.max(...hrs.map(h => map[h] || 0), 1);
  const lab = h => (h % 12 || 12) + (h < 12 ? 'am' : 'pm');
  el.innerHTML = `<div class="cols">${hrs.map(h => { const v = map[h] || 0; return `<div class="col" title="${lab(h)}–${lab(h + 1)}: ${fmt(v)}">
      ${v ? `<em>${fmt(v)}</em>` : ''}<i style="height:${v ? Math.max(v / max * 100, 3) : 0}%"></i></div>`; }).join('')}</div>
    <div class="xl">${hrs.map(h => `<span>${lab(h)}</span>`).join('')}</div>`;
}

function fairList(list){
  const sel = document.getElementById('fair');
  const html = '<option value="">All fairs</option>' + list.map(f => `<option value="${esc(f.code)}">${esc(f.name)}</option>`).join('');
  if (sel.dataset.h !== html) { sel.innerHTML = html; sel.dataset.h = html; sel.value = fair; }
  bars('fairs', list.map(f => ({label: f.name, count: f.applications})));
  document.querySelectorAll('#fairs .hb').forEach((el, i) => { el.querySelector('.l').textContent = `${list[i].name} · ${fmt(list[i].jobs)} ${list[i].jobs === 1 ? 'job' : 'jobs'}`; });
}

function render(d){
  if (!built) shell();
  const p = last || {};
  fairList(d.fairs || []);
  const big = document.getElementById('total');
  big.textContent = fmt(d.total);
  if (last && d.total !== p.total) { const c = document.getElementById('bigc'); c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); }
  document.getElementById('sub').textContent = d.duplicates ? `${fmt(d.duplicates)} flagged as possible duplicates` : 'Every submission from the booth QR';
  setTile('t-today', d.today, p.today);
  setTile('t-hour', d.last_hour, p.last_hour);
  setTile('t-opt', d.opt_in, p.opt_in);
  setTile('t-roles', d.by_type['2026 Role'], p.by_type && p.by_type['2026 Role']);
  setTile('t-pool', d.by_type['2027 Talent Pool'], p.by_type && p.by_type['2027 Talent Pool']);
  setTile('t-intern', d.by_type['Internship'], p.by_type && p.by_type['Internship']);
  hoursChart(d.per_hour);
  bars('func', d.by_function);
  bars('roles', d.top_roles);
  bars('level', d.by_level);
  bars('res', d.by_residence);
  const seen = new Set((p.latest || []).map(x => x.ref));
  document.getElementById('latest').innerHTML = d.latest.length ? d.latest.map(x => `
    <li class="${last && !seen.has(x.ref) ? 'new' : ''}"><span class="av">${esc((x.first_name || '?')[0].toUpperCase())}</span>
      <div><b>${esc(x.first_name)}</b><div class="r">${esc(x.role)}</div></div><span class="tm">${esc(x.at)}</span></li>`).join('')
    : '<li class="empty" style="display:block">No applications yet.</li>';
  const lv = document.getElementById('live'); lv.classList.remove('off');
  lv.querySelector('span').textContent = `Live · updated ${d.server_time}`;
  last = d;
}

async function refresh(){
  try {
    const asked = fair;
    const d = await call('dashboard_stats', {token: localStorage.getItem(TOKEN_KEY) || '', fair: asked});
    if (asked === fair) render(d);
  } catch (err) {
    if (err.status === 401 || err.status === 403) { localStorage.removeItem(TOKEN_KEY); login('Please sign in again.'); return; }
    const lv = document.getElementById('live');
    if (lv) { lv.classList.add('off'); lv.querySelector('span').textContent = 'Offline · retrying…'; }
  }
}

function start(){
  clearInterval(timer);
  refresh();
  timer = setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MS);
}

if (BOOT.signed_in_hr || localStorage.getItem(TOKEN_KEY)) start(); else login();
document.addEventListener('visibilitychange', () => { if (!document.hidden && timer) refresh(); });
