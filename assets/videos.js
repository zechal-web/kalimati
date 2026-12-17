/* فيديوهات — shadowing on real YouTube clips.
   List page: #vlist. Clip page: transcript + practice (#vpage).
   Curated clips carry real caption timings in data/tr/<id>.json; the official
   embed plays each line by its own start/end, so nothing is estimated. */
const VID = {
  lang: null, data: null, clip: null, idx: 0,
  lines: [], ar: true, fs: 1, done: [], rec: null, recUrl: null, stream: null, chunks: [],
  mine: null, viewed: false
};

function vKey(k){ return 'k_vid_' + k + '_' + VID.lang; }
function vGet(k, d){ try{ const v = LS.get(vKey(k), d); return v == null ? d : v; }catch(e){ return d; } }
function vSet(k, v){ LS.set(vKey(k), v); }
function vNum(n){ return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
function vTime(t){ t = Math.max(0, Math.floor(t || 0)); return Math.floor(t/60) + ':' + String(t%60).padStart(2,'0'); }
function vIdFrom(url){
  const s = String(url || '').trim();
  if(/^[\w-]{11}$/.test(s)) return s;
  try{
    const u = new URL(s.startsWith('http') ? s : 'https://' + s);
    const h = u.hostname.replace(/^www\./, '');
    if(h === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if(/(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$/.test(h)){
      const v = u.searchParams.get('v'); if(v) return v;
      const m = u.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{6,})/); if(m) return m[2];
    }
  }catch(e){}
  return null;
}
async function vMeta(id){
  try{
    const r = await fetch('https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id) + '&format=json');
    if(!r.ok) return null;
    const d = await r.json();
    return {id, title: d.title, ch: d.author_name, level: 'A2', kind: 'من إضافتك'};
  }catch(e){ return null; }
}
function vAll(){
  const base = (VID.data && VID.data[VID.lang]) || [];
  const mine = vGet('my', []) || [];
  return base.concat(mine);
}
function vDoneSet(){ return new Set(vGet('done', []) || []); }
function vXp(){ return vGet('xp', 0) || 0; }
function vAddXp(n){ vSet('xp', vXp() + n); vTouchStreak(); }
function vTouchStreak(){
  const today = new Date().toISOString().slice(0,10);
  const st = vGet('streak', {day:null, n:0}) || {day:null, n:0};
  if(st.day === today) return;
  const y = new Date(Date.now() - 86400000).toISOString().slice(0,10);
  vSet('streak', {day: today, n: st.day === y ? (st.n||0)+1 : 1});
}
function vStreak(){ const st = vGet('streak', {day:null,n:0}) || {day:null,n:0}; const today = new Date().toISOString().slice(0,10); return st.day === today ? (st.n||1) : 0; }

/* ---------- list ---------- */
function vCard(c, doneCount){
  const thumb = `https://i.ytimg.com/vi/${c.id}/mqdefault.jpg`;
  return `<a class="vcard" href="${window.SITE_PREFIX || ''}video.html?id=${c.id}">
    <div class="vthumb"><img src="${thumb}" alt="" loading="lazy"><span class="vlevel">${c.level}</span></div>
    <div class="vmeta"><div class="vtitle">${c.title}</div><div class="vch">${c.ch}</div>
      ${doneCount ? `<div class="vdone">✓ ${vNum(doneCount)} جملة خلصت</div>` : ''}</div></a>`;
}
async function initVideos(){
  const host = $('#vlist'); if(!host) return;
  VID.lang = window.SITE_LANG === 'de' ? 'de' : 'en';
  VID.data = await (await fetch('data/videos.json')).json();
  const done = vDoneSet();
  const counts = {};
  done.forEach(k => { const id = k.split('#')[0]; counts[id] = (counts[id]||0) + 1; });
  let filter = '';
  function paint(){
    const all = vAll();
    const levels = [...new Set(all.map(c => c.level))].sort();
    const rows = all.filter(c => !filter || c.level === filter);
    $('#vstats').innerHTML = `<div><b>${vNum(vXp())}</b><span>XP</span></div><div><b>${vNum(vStreak())}</b><span>يوم متواصل</span></div>
      <div><b>${vNum(all.length)}</b><span>فيديو</span></div><div><b>${vNum(done.size)}</b><span>جملة خلصت</span></div>`;
    $('#vfilters').innerHTML = [['','الكل'], ...levels.map(l => [l,l])].map(([v,l]) =>
      `<button class="chip ${filter===v?'on':''}" data-l="${v}">${l}</button>`).join('');
    $$('#vfilters .chip').forEach(b => b.onclick = () => { filter = b.dataset.l; paint(); });
    host.innerHTML = rows.map(c => vCard(c, counts[c.id] || 0)).join('') ||
      '<p class="muted small">مفيش فيديو بالمستوى ده. جرّب مستوى تاني أو ضيف لينك.</p>';
  }
  paint();
  const add = $('#vadd'); const inp = $('#vurl');
  if(add) add.onclick = async () => {
    const id = vIdFrom(inp.value);
    if(!id){ $('#vmsg').textContent = 'اللينك مش واضح. الصق لينك فيديو يوتيوب كامل.'; return; }
    $('#vmsg').textContent = 'بيجيب بيانات الفيديو…';
    const meta = await vMeta(id);
    if(!meta){ $('#vmsg').textContent = 'مش عارف أجيب بيانات الفيديو ده. اتأكد إنه عام ومتاح.'; return; }
    const mine = vGet('my', []) || [];
    if(!mine.some(x => x.id === id)){ mine.push(meta); vSet('my', mine); }
    inp.value = ''; $('#vmsg').textContent = 'اتضاف: ' + meta.title;
    paint();
  };
}

/* ---------- clip page ---------- */
function vEmbedSrc(start, end){
  const a = Math.max(0, Math.floor(start || 0));
  const b = Math.ceil(end || 0);
  let u = 'https://www.youtube.com/embed/' + VID.clip.id + '?start=' + a +
          '&rel=0&playsinline=1&modestbranding=1&autoplay=1';
  if(b > a) u += '&end=' + b;
  return u;
}
function vMount(src){
  const box = document.querySelector('.vplayer'); if(!box) return;
  box.innerHTML = '<iframe src="' + src + '" title="' + (VID.clip ? String(VID.clip.title).replace(/"/g,'') : '') +
    '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
}
/* pasted text still works for clips that arrived without captions */
function vParseSentences(text){
  const raw = String(text || '').trim();
  if(!raw) return [];
  let out = [];
  if(/-->/.test(raw)){
    const toS = t => { const m = t.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? (+m[1])*3600 + (+m[2])*60 + (+m[3]) + (+m[4])/1000 : null; };
    raw.split(/\n\s*\n/).forEach(b => {
      const lines = b.split('\n').map(x => x.trim()).filter(Boolean);
      const tl = lines.find(l => /-->/.test(l)); if(!tl) return;
      const [a,b2] = tl.split('-->').map(s => s.trim());
      const start = toS(a), end = toS(b2);
      const body = lines.filter(l => l !== tl && !/^\d+$/.test(l)).join(' ');
      if(body && start != null && end != null) out.push({s: start, e: end, t: body, a: ''});
    });
  }else{
    out = raw.split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => ({s: null, e: null, t: s, a: ''}));
  }
  if(!out.length) return [];
  if(out[0].s == null){
    let t = 0;
    out = out.map(s => {
      const words = s.t.split(/\s+/).filter(Boolean).length;
      const len = Math.max(1.2, words / 2.4 + 0.35);
      const seg = {s: Math.round(t*10)/10, e: Math.round((t+len)*10)/10, t: s.t, a: ''};
      t += len; return seg;
    });
  }
  return out;
}
function vChunks(duration, size){
  const out = [];
  for(let t = 0; t < duration - 0.5; t += size) out.push({s: t, e: Math.min(duration, t + size), t: '', a: '', chunk: true});
  return out;
}
async function vLoadTranscript(id){
  try{
    const r = await fetch('data/tr/' + id + '.json', {cache: 'no-cache'});
    if(!r.ok) return null;
    const d = await r.json();
    if(!d || !Array.isArray(d.lines) || !d.lines.length) return null;
    return {dur: d.dur || 0, lines: d.lines};
  }catch(e){ return null; }
}
function vPaintList(){
  const host = $('#trlist'); if(!host) return;
  host.innerHTML = VID.lines.map((l, i) => {
    const t = l.t ? String(l.t).replace(/[<>&]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[c])) : '';
    const a = l.a ? String(l.a).replace(/[<>&]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[c])) : '';
    return `<button class="trline${i === VID.idx ? ' on' : ''}" data-i="${i}">
      <span class="trts en">${vTime(l.s)}</span>
      <span class="trbody"><span class="trsrc en">${t || '—'}</span>${a ? `<span class="trar">${a}</span>` : ''}</span>
    </button>`;
  }).join('');
  $$('#trlist .trline').forEach(b => b.onclick = () => {
    VID.idx = Number(b.dataset.i);
    vPaintList();
    vPlayLine();
  });
  const arCount = VID.lines.filter(l => l.a).length;
  const note = $('#trnote');
  if(note) note.textContent = arCount ? '' : '';
  vApplyAr();
}
function vApplyAr(){
  const list = $('#trlist'); if(!list) return;
  list.classList.toggle('noar', !VID.ar);
  const b = $('#ttoggle');
  if(b) b.textContent = VID.ar ? 'إخفاء الترجمة' : 'إظهار الترجمة';
  list.style.setProperty('--trfs', (15 + VID.fs * 2) + 'px');
}
function vPlayLine(){
  const l = VID.lines[VID.idx]; if(!l) return;
  vMount(vEmbedSrc(l.s, l.e));
}
function vPaintSession(){
  const l = VID.lines[VID.idx]; if(!l) return;
  const total = VID.lines.length;
  $('#vpos').textContent = vNum(VID.idx + 1) + ' / ' + vNum(total);
  $('#vprog').style.width = ((VID.idx + 1) / total * 100) + '%';
  $('#vseg').textContent = vTime(l.s) + ' → ' + vTime(l.e);
  $('#vtext').textContent = l.t || ('المقطع ' + vNum(VID.idx + 1));
  const ar = $('#vtar');
  ar.textContent = l.a || '';
  ar.hidden = !l.a;
  const k = VID.clip.id + '#' + VID.idx;
  const ok = $('#vdone');
  if(ok) ok.textContent = vDoneSet().has(k) ? '✓ خلصت — الجملة اللي بعدها' : 'تمام، الجملة اللي بعدها';
  $('#vcompare').hidden = !VID.recUrl;
}
function vEnsureMine(){
  if(!VID.mine){ VID.mine = new Audio(); VID.mine.preload = 'auto'; }
  return VID.mine;
}
async function vMic(){
  if(VID.stream) return true;
  try{
    VID.stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}});
    vEnsureMine(); return true;
  }catch(e){ return false; }
}
function vRecStart(){
  if(!VID.stream || typeof MediaRecorder === 'undefined') return;
  try{
    VID.chunks = [];
    VID.rec = new MediaRecorder(VID.stream);
    VID.rec.ondataavailable = e => { if(e.data && e.data.size) VID.chunks.push(e.data); };
    VID.rec.start();
  }catch(e){ VID.rec = null; }
}
function vRecStop(){
  return new Promise(res => {
    const r = VID.rec; VID.rec = null;
    if(!r || r.state === 'inactive') return res();
    r.onstop = () => {
      try{
        const blob = new Blob(VID.chunks || [], {type: r.mimeType || 'audio/webm'});
        if(VID.recUrl) URL.revokeObjectURL(VID.recUrl);
        VID.recUrl = blob.size ? URL.createObjectURL(blob) : null;
        if(VID.recUrl) vEnsureMine().src = VID.recUrl;
      }catch(e){}
      res();
    };
    try{ r.stop(); }catch(e){ res(); }
  });
}
function vShowPractice(on){
  VID.viewed = on;
  $('#vtrans').hidden = on;
  $('#vsession').hidden = !on;
  if(on){ vPaintSession(); vPlayLine(); window.scrollTo({top: 0, behavior: 'smooth'}); }
  else { vPaintList(); }
}
async function initVideo(){
  const host = $('#vpage'); if(!host) return;
  VID.lang = window.SITE_LANG === 'de' ? 'de' : 'en';
  VID.data = await (await fetch('data/videos.json')).json();
  const qs = new URLSearchParams(location.search);
  const id = qs.get('id') || '';
  VID.clip = vAll().find(c => c.id === id) || null;
  if(!VID.clip){
    host.innerHTML = '<div class="card"><p class="muted">الفيديو مش موجود. <a href="' + (window.SITE_PREFIX||'') + 'videos.html">ارجع للفيديوهات</a></p></div>';
    return;
  }
  document.title = VID.clip.title + ' — أكسنت';
  $('#vtitle').textContent = VID.clip.title;
  $('#vch').textContent = VID.clip.ch + ' · ' + VID.clip.level;
  $('#vback').href = (window.SITE_PREFIX || '') + 'videos.html';

  const tr = await vLoadTranscript(id);
  const pasted = vGet('tr_' + id, '') || '';
  if(tr){
    VID.lines = tr.lines;
    $('#trnote').textContent = 'التوقيتات من ترجمة الفيديو نفسه — كل سطر بيتشغل من بدايته وبيقف عند آخره.';
  }else if(pasted){
    VID.lines = vParseSentences(pasted);
    $('#trnote').textContent = 'ده فيديو من إضافتك، والتوقيتات محسوبة من طول السطور.';
  }else{
    VID.lines = vChunks(600, 8);
    $('#trnote').textContent = 'الفيديو ده مش من المكتبة، فمفيش نص بتوقيتات ليه. بنقسمه مقاطع ٨ ثواني. لو عندك النص، الصقه وهنقسمه جمل.';
    $('#pastewrap').hidden = false;
  }
  VID.idx = Math.min(Number(qs.get('i') || 0) || 0, VID.lines.length - 1);
  vPaintList();
  vMount('https://www.youtube.com/embed/' + id + '?rel=0&playsinline=1&modestbranding=1');

  $('#ttoggle').onclick = () => { VID.ar = !VID.ar; vApplyAr(); };
  $('#fplus').onclick = () => { VID.fs = Math.min(2, VID.fs + 1); vApplyAr(); };
  $('#fminus').onclick = () => { VID.fs = Math.max(-1, VID.fs - 1); vApplyAr(); };
  $('#vstart').onclick = () => { VID.idx = 0; vShowPractice(true); };
  $('#vbacktr').onclick = () => vShowPractice(false);
  $('#vplay').onclick = () => vPlayLine();
  $('#vprev').onclick = () => { if(VID.idx > 0){ VID.idx--; vPaintSession(); vPlayLine(); } };
  $('#vnext').onclick = () => { if(VID.idx < VID.lines.length - 1){ VID.idx++; vPaintSession(); vPlayLine(); } };
  $('#vdone').onclick = () => {
    const k = VID.clip.id + '#' + VID.idx;
    const d = vGet('done', []) || [];
    if(!d.includes(k)){ d.push(k); vSet('done', d); vAddXp(10); }
    if(VID.idx < VID.lines.length - 1){ VID.idx++; vPaintSession(); vPlayLine(); }
    else { vPaintSession(); }
  };
  $('#vorig').onclick = () => vPlayLine();
  $('#vmine').onclick = () => { if(VID.recUrl){ vEnsureMine().currentTime = 0; vEnsureMine().play(); } };
  const mic = $('#vmic');
  mic.onclick = async () => {
    if(VID.rec){ await vRecStop(); mic.classList.remove('rec'); $('#vmiclabel').textContent = 'سجّل'; vPaintSession(); return; }
    const ok = await vMic();
    if(!ok){ $('#vhint').textContent = 'الميكروفون مش متاح. اسمح للموقع يستخدمه من إعدادات المتصفح.'; return; }
    vRecStart(); mic.classList.add('rec'); $('#vmiclabel').textContent = 'وقف التسجيل';
  };
  $('#vwhole').onclick = () => vMount('https://www.youtube.com/embed/' + id + '?rel=0&playsinline=1&modestbranding=1');
  const sv = $('#vsavetr');
  if(sv) sv.onclick = () => {
    const txt = $('#vtr').value || '';
    const parsed = vParseSentences(txt);
    if(!parsed.length){ $('#trnote').textContent = 'النص فاضي.'; return; }
    vSet('tr_' + VID.clip.id, txt);
    VID.lines = parsed; VID.idx = 0;
    $('#pastewrap').hidden = true;
    vPaintList();
  };
}
document.addEventListener('DOMContentLoaded', () => { initVideos(); initVideo(); });
