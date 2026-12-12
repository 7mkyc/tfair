const BOOT = window.TFAIR_BOOT || {};
const DATA = BOOT.jobs;
const LINKS = Object.assign({linkedin:"https://www.linkedin.com/company/tankgroup/posts/", website:"https://www.tankwaters.com"}, BOOT.links || {});
const ROUTES = {
  roles:  {key:'roles',  name:'2026 Open Roles',        short:'2026 role',        icon:'💼', bg:'#e8f3fb', items:DATA.vacancies,
           blurb:'Current vacancies we are hiring for now.'},
  pool:   {key:'pool',   name:'2027 Future Talent Pool', short:'2027 talent pool', icon:'🌱', bg:'#e6f5ef', items:DATA.pool,
           blurb:DATA.poolIntro},
  intern: {key:'intern', name:'Internships',             short:'Internship',       icon:'🎓', bg:'#fdf1e3', items:DATA.internships,
           blurb:'Summer (July–September) and Winter (Round 1 & 2) programs for students and fresh graduates.'}
};
const GOVS = ['Cairo','Giza','Alexandria','Qalyubia','Sharqia','Dakahlia','Gharbia','Monufia','Beheira','Kafr El Sheikh','Damietta','Port Said','Ismailia','Suez','Faiyum','Beni Suef','Minya','Asyut','Sohag','Qena','Luxor','Aswan','Red Sea','Matrouh','North Sinai','South Sinai','New Valley','Outside Egypt'];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app = $('#app');
let state = {q:'', dept:'', loc:''};

function go(h){ location.hash = h; }
function toast(t){ const el=$('#toast'); el.textContent=t; el.classList.add('on'); setTimeout(()=>el.classList.remove('on'),2200); }
function find(route,id){ return ROUTES[route]?.items.find(x=>x.id===id); }
function itemMeta(route,it){
  if(route==='roles') return `<span class="tag b">${esc(it.dept)}</span>${it.location?`<span class="tag">📍 ${esc(it.location)}</span>`:''}<span class="tag">${esc(it.id)}</span>`;
  if(route==='pool') return `<span class="tag g">Talent Pool 2027</span><span class="tag">${esc(it.dept)}</span>${it.location?`<span class="tag">📍 ${esc(it.location)}</span>`:''}`;
  return `<span class="tag o">${esc(it.dept)}</span>${it.location?`<span class="tag">📍 ${esc(it.location)}</span>`:''}<span class="tag">${it.tracks.length} ${it.tracks.length===1?'track':'tracks'}</span>`;
}
function cardTitle(route,it){ return route==='intern' ? `${it.title} Internship` : it.title; }

