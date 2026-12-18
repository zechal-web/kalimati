/* كلماتي — منطق الموقع */
const SP = window.SITE_PREFIX || '';   /* 'en/' or 'de/' inside a language section */
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};

/* ---------- theme ---------- */
(function theme(){
  const saved = LS.get('k_theme', null);
  const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
function toggleTheme(){
  const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  LS.set('k_theme', next);
  $$('.js-theme').forEach(b => b.textContent = next === 'dark' ? '☀' : '☾');
}

/* ---------- speech ---------- */
function pickVoice(lang){
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  return vs.find(v => v.lang === lang) || vs.find(v => v.lang && v.lang.startsWith(lang.slice(0,2))) || null;
}
/* ONE audio element for every clip on the page. A new clip reuses it, so two
   recordings can never play on top of each other, however fast the taps come. */
let CLIP_AUDIO = null, CLIP_TOKEN = 0;
function clipEl(){
  if(!CLIP_AUDIO){ CLIP_AUDIO = new Audio(); CLIP_AUDIO.preload = 'auto'; }
  return CLIP_AUDIO;
}
function stopClip(){
  CLIP_TOKEN++;
  if(CLIP_AUDIO){ try{ CLIP_AUDIO.pause(); }catch(e){} }
  if(typeof POD_AUDIO !== 'undefined' && POD_AUDIO && !POD_AUDIO.paused){ try{ POD_AUDIO.pause(); }catch(e){} }
}
function speak(text, opts={}){
  if(!('speechSynthesis' in window)) return false;
  try{
    stopClip();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = opts.lang || 'en-US';
    u.rate = opts.rate || 0.95;
    u.pitch = opts.pitch || 1;
    const v = pickVoice(u.lang);
    if(v) u.voice = v;
    speechSynthesis.speak(u);
    return true;
  }catch(e){ return false; }
}
/* plays /audio/<level>/<slug>-<mode>.mp3 if it exists, otherwise speaks */
function playClip(level, slug, mode, text, btn){
  /* street phrases only ship a US clip, so ask for that one straight away instead of
     requesting a -street file that does not exist and 404ing on every phrase */
  const modes = (level === 'street') ? ['us'] : [mode];
  stopClip();
  try{ speechSynthesis.cancel(); }catch(e){}
  const token = ++CLIP_TOKEN;
  const a = clipEl();
  let fell = false, i = 0;
  const reset = () => { if(btn) btn.classList.remove('playing'); };
  const fallback = () => {
    if(fell || token !== CLIP_TOKEN) return;
    fell = true; reset();
    speak(text, {rate: mode === 'street' ? 0.82 : 0.95});
  };
  const attempt = () => {
    if(token !== CLIP_TOKEN) return;
    if(i >= modes.length){ fallback(); return; }
    const url = `audio/${level}/${slug}-${modes[i++]}.mp3`;
    a.onended = () => { if(token === CLIP_TOKEN) reset(); };
    a.onerror = () => { if(token === CLIP_TOKEN) attempt(); };
    try{
      a.src = url;
      const p = a.play();
      if(p && p.catch) p.catch(() => { if(token === CLIP_TOKEN) attempt(); });
    }catch(e){ attempt(); }
  };
  if(btn) btn.classList.add('playing');
  attempt();
}

/* ---------- onboarding ---------- */
const QUIZ = [
  {key:'why', q:'بتذاكر إنجليزي ليه؟', opts:[['travel','عشان أسافر'],['work','عشان الشغل'],['study','عشان الدراسة'],['media','أفلام ومسلسلات'],['all','كل ده']]},
  {key:'level', q:'مستواك دلوقتي إيه؟', opts:[['zero','مبتدئ خالص'],['a1','أعرف أساسيات'],['a2','بعرف أتكلم شوية'],['b1','متوسط']]},
  {key:'minutes', q:'كام دقيقة تقدر تديها كل يوم؟', opts:[['10','10 دقايق'],['20','20 دقيقة'],['40','40 دقيقة'],['60','ساعة']]}
];
function planText(p){
  const why = {travel:'السفر', work:'الشغل', study:'الدراسة', media:'الأفلام', all:'كل حاجة'}[p.why] || 'هدفك';
  const mins = Number(p.minutes || 20);
  const words = Math.max(5, Math.round(mins / 1.5));
  const level = {zero:'A1 من الأول', a1:'A1 مع مراجعة الأساسيات', a2:'A1 سريع وبعدها A2', b1:'A1 للمراجعة السريعة'}[p.level] || 'A1';
  return {title:`خطتك: ${level}`, body:`${mins} دقيقة في اليوم ناحية ${why}. ابدأ بـ ${words} كلمة جديدة + ${Math.max(2, Math.round(mins/10))} عبارات من قسم الشارع + حلقة بودكاست واحدة. القاعدة الوحيدة: كل يوم، ولو 10 دقايق.`};
}
function renderPlan(){
  const p = LS.get('k_plan', null);
  const box = $('#planbox');
  if(!box) return;
  if(!p){ box.innerHTML = `<h3>لسه معملتش خطتك</h3><p class="muted small">3 أسئلة صغيرة ونعملك خطة على مقاسك.</p><button class="btn primary small" onclick="openQuiz()">اعمل خطتي</button>`; return; }
  const t = planText(p);
  box.innerHTML = `<h3>${t.title}</h3><p class="muted small" style="margin:6px 0 12px">${t.body}</p><div class="chips" style="margin:0"><span class="chip on">${p.minutes} دقيقة/يوم</span><a class="chip" href="${SP}words.html">ابدأ الكلمات</a><button class="chip" onclick="openQuiz()">تعديل</button></div>`;
}
let quizState = {};
function openQuiz(){
  quizState = LS.get('k_plan', {}) || {};
  const m = $('#quiz');
  m.classList.add('open');
  const box = $('#quizbody');
  box.innerHTML = QUIZ.map(q => `<p class="q">${q.q}</p><div class="opts" data-key="${q.key}">${q.opts.map(([v,l]) => `<button data-v="${v}" class="${quizState[q.key]===v?'sel':''}">${l}</button>`).join('')}</div>`).join('') + `<div style="margin-top:18px;display:flex;gap:8px"><button class="btn primary" onclick="saveQuiz()">احفظ خطتي</button><button class="btn ghost" onclick="closeQuiz()">بعدين</button></div>`;
  $$('#quizbody .opts button').forEach(b => b.onclick = () => {
    const k = b.parentElement.dataset.key;
    quizState[k] = b.dataset.v;
    $$('button', b.parentElement).forEach(x => x.classList.remove('sel'));
    b.classList.add('sel');
  });
}
function closeQuiz(){ $('#quiz').classList.remove('open'); }
function saveQuiz(){
  LS.set('k_plan', quizState);
  closeQuiz();
  renderPlan();
  if(window.__afterPlan) window.__afterPlan();
}

/* ---------- data ---------- */
const LEVELS = {a1:{label:'A1', live:true}, a2:{label:'A2', live:true}, b1:{label:'B1', live:true}, b2:{label:'B2', live:true}, c1:{label:'C1', live:true}};
const WORD_CACHE = {};
let STREET = null, POD = null;
function levelOf(x){ return (LEVELS[x] && LEVELS[x].live) ? x : 'a1'; }
async function loadWords(level){
  level = levelOf(level);
  if(WORD_CACHE[level]) return WORD_CACHE[level];
  if(window.K_DATA && window.K_DATA[level]){ WORD_CACHE[level] = window.K_DATA[level]; return WORD_CACHE[level]; }
  const r = await fetch('data/'+level+'.json'); WORD_CACHE[level] = await r.json(); return WORD_CACHE[level];
}
async function loadStreet(){
  if(window.K_DATA && window.K_DATA.street) return window.K_DATA.street;
  return (await fetch('data/street.json')).json();
}
async function loadPod(){
  if(window.K_DATA && window.K_DATA.podcast) return window.K_DATA.podcast;
  return (await fetch('data/podcast.json')).json();
}
function slugOf(w){ return w.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); }
const TOPICS = {
  daily:'الحياة اليومية', grammar:'كلمات أساسية', school:'الدراسة', time:'الوقت', food:'الأكل',
  media:'الميديا', feelings:'المشاعر', travel:'السفر', numbers:'الأرقام', people:'الناس',
  home:'البيت', nature:'الطبيعة', family:'العيلة', work:'الشغل', tech:'التكنولوجيا',
  sport:'الرياضة', body:'الجسم', money:'الفلوس', clothes:'اللبس', health:'الصحة',
  shopping:'الشوبينج', colors:'الألوان', transport:'المواصلات', weather:'الجو', politics:'السياسة', history:'التاريخ'
};
const POS = {noun:'اسم', verb:'فعل', adj:'صفة', adv:'ظرف', prep:'حرف جر', pron:'ضمير', conj:'أداة ربط', det:'أداة تحديد', num:'عدد', modal:'فعل مساعد', interj:'تعجب', phr:'عبارة'};

/* ---------- words page ---------- */
async function initWords(){
  const list = $('#wlist'); if(!list) return;
  const params = new URLSearchParams(location.search);
  const level = levelOf(params.get('level'));
  const words = await loadWords(level);
  const favs = LS.get('k_favs', []);
  let state = {q:'', topic:params.get('topic') || '', pos:'', fav:params.get('fav')==='1', level:level};
  const countEl = $('#wcount');
  const ey = $('#weyebrow');
  if(ey) ey.textContent = 'Level ' + LEVELS[level].label;
  const lvEl = $('#levelchips');
  if(lvEl){
    lvEl.innerHTML = Object.keys(LEVELS).map(k => `<a class="chip ${state.level===k?'on':''}" href="${SP}words.html?level=${k}" ${LEVELS[k].live?'':'style="opacity:.45;pointer-events:none"'}>${LEVELS[k].label}${LEVELS[k].live?'':' قريباً'}</a>`).join('');
  }
  const topicChips = $('#topicchips');
  const tally = {};
  words.forEach(w => (w.tags||[]).forEach(t => tally[t] = (tally[t]||0)+1));
  topicChips.innerHTML = `<button class="chip ${!state.topic?'on':''}" data-t="">الكل<span class="n">${words.length}</span></button>` +
    Object.keys(tally).sort((a,b)=>tally[b]-tally[a]).map(t => `<button class="chip ${state.topic===t?'on':''}" data-t="${t}">${TOPICS[t]||t}<span class="n">${tally[t]}</span></button>`).join('');
  $$('#topicchips .chip').forEach(c => c.onclick = () => {
    state.topic = c.dataset.t;
    $$('#topicchips .chip').forEach(x => x.classList.toggle('on', x === c));
    render();
  });
  const q = $('#wsearch');
  if(q) q.oninput = () => { state.q = q.value.trim().toLowerCase(); render(); };
  $$('#poschips .chip').forEach(c => c.onclick = () => {
    state.pos = state.pos === c.dataset.p ? '' : c.dataset.p;
    $$('#poschips .chip').forEach(x => x.classList.toggle('on', x.dataset.p === state.pos));
    render();
  });
  const favBtn = $('#favfilter');
  if(favBtn) favBtn.onclick = () => { state.fav = !state.fav; favBtn.classList.toggle('on', state.fav); render(); };

  function render(){
    let rows = words;
    if(state.topic) rows = rows.filter(w => (w.tags||[]).includes(state.topic));
    if(state.pos) rows = rows.filter(w => w.pos === state.pos);
    if(state.fav) rows = rows.filter(w => favs.includes(w.slug));
    if(state.q){
      const latin = state.q.replace(/[^a-z]/g,'');
      rows = rows.filter(w => w.w.toLowerCase().includes(state.q) || (w.ar||'').includes(state.q) || (latin.length > 0 && w.w.toLowerCase().replace(/[^a-z]/g,'').startsWith(latin)));
    }
    if(countEl) countEl.textContent = rows.length;
    list.innerHTML = rows.map(w => `<a class="wordcard" href="${SP}word.html?level=${state.level}&w=${w.slug}">
      <div class="w en">${w.w}${favs.includes(w.slug)?' <span style="color:var(--warm)">★</span>':''}</div>
      <div class="ar">${w.ar}</div><div class="ipa">${w.ipa}</div></a>`).join('') || '<p class="muted">مفيش نتايج هنا. جرب كلمة تانية، أو بص في <a href="${SP}street.html" style="color:var(--accent);font-weight:700">عبارات الشارع</a>.</p>';
  }
  render();
}

/* ---------- word page ---------- */
async function initWord(){
  const host = $('#word'); if(!host) return;
  const qs = new URLSearchParams(location.search);
  const level = levelOf(qs.get('level'));
  const words = await loadWords(level);
  const slug = qs.get('w') || words[0].slug;
  const i = words.findIndex(w => w.slug === slug);
  if(i < 0){ host.innerHTML = `<p class="muted">الكلمة مش موجودة. <a href="${SP}words.html">ارجع للكلمات</a></p>`; return; }
  const w = words[i];
  const favs = LS.get('k_favs', []);
  { const seen = LS.get('k_seen', []) || []; const key = level+'/'+w.slug; if(!seen.includes(key)){ seen.push(key); LS.set('k_seen', seen); } }
  document.title = `${w.w} — ${w.ar} | كلماتي`;
  host.innerHTML = `
  <div class="wordhead">
    <div class="wtop">
      <div>
        <div class="big en">${w.w}</div>
        <div class="ipa">${w.ipa}</div>
        <div class="streetbox"><span class="muted small">نطق الشارع: </span><span class="street-en">${w.street}</span></div>
      </div>
      <div class="pron">
        <button data-clip="us"><span>🔊</span> نطق عادي <span class="tag">US</span></button>
        <button data-clip="street"><span>🗣️</span> نطق الشارع <span class="tag">casual</span></button>
        <button class="fav ${favs.includes(w.slug)?'on':''}" id="favbtn">${favs.includes(w.slug)?'★ محفوظة':'☆ احفظ'}</button>
      </div>
    </div>
    <div class="meaning">${w.ar}</div>
    <div class="chips">${(w.tags||[]).map(t => `<a class="chip" href="${SP}words.html?level=${level}&topic=${t}">${TOPICS[t]||t}</a>`).join('')}<span class="chip">${POS[w.pos]||w.pos}</span></div>
  </div>
  <h2 style="font-size:20px;margin:18px 0 0">أمثلة</h2>
  <ul class="exlist">${(w.ex||[]).map((e,k) => `<li><div class="exen en">${e.en}</div><div class="exar">${e.ar}</div>
    <button class="btn ghost small play" data-clip="ex${k+1}">🔊 اسمع الجملة</button></li>`).join('')}</ul>
  <div class="nav2">
    ${i>0?`<a href="${SP}word.html?level=${level}&w=${words[i-1].slug}"><div class="lbl">السابقة</div><div class="en" style="font-weight:700">${words[i-1].w}</div></a>`:'<span></span>'}
    ${i<words.length-1?`<a href="${SP}word.html?level=${level}&w=${words[i+1].slug}" style="text-align:end"><div class="lbl">التالية</div><div class="en" style="font-weight:700">${words[i+1].w}</div></a>`:'<span></span>'}
  </div>`;
  const tracks={us:w.w,street:w.w,...Object.fromEntries((w.ex||[]).map((x,i)=>['ex'+(i+1),x.en]))};
  host.querySelectorAll('[data-clip]').forEach(b=>b.addEventListener('click',()=>playClip(level,w.slug,b.dataset.clip,tracks[b.dataset.clip],b)));
  const fb = $('#favbtn');
  if(fb) fb.onclick = () => {
    const cur = LS.get('k_favs', []);
    const has = cur.includes(w.slug);
    const next = has ? cur.filter(x => x !== w.slug) : cur.concat(w.slug);
    LS.set('k_favs', next);
    fb.classList.toggle('on', !has);
    fb.textContent = !has ? '★ محفوظة' : '☆ احفظ';
  };
}

/* ---------- street ---------- */
async function initStreet(){
  const host = $('#street'); if(!host) return;
  STREET = await loadStreet();
  host.innerHTML = STREET.map(p => `<div class="card">
    <div style="display:flex;justify-content:space-between;gap:10px;align-items:start;flex-wrap:wrap">
      <div><div class="en" style="font-size:22px;font-weight:800">${p.p}</div>
      <div class="muted small">${p.note||''}</div></div>
      <div class="pron" style="margin:0">
        <button onclick="playClip('street','${p.slug}','us','${p.p.replace(/'/g,"\\'")}',this)">🔊</button>
        <button onclick="playClip('street','${p.slug}','street','${p.p.replace(/'/g,"\\'")}',this)">🗣️</button>
      </div>
    </div>
    <div style="margin-top:10px;font-size:18px;font-weight:700">${p.ar}</div>
    <ul class="exlist">${p.ex.map((e,k) => `<li><div class="exen en">${e.en}</div><div class="exar">${e.ar}</div>
      <button class="btn ghost small play" onclick="playClip('street','${p.slug}','ex${k+1}','${e.en.replace(/'/g,"\\'")}',this)">🔊 اسمع الجملة</button></li>`).join('')}</ul>
  </div>`).join('');
}

/* ---------- podcast ---------- */
/* one player for the whole page: tapping an episode stops whatever was playing,
   tapping again pauses, and the button always shows the real state */
let POD_AUDIO = null, podCur = null, podTTS = false;
function podEl(){
  if(POD_AUDIO) return POD_AUDIO;
  POD_AUDIO = new Audio();
  POD_AUDIO.preload = 'auto';
  ['timeupdate','play','pause','ended','loadedmetadata','durationchange'].forEach(ev => POD_AUDIO.addEventListener(ev, podPaint));
  POD_AUDIO.addEventListener('error', () => { const ep = POD && POD.find(e => e.id === podCur); if(ep && !podTTS) speakEpisode(ep); });
  return POD_AUDIO;
}
function fmtTime(t){ t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
async function initPod(){
  const host = $('#pod'); if(!host) return;
  POD = await loadPod();
  host.innerHTML = POD.map(e => `<div class="card ep" data-card="${e.id}">
    <div class="head">
      <div class="num en">${e.id.replace('ep','')}</div>
      <div class="epmeta"><div class="eptitle">${e.title}</div><div class="muted small">${e.titleAr} · ${e.level}</div></div>
    </div>
    <div class="epacts">
      <button class="btn primary small" data-ep="${e.id}">▶ اسمع</button>
      <button class="btn ghost small" onclick="toggleTranscript('${e.id}')">النص</button>
    </div>
    <p class="muted small" style="margin:6px 0 0">${e.summary}</p>
    <div class="transcript" id="tr-${e.id}">${e.lines.map(l => `<p><span class="en" style="font-weight:600">${l.en}</span><span class="ar">${l.ar}</span></p>`).join('')}</div>
  </div>`).join('');
  $$('#pod [data-ep]').forEach(b => b.onclick = () => toggleEpisode(b.dataset.ep));
  podEl(); podPaint();
}
function toggleTranscript(id){ $('#tr-'+id).classList.toggle('open'); }
function podPlaying(){ return !!(POD_AUDIO && !POD_AUDIO.paused && !podTTS); }
function toggleEpisode(id){
  const ep = POD.find(e => e.id === id); if(!ep) return;
  if(podCur === id){
    if(podTTS){ stopEpisode(); return; }
    const a = podEl();
    if(a.paused){ const p = a.play(); if(p && p.catch) p.catch(() => speakEpisode(ep)); }
    else a.pause();
    podPaint(); return;
  }
  playEpisode(id);
}
function playEpisode(id){
  const ep = POD.find(e => e.id === id); if(!ep) return;
  stopClip();
  try{ speechSynthesis.cancel(); }catch(e){}
  if(POD_AUDIO){ try{ POD_AUDIO.pause(); }catch(e){} }
  podTTS = false; podCur = id;
  const a = podEl();
  a.src = `audio/podcast/${id}.mp3`;
  try{ a.currentTime = 0; }catch(e){}
  const p = a.play();
  if(p && p.catch) p.catch(() => speakEpisode(ep));
  const tr = $('#tr-'+id); if(tr) tr.classList.add('open');
  podPaint();
}
function stopEpisode(){
  if(POD_AUDIO){ try{ POD_AUDIO.pause(); }catch(e){} }
  try{ speechSynthesis.cancel(); }catch(e){}
  podTTS = false; podCur = null;
  podPaint();
}
/* the recording is missing or refused: read the lines with the browser voice, one at a time */
function speakEpisode(ep){
  if(POD_AUDIO){ try{ POD_AUDIO.pause(); }catch(e){} }
  podCur = ep.id; podTTS = true;
  let i = 0;
  const step = () => {
    if(!podTTS || podCur !== ep.id) return;
    if(i >= ep.lines.length){ podTTS = false; podPaint(); return; }
    const u = new SpeechSynthesisUtterance(ep.lines[i].en);
    u.lang = 'en-US'; u.rate = 0.9;
    const v = pickVoice('en-US'); if(v) u.voice = v;
    u.onend = () => { i++; if(podTTS) setTimeout(step, 350); };
    speechSynthesis.speak(u);
  };
  step(); podPaint();
}
function podPaint(){
  const a = POD_AUDIO, cur = podCur, playing = podPlaying();
  $$('#pod [data-ep]').forEach(b => {
    const id = b.dataset.ep, live = id === cur;
    const on = live && (playing || podTTS || (a && !a.paused));
    b.textContent = live ? (on ? '⏸ وقف' : '▶ كمّل') : '▶ اسمع';
    b.classList.toggle('on', on);
    const card = b.closest('.ep'); if(card) card.classList.toggle('live', live);
  });
  const bar = $('#podbar');
  const ep = POD && POD.find(e => e.id === cur);
  document.body.classList.toggle('podbar-on', !!ep);
  if(!bar) return;
  bar.hidden = !ep;
  if(!ep) return;
  const title = $('#podbar-title'); if(title) title.textContent = ep.title;
  const dur = (a && isFinite(a.duration)) ? a.duration : 0;
  const pos = (a && !podTTS) ? a.currentTime : 0;
  const time = $('#podbar-time'); if(time) time.textContent = fmtTime(pos) + ' / ' + (dur ? fmtTime(dur) : '0:00');
  const fill = $('#podbar-fill'); if(fill) fill.style.width = (dur ? Math.min(100, pos / dur * 100) : 0) + '%';
  const btn = $('#podbar-play'); if(btn) btn.textContent = (podTTS || (a && !a.paused)) ? '⏸' : '▶';
}
function podBarToggle(){
  if(!podCur) return;
  const ep = POD.find(e => e.id === podCur);
  toggleEpisode(ep.id);
}
window.addEventListener('pagehide', () => { stopClip(); if(POD_AUDIO){ try{ POD_AUDIO.pause(); }catch(e){} } try{ speechSynthesis.cancel(); }catch(e){} });

/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded', () => {
  $$('.js-theme').forEach(b => { b.onclick = toggleTheme; b.textContent = document.documentElement.dataset.theme === 'dark' ? '☀' : '☾'; });
  const path = location.pathname.split('/').pop() || 'index.html';
  $$('nav.main a').forEach(a => { if(a.getAttribute('href') === path) a.classList.add('active'); });
  renderPlan();
  if(!LS.get('k_plan', null) && $('#quiz') && path === 'index.html' && !location.search.includes('noquiz')){ setTimeout(openQuiz, 700); }
  initWords(); initWord(); initStreet(); initPod();
  if('IntersectionObserver' in window){
    const io = new IntersectionObserver((es) => es.forEach(e => { if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }), {rootMargin:'0px 0px -8% 0px'});
    $$('.reveal').forEach(el => io.observe(el));
  } else { $$('.reveal').forEach(el => el.classList.add('in')); }
  if('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};
});