/* ---------- views ---------- */
function home(){
  const nInt = DATA.internships.reduce((s,p)=>s+p.tracks.length,0);
  const counts = {roles:`${DATA.vacancies.length} vacancies`, pool:`${DATA.pool.length} opportunities`, intern:`${DATA.internships.length} programs · ${nInt} placements`};
  app.innerHTML = `
  <div class="hero"><div class="wrap">
    <div class="eyebrow">Welcome to the Tank booth 👋</div>
    <h1>Build what keeps Egypt’s homes refreshed — with Tank.</h1>
    <p>Pick a role, apply in two minutes, and you’re in. Our Talent Acquisition team reviews every application.</p>
    <form class="search" onsubmit="event.preventDefault();state.q=this.q.value;go('#/all')">
      <input name="q" placeholder="Search a job title, function or city…" autocomplete="off">
      <button>Search</button>
    </form>
  </div></div>
  <div class="wrap">
    <div class="routes">
      ${Object.values(ROUTES).map(r=>`
      <button class="route" onclick="state={q:'',dept:'',loc:''};go('#/${r.key}')">
        <div class="ic" style="background:${r.bg}">${r.icon}</div>
        <h3>${r.name}</h3><div class="n">${counts[r.key]}</div>
        <div class="go">Browse →</div>
      </button>`).join('')}
    </div>
    <section class="block">
      <div class="h2"><h2>Hiring now</h2><a onclick="go('#/roles')">See all ${DATA.vacancies.length} →</a></div>
      <div class="grid">${DATA.vacancies.slice(0,4).map(v=>card('roles',v)).join('')}</div>
    </section>
    <section class="block">
      <div class="h2"><h2>Not sure which role fits?</h2></div>
      <div class="job" onclick="go('#/apply')" style="flex-direction:row;align-items:center;gap:14px">
        <div style="font-size:26px">✍️</div>
        <div style="flex:1"><h3>General application</h3><p>Choose your role inside the form — 2026 role, 2027 talent pool or internship.</p></div>
        <b style="color:var(--blue)">Apply →</b>
      </div>
    </section>
    <section class="block">
      <div class="h2"><h2>How it works</h2></div>
      <div class="journey">
        <div class="step"><b>01 · SCAN</b><span>You’re here from the booth QR.</span></div>
        <div class="step"><b>02 · BROWSE</b><span>Open roles, talent pool or internships.</span></div>
        <div class="step"><b>03 · APPLY</b><span>Your details + CV. Takes ~2 minutes.</span></div>
        <div class="step"><b>04 · CONFIRM</b><span>Get a reference number instantly.</span></div>
      </div>
    </section>
  </div>
  <footer>${esc(DATA.about)}<br><br>Tank for Industry &amp; Trade · <a href="${esc(LINKS.website)}" target="_blank" rel="noopener">${esc(LINKS.website.replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,""))}</a></footer>`;
}

function card(route,it){
  const right = route==='roles' ? it.period : route==='intern' ? it.id : 'Register interest';
  return `<div class="job" onclick="go('#/${route}/${encodeURIComponent(it.id)}')">
    <div class="meta">${itemMeta(route,it)}</div>
    <h3>${esc(cardTitle(route,it))}</h3>
    <p>${esc(it.purpose)}</p>
    <div class="row"><span>${esc(right)}</span><b>View & apply →</b></div>
  </div>`;
}

function list(route){
  const all = route==='all';
  const srcs = all ? Object.keys(ROUTES) : [route];
  const R = ROUTES[route];
  const pool = srcs.flatMap(k=>ROUTES[k].items.map(it=>({k,it})));
  const depts = [...new Set(pool.map(x=>x.it.dept))].sort();
  const locs = [...new Set(pool.map(x=>x.it.location).filter(Boolean))].sort();
  app.innerHTML = `
  <div class="pagehead"><div class="wrap">
    <button class="back" onclick="go('#/')">← Home</button>
    <h1>${all?'Search all opportunities':R.icon+' '+R.name}</h1>
    <p>${all?'2026 roles, 2027 talent pool and internships':esc(R.blurb)}</p>
    <div class="filters">
      <input id="q" placeholder="Search title, function, skill…" value="${esc(state.q)}">
      ${locs.length?`<select id="loc"><option value="">All locations</option>${locs.map(l=>`<option ${l===state.loc?'selected':''}>${esc(l)}</option>`).join('')}</select>`:''}
    </div>
    <div class="chips" id="chips">
      <button class="chip ${state.dept?'':'on'}" data-d="">All functions</button>
      ${depts.map(d=>`<button class="chip ${d===state.dept?'on':''}" data-d="${esc(d)}">${esc(d)}</button>`).join('')}
    </div>
  </div></div>
  <div class="wrap"><div class="count" id="cnt"></div><div class="grid" id="res"></div></div>`;
  const draw = ()=>{
    const q = state.q.trim().toLowerCase();
    const res = pool.filter(({it})=>(!state.dept||it.dept===state.dept)&&(!state.loc||it.location===state.loc)&&
      (!q || JSON.stringify(it).toLowerCase().includes(q)));
    $('#cnt').textContent = `${res.length} ${res.length===1?'opportunity':'opportunities'}`;
    $('#res').innerHTML = res.length ? res.map(({k,it})=>card(k,it)).join('')
      : `<div class="empty" style="grid-column:1/-1">No match. Try another word — or <a href="#/apply">send a general application</a>.</div>`;
  };
  $('#q').oninput = e=>{state.q=e.target.value;draw();};
  if($('#loc')) $('#loc').onchange = e=>{state.loc=e.target.value;draw();};
  $('#chips').onclick = e=>{ const b=e.target.closest('.chip'); if(!b) return;
    state.dept=b.dataset.d; document.querySelectorAll('.chip').forEach(c=>c.classList.toggle('on',c===b)); draw(); };
  draw();
}

function detail(route,id){
  const it = find(route,id); if(!it) return go('#/'+route);
  const R = ROUTES[route];
  let body = `<h4>${route==='intern'?'Program overview':'Job purpose'}</h4><p style="margin:0">${esc(it.purpose)}</p>
    ${it.duties.length?`<h4>${route==='intern'?'What you’ll work on':'Key accountabilities'}</h4><ul>${it.duties.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}`;
  if(it.kpis&&it.kpis.length) body += `<h4>${route==='pool'?'Examples of success measures':'How success is measured'}</h4><ul>${it.kpis.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
  if(it.reqs.length) body += `<h4>${route==='intern'?'Who can apply':'Minimum requirements'}</h4><ul>${it.reqs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
  if(route==='intern') body += `<h4>Choose your track</h4><div class="tracks">${it.tracks.map((t,i)=>`
    <label class="track ${i===0?'on':''}"><input type="radio" name="trk" value="${i}" ${i===0?'checked':''}>
      <div><b>${esc(t.name)} · ${esc(t.months)}</b><small>${esc(t.who)}</small>${t.desc?`<p>${esc(t.desc)}</p>`:''}</div></label>`).join('')}</div>`;
  if(route==='pool') body += `<div class="note">ℹ️ ${esc(DATA.poolIntro)}</div>`;
  app.innerHTML = `
  <div class="pagehead"><div class="wrap"><button class="back" onclick="go('#/${route}')">← ${esc(R.name)}</button></div></div>
  <div class="wrap"><div class="detail">
    <div class="meta" style="display:flex;gap:6px;flex-wrap:wrap">${itemMeta(route,it)}${route!=='intern'&&it.section?`<span class="tag">${esc(it.section)}</span>`:''}</div>
    <h1>${esc(cardTitle(route,it))}</h1>
    ${body}
  </div></div>
  <div class="cta"><div class="wrap">
    <div class="what">Applying for<br><b>${esc(cardTitle(route,it))}</b></div>
    <button class="btn" id="ap">Apply now</button>
  </div></div>`;
  document.querySelectorAll('.track input').forEach(r=>r.onchange=()=>document.querySelectorAll('.track').forEach(t=>t.classList.toggle('on',t.contains(document.querySelector('.track input:checked')))));
  $('#ap').onclick = ()=>{ const t=document.querySelector('.track input:checked'); go(`#/apply/${route}/${encodeURIComponent(id)}${t?'/'+t.value:''}`); };
}

/* ---------- application form ---------- */
function applyForm(route,id,trk){
  const it = route && find(route,id);
  const opt = (k)=>ROUTES[k].items.map(x=>`<option value="${k}|${esc(x.id)}">${esc(cardTitle(k,x))}${k==='roles'?' · '+esc(x.id):''}</option>`).join('');
  const picker = `
    <label class="fld" id="f-role">I’m applying for
      <select name="role"><option value="">Select…</option>
        <optgroup label="2026 Open Roles">${opt('roles')}</optgroup>
        <optgroup label="2027 Future Talent Pool">${opt('pool')}</optgroup>
        <optgroup label="Internships">${opt('intern')}</optgroup>
      </select><div class="er">Please choose a role.</div></label>
    <label class="fld" id="f-track" style="display:none">Internship track<select name="track"></select></label>`;
  app.innerHTML = `
  <div class="pagehead"><div class="wrap">
    <button class="back" onclick="history.back()">← Back</button>
    <h1>Your application</h1><p>About 2 minutes. Fields marked optional can be skipped.</p>
  </div></div>
  <div class="wrap"><form class="apply" id="frm" novalidate>
    ${it ? `<div class="picked"><div class="x"><small>${esc(ROUTES[route].short)}${route==='intern'?' · '+esc(it.tracks[trk||0].name):''}</small>
       <b>${esc(cardTitle(route,it))}</b></div><button type="button" onclick="go('#/apply')">Change</button></div>
       <input type="hidden" name="role" value="${route}|${esc(id)}"><input type="hidden" name="track" value="${trk||0}">` : ''}

    <fieldset><legend><span>1</span>Identity &amp; role</legend>
      ${it ? '' : picker}
      <label class="fld" id="f-name">Full legal name (in English)
        <input name="name" autocomplete="name" placeholder="e.g. Ahmed Mohamed Ali Hassan">
        <div class="er">Please enter your full name in English letters (at least 3 names).</div></label>
      <div class="f2" style="margin-top:12px">
        <label class="fld" id="f-mobile">Mobile number
          <input name="mobile" inputmode="tel" autocomplete="tel" placeholder="01X XXXX XXXX">
          <div class="er">Enter a valid Egyptian mobile (010/011/012/015 + 8 digits).</div></label>
        <label class="fld" id="f-email">Email
          <input name="email" type="email" autocomplete="email" placeholder="name@example.com">
          <div class="er">Enter a valid email address.</div></label>
      </div>
      <div class="f2" style="margin-top:12px">
        <label class="fld" id="f-gov">Residence (governorate)
          <select name="gov"><option value="">Select…</option>${GOVS.map(g=>`<option>${g}</option>`).join('')}</select>
          <div class="er">Please choose where you live.</div></label>
        <label class="fld" id="f-nid">National ID number
          <input name="nid" inputmode="numeric" maxlength="20" placeholder="14 digits" autocomplete="off">
          <div class="hint" id="nidcount">0 / 14 digits</div>
          <div class="hint">Only used to avoid duplicate profiles — never in hiring decisions.</div>
          <div class="er">National ID must be exactly 14 digits.</div></label>
      </div>
      <label class="fld" id="f-level" style="margin-top:12px">Career level
        <div class="seg" data-name="level">${['Student','Fresh graduate','1–3 years','3–5 years','5+ years'].map(x=>`<button type="button">${x}</button>`).join('')}</div>
        <input type="hidden" name="level"><div class="er">Please pick one.</div></label>
    </fieldset>

    <fieldset><legend><span>2</span>Documents &amp; privacy</legend>
      <div class="fld" id="f-cv">CV <span class="opt">(optional)</span>
        <label class="drop" id="cvdrop"><input type="file" name="cv" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg">
          <div class="big">📄</div><b>Tap to upload your CV</b><small>PDF, DOC, DOCX, PNG or JPEG · up to 10 MB</small></label>
      </div>
      <div class="fld" style="margin-top:12px">Supporting file <span class="opt">(optional — cover letter, recommendation, certificate)</span>
        <label class="drop" id="supdrop"><input type="file" name="sup" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg">
          <b>+ Add a file</b><small>Up to 10 MB</small></label></div>
      <div class="fld" style="margin-top:14px">Privacy notice
        <div class="privacy">
          <p><b>Who controls your data.</b> Tank for Industry &amp; Trade controls the contact details, CV, role choice, answers and optional documents you submit here.</p>
          <p><b>Why we use it.</b> To manage recruitment, contact you, prevent duplicate records and meet legal duties. Considering you for future roles needs your separate opt-in below.</p>
          <p><b>National ID.</b> Collected only to prevent duplicate profiles; not used in hiring decisions. Access is restricted; it is encrypted, masked and deleted or anonymized after 36–48 months.</p>
          <p><b>Access &amp; retention.</b> Limited to authorized TA/HR and approved processors. Data is kept 36–48 months, then updated, deleted or anonymized. You may exercise your PDPL rights or complain to the Personal Data Protection Center. Contact: careers@tankgroup.com</p>
          <p><b>Equal opportunity.</b> We use job-related criteria only and do not discriminate in screening or hiring. Tell us if you need a reasonable accommodation.</p>
        </div></div>
      <label class="fld consent" id="f-ack"><input type="checkbox" name="ack"><span>I have read the privacy notice and agree to Tank processing my application for this recruitment.<div class="er">Required to submit.</div></span></label>
      <label class="consent"><input type="checkbox" name="future" checked><span>Also keep me in the Tank talent pool and contact me about future roles. <span style="color:var(--muted)">(optional)</span></span></label>
    </fieldset>

    <fieldset><legend><span>3</span>Make it stand out <span style="font-weight:400;color:var(--muted);font-size:13px">· optional</span></legend>
      <div class="f2">
        <label class="fld">LinkedIn profile<input name="linkedin" placeholder="linkedin.com/in/…"></label>
        <label class="fld">University / last employer<input name="org" placeholder="e.g. Cairo University"></label>
      </div>
      <div class="fld" style="margin-top:12px">Personal photo
        <label class="drop" id="phdrop"><input type="file" name="photo" accept="image/*"><b>+ Add a photo</b><small>JPEG or PNG</small></label></div>
      <div class="fld" style="margin-top:12px">30–60 second voice intro, in English
        <div id="rec" style="margin-top:5px;display:flex;gap:10px;align-items:center">
          <button type="button" class="btn ghost" id="recbtn" style="padding:10px 16px">🎙️ Record</button>
          <span id="recst" style="font-size:13px;color:var(--muted)">Tell us who you are and why Tank.</span></div></div>
    </fieldset>
  </form></div>
  <div class="cta"><div class="wrap">
    <div class="what" id="ctaw">Step 1 of 1 · <b>Review &amp; submit</b></div>
    <button class="btn" id="sub">Submit application</button>
  </div></div>`;

  const F = $('#frm');
  // role picker (general apply)
  if(!it){
    const sel=F.elements.role, trS=F.elements.track, trW=$('#f-track');
    sel.onchange=()=>{ const [k,i]=sel.value.split('|'); const x=k&&find(k,i);
      if(k==='intern'){ trS.innerHTML=x.tracks.map((t,j)=>`<option value="${j}">${esc(t.name)} · ${esc(t.months)}</option>`).join(''); trW.style.display='block'; }
      else trW.style.display='none';
      $('#ctaw').innerHTML = x?`Applying for<br><b>${esc(cardTitle(k,x))}</b>`:'Step 1 of 1 · <b>Review &amp; submit</b>'; };
  } else $('#ctaw').innerHTML = `Applying for<br><b>${esc(cardTitle(route,it))}</b>`;
  // segmented control
  F.querySelectorAll('.seg').forEach(sg=>sg.onclick=e=>{const b=e.target.closest('button');if(!b)return;
    sg.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); F.elements[sg.dataset.name].value=b.textContent;});
  // file drops
  const files={};
  const wire=(id,name,max)=>{ const d=$(id), inp=d.querySelector('input');
    inp.onchange=()=>{ const f=inp.files[0]; if(!f) return;
      if(f.size>max*1048576){ toast(`File is over ${max} MB`); inp.value=''; return; }
      files[name]=f; d.classList.add('has');
      d.querySelector('b').textContent='✓ '+f.name; const s=d.querySelector('small'); if(s) s.textContent=(f.size/1048576).toFixed(2)+' MB · tap to replace'; validate(false); }; };
  wire('#cvdrop','cv',10); wire('#supdrop','sup',10); wire('#phdrop','photo',5);
  // voice
  let rec=null, voice=null; // voice = {seconds, blob}
  $('#recbtn').onclick=async()=>{
    if(rec&&rec.state==='recording'){ rec.stop(); return; }
    try{ const st=await navigator.mediaDevices.getUserMedia({audio:true}); const ch=[]; rec=new MediaRecorder(st); const t0=Date.now(); let tm;
      rec.ondataavailable=e=>ch.push(e.data);
      rec.onstop=()=>{ clearInterval(tm); st.getTracks().forEach(t=>t.stop()); const s=Math.round((Date.now()-t0)/1000); voice={seconds:s, blob:new Blob(ch,{type:rec.mimeType||'audio/webm'})};
        $('#recst').innerHTML=`✓ ${s}s recorded <audio controls src="${URL.createObjectURL(new Blob(ch))}" style="height:32px;vertical-align:middle"></audio>`; $('#recbtn').textContent='🎙️ Re-record'; };
      rec.start(); $('#recbtn').textContent='⏹ Stop';
      tm=setInterval(()=>{const s=Math.round((Date.now()-t0)/1000);$('#recst').textContent=`Recording… ${s}s`; if(s>=60) rec.stop();},500);
    }catch(e){ $('#recst').textContent='Microphone not available on this device — you can skip this.'; }
  };

  // National ID: accept Arabic digits, ignore spaces/dashes, show a live count
  const nidVal=()=>F.elements.nid.value.replace(/[\u0660-\u0669]/g,d=>d.charCodeAt(0)-0x660).replace(/[\u06F0-\u06F9]/g,d=>d.charCodeAt(0)-0x6F0).replace(/\D/g,'');
  F.elements.nid.addEventListener('input',()=>{const n=nidVal().length; const c=$('#nidcount'); c.textContent=n===14?'✓ 14 digits — OK':n+' / 14 digits'; c.style.color=n===14?'var(--ok)':n>14?'var(--err)':'';});
  const rules = {
    role:   ()=>!!F.elements.role.value,
    name:   ()=>/^[A-Za-z][A-Za-z.'-]*(\s+[A-Za-z][A-Za-z.'-]*){2,}$/.test(F.elements.name.value.trim()),
    mobile: ()=>/^(\+?20|0)?1[0125]\d{8}$/.test(F.elements.mobile.value.replace(/[\s-]/g,'')),
    email:  ()=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(F.elements.email.value.trim()),
    gov:    ()=>!!F.elements.gov.value,
    nid:    ()=>/^\d{14}$/.test(nidVal()),
    level:  ()=>!!F.elements.level.value,
    ack:    ()=>F.elements.ack.checked
  };
  let tried=false;
  function validate(show){
    if(show) tried=true;
    let first=null;
    for(const [k,fn] of Object.entries(rules)){
      const ok=fn(); const el=$('#f-'+k);
      if(el) el.classList.toggle('bad', tried && !ok);
      if(!ok && !first) first=el;
    }
    return first;
  }
  F.addEventListener('input',()=>tried&&validate(false));
  F.addEventListener('change',()=>tried&&validate(false));
  $('#sub').onclick=async()=>{
    const bad=validate(true);
    if(bad){ bad.scrollIntoView({behavior:'smooth',block:'center'}); toast('Please complete the highlighted fields'); return; }
    const E=F.elements, [k,i]=E.role.value.split('|');
    const fd=new FormData();
    fd.append('fair',BOOT.fair||''); fd.append('route',k); fd.append('job_id',i); fd.append('track',k==='intern'?(E.track.value||'0'):'');
    fd.append('applicant_name',E.name.value.trim().replace(/\s+/g,' '));
    fd.append('mobile',E.mobile.value.replace(/[\s-]/g,'')); fd.append('email',E.email.value.trim());
    fd.append('governorate',E.gov.value); fd.append('national_id',nidVal()); fd.append('career_level',E.level.value);
    fd.append('linkedin',E.linkedin.value.trim()); fd.append('organization',E.org.value.trim());
    fd.append('privacy_ack',E.ack.checked?1:0); fd.append('talent_pool_opt_in',E.future.checked?1:0);
    if(files.cv) fd.append('cv',files.cv,files.cv.name);
    if(files.sup) fd.append('supporting',files.sup,files.sup.name);
    if(files.photo) fd.append('photo',files.photo,files.photo.name);
    if(voice&&voice.blob) fd.append('voice',voice.blob,'voice-intro.'+((voice.blob.type.split('/')[1]||'webm').split(';')[0]));
    const btn=$('#sub'); btn.disabled=true; btn.textContent='Sending…';
    try{
      const r=await fetch('/api/method/tfair.api.submit',{method:'POST',body:fd,credentials:'same-origin',
        headers:{Accept:'application/json','X-Frappe-CSRF-Token':BOOT.csrf_token||''}});
      const j=await r.json().catch(()=>({}));
      if(!r.ok||!j.message||!j.message.ref){
        let msg='Could not send your application. Please try again.';
        try{ if(j._server_messages) msg=JSON.parse(JSON.parse(j._server_messages)[0]).message.replace(/<[^>]+>/g,''); }catch(e){}
        if(r.status===429) msg='Too many submissions right now — please try again in a minute.';
        throw new Error(msg);
      }
      sessionStorage.setItem('last',JSON.stringify(j.message));
      go('#/done');
    }catch(e){ toast(e.message||'Network error — please try again'); btn.disabled=false; btn.textContent='Submit application'; }
  };
}

function done(){
  const r=JSON.parse(sessionStorage.getItem('last')||'null'); if(!r) return go('#/');
  app.innerHTML=`<div class="wrap done">
    <div class="tick">✓</div>
    <h1 style="margin:0">Thank you, ${esc(r.name.split(' ')[0])}!</h1>
    <p style="color:var(--muted);margin:6px 0 0">Your application is in. Keep your reference number:</p>
    <div class="ref">${esc(r.ref)}</div>
    <div class="sum">
      <div><span>Applied for</span><b style="text-align:right">${esc(r.role)}</b></div>
      ${r.track?`<div><span>Track</span><b>${esc(r.track)}</b></div>`:''}
      ${r.cv?`<div><span>CV</span><b style="text-align:right;overflow:hidden;text-overflow:ellipsis">${esc(r.cv)}</b></div>`:""}
      <div><span>Confirmation to</span><b>${esc(r.email)}</b></div>
      <div><span>Future roles</span><b>${r.future?'Yes, keep me in the pool':'This role only'}</b></div>
    </div>
    <p style="color:var(--muted);font-size:14px;max-width:440px;margin:0 auto 16px">Our Talent Acquisition team will contact shortlisted candidates. Drop by the booth — we’d love to meet you.</p>
    <div class="links">
      <button class="btn" onclick="go('#/')">Explore more roles</button>
      <a class="btn ghost" style="text-decoration:none" href="${esc(LINKS.linkedin)}" target="_blank" rel="noopener">Follow Tank on LinkedIn</a>
    </div>
  </div>`;
}

/* ---------- router ---------- */
function route(){
  const p=location.hash.replace(/^#\/?/,'').split('/').map(decodeURIComponent);
  window.scrollTo(0,0);
  if(!p[0]) return home();
  if(p[0]==='all') return list('all');
  if(ROUTES[p[0]]) return p[1]?detail(p[0],p[1]):list(p[0]);
  if(p[0]==='apply') return applyForm(p[1],p[2],p[3]);
  if(p[0]==='done') return done();
  
  home();
}
addEventListener('hashchange',route); route();
