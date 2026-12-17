/* الترديد — shadowing over the site's own example sentences */
const SH_LEVELS = [['a1','A1'],['a2','A2'],['b1','B1'],['b2','B2'],['c1','C1'],['de-a1','ألماني A1'],['de-a2','ألماني A2']];
const SH_SPEEDS = [0.5,0.6,0.75,0.9,1];
const SH_GAPS = [1,2,3,5,8];
const SH_REPS = [1,2,3];
const SH_KEY = 'k_shadow';
const SH = {set:{lang:'en',level:'a1',topic:'',rate:0.75,gap:3,reps:1,mic:false},
            queue:[], idx:0, running:false, sess:0, stream:null, rec:null, recUrl:null, mine:null};

function shNum(n){ return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
function shTime(t){ t = Math.max(0, Math.floor(t||0)); return Math.floor(t/60) + ':' + String(t%60).padStart(2,'0'); }
function shPersist(){ LS.set(SH_KEY, SH.set); }
function shData(level){ return level.startsWith('de-') ? loadDe(level.slice(3)) : loadWords(level); }

async function shQueueFor(level, topic){
  const words = await shData(level);
  const out = [];
  words.forEach(w => {
    if(topic && !(w.tags||[]).includes(topic)) return;
    (w.ex||[]).forEach((e,k) => {
      const text = e.en || e.de || '';
      if(!text) return;
      out.push({text, ar:e.ar || '',
        word: level.startsWith('de-') ? ((w.art ? w.art + ' ' : '') + w.w) : w.w,
        clip: `audio/${level}/${w.slug}-ex${k+1}.mp3`});
    });
  });
  return out;
}

/* --- setup screen --- */
function shChips(host, items, cur, onPick, fmt){
  if(!host) return;
  host.innerHTML = items.map(([v,label]) => `<button class="chip ${String(v)===String(cur)?'on':''}" data-v="${v}">${fmt?fmt(label):label}</button>`).join('');
  $$('button', host).forEach(b => b.onclick = () => { onPick(b.dataset.v); });
}
async function shPaintSetup(){
  const s = SH.set;
  const langRow = $('#shlang');
  if(window.SITE_LANG){ s.lang = window.SITE_LANG; if(s.level && s.level.startsWith('de-') !== (s.lang === 'de')) s.level = s.lang === 'de' ? 'de-a1' : 'a1'; if(langRow) langRow.hidden = true; }
  else shChips(langRow, [['en','إنجليزي'],['de','ألماني']], s.lang, v => { s.lang = v; s.level = v === 'de' ? 'de-a1' : 'a1'; s.topic = ''; shPersist(); shPaintSetup(); });
  const levels = SH_LEVELS.filter(([k]) => k.startsWith('de-') === (s.lang === 'de'))
    .map(([k, label]) => [k, window.SITE_LANG ? label.replace('ألماني ', '') : label]);
  shChips($('#shlevels'), levels, s.level, v => { s.level = v; s.topic = ''; shPersist(); shPaintSetup(); });
  shChips($('#shspeed'), SH_SPEEDS.map(r => [r, r + '×']), s.rate, v => { s.rate = Number(v); shPersist(); shPaintSetup(); });
  shChips($('#shgap'), SH_GAPS.map(g => [g, shNum(g) + ' ثانية']), s.gap, v => { s.gap = Number(v); shPersist(); shPaintSetup(); });
  shChips($('#shreps'), SH_REPS.map(r => [r, r === 1 ? 'مرة' : shNum(r) + ' مرات']), s.reps, v => { s.reps = Number(v); shPersist(); shPaintSetup(); });
  const mic = $('#shmic'); if(mic){ mic.checked = !!s.mic; mic.onchange = () => { s.mic = mic.checked; shPersist(); if(s.mic) shMicWarm(); }; }
  await shPaintTopics();
  const q = await shQueueFor(s.level, s.topic);
  const c = $('#shcount'); if(c) c.textContent = `${shNum(q.length)} جملة جاهزة للترديد في المستوى ده${s.topic ? ' بالموضوع ده' : ''}.`;
}
async function shPaintTopics(){
  const s = SH.set;
  const words = await shData(s.level);
  const tally = {}; words.forEach(w => (w.tags||[]).forEach(t => tally[t] = (tally[t]||0)+1));
  const items = [['', 'كل المواضيع']].concat(Object.keys(tally).sort((a,b) => tally[b]-tally[a]).slice(0,14).map(t => [t, TOPICS[t] || t]));
  shChips($('#shtopics'), items, s.topic, v => { s.topic = v; shPersist(); shPaintSetup(); });
}

/* --- audio helpers (one shared element, so nothing ever overlaps) --- */
function shPlayClip(url, rate){
  return new Promise(resolve => {
    stopClip();
    const token = ++CLIP_TOKEN;
    const a = clipEl();
    let done = false;
    const fin = ok => { if(done) return; done = true; a.onended = null; a.onerror = null; resolve(ok); };
    a.onended = () => { if(token === CLIP_TOKEN) fin(true); };
    a.onerror = () => { if(token === CLIP_TOKEN) fin(false); };
    try{
      a.playbackRate = rate;
      a.src = url;
      const p = a.play();
      if(p && p.catch) p.catch(() => { if(token === CLIP_TOKEN) fin(false); });
    }catch(e){ fin(false); }
  });
}
function shSpeak(text, rate){
  return new Promise(resolve => {
    if(!('speechSynthesis' in window)) return resolve();
    try{
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = SH.set.lang === 'de' ? 'de-DE' : 'en-US';
      u.rate = Math.max(0.4, rate * 0.95);
      const v = pickVoice(u.lang); if(v) u.voice = v;
      let done = false;
      const fin = () => { if(done) return; done = true; resolve(); };
      u.onend = fin; u.onerror = fin;
      setTimeout(fin, Math.max(2500, text.split(' ').length * 900 / Math.max(0.5, rate)));
      speechSynthesis.speak(u);
    }catch(e){ resolve(); }
  });
}

/* --- microphone --- */
async function shMicWarm(){
  if(SH.stream) return true;
  try{
    SH.stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}});
    if(!SH.mine){ SH.mine = new Audio(); SH.mine.preload = 'auto'; }
    return true;
  }catch(e){ SH.set.mic = false; const m = $('#shmic'); if(m) m.checked = false; shPersist(); return false; }
}
function shRecStart(){
  if(!SH.set.mic || !SH.stream || typeof MediaRecorder === 'undefined') return;
  try{
    SH.chunks = [];
    SH.rec = new MediaRecorder(SH.stream);
    SH.rec.ondataavailable = e => { if(e.data && e.data.size) SH.chunks.push(e.data); };
    SH.rec.start();
  }catch(e){ SH.rec = null; }
}
function shRecStop(){
  return new Promise(resolve => {
    const r = SH.rec; SH.rec = null;
    if(!r || r.state === 'inactive') return resolve();
    r.onstop = () => {
      try{
        const blob = new Blob(SH.chunks || [], {type: r.mimeType || 'audio/webm'});
        if(SH.recUrl) URL.revokeObjectURL(SH.recUrl);
        SH.recUrl = blob.size ? URL.createObjectURL(blob) : null;
        if(SH.mine && SH.recUrl) SH.mine.src = SH.recUrl;
      }catch(e){}
      resolve();
    };
    try{ r.stop(); }catch(e){ resolve(); }
  });
}

/* --- player --- */
function shShow(it){
  const n = SH.idx + 1, total = SH.queue.length;
  $('#shpos').textContent = shNum(n) + ' / ' + shNum(total);
  $('#shword').textContent = it.word;
  $('#shen').textContent = it.text;
  $('#shar').textContent = it.ar;
  const p = $('#shprog'); if(p) p.style.width = (n / total * 100) + '%';
  const cmp = $('#shcompare');
  if(cmp) cmp.hidden = !(SH.set.mic && SH.recUrl);
  const gapbar = $('#shgapbar'); if(gapbar) gapbar.style.width = '0%';
  const gnum = $('#shgapnum'); if(gnum) gnum.textContent = '';
}
function shState(txt){ const el = $('#shstate'); if(el) el.textContent = txt; }
function shPaintButtons(){
  const b = $('#shplay'); if(b) b.textContent = SH.running ? '⏸ وقف' : '▶ ابدأ';
  const quick = $('#shquick');
  if(quick){
    quick.innerHTML =
      `<div class="shqrow"><span class="shqlabel">السرعة</span>` + SH_SPEEDS.map(r => `<button class="chip ${SH.set.rate===r?'on':''}" data-r="${r}">${r}×</button>`).join('') + `</div>` +
      `<div class="shqrow"><span class="shqlabel">الوقت</span>` + SH_GAPS.map(g => `<button class="chip ${SH.set.gap===g?'on':''}" data-g="${g}">${shNum(g)}ث</button>`).join('') + `</div>`;
    $$('button', quick).forEach(x => x.onclick = () => {
      if(x.dataset.r) SH.set.rate = Number(x.dataset.r);
      if(x.dataset.g) SH.set.gap = Number(x.dataset.g);
      shPersist(); shPaintButtons();
    });
  }
}
function shStop(){ SH.running = false; SH.sess++; stopClip(); try{ speechSynthesis.cancel(); }catch(e){} shPaintButtons(); }

async function shGap(sess){
  const ms = SH.set.gap * 1000;
  shState('دورك: ردد الجملة بصوتك');
  shRecStart();
  const t0 = performance.now();
  await new Promise(res => {
    const tick = () => {
      if(sess !== SH.sess) return res();
      const left = Math.max(0, ms - (performance.now() - t0));
      const bar = $('#shgapbar'); if(bar) bar.style.width = ((1 - left/ms) * 100) + '%';
      const num = $('#shgapnum'); if(num) num.textContent = String(Math.ceil(left/1000));
      if(left <= 0) return res();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await shRecStop();
  const cmp = $('#shcompare'); if(cmp) cmp.hidden = !(SH.set.mic && SH.recUrl);
}

async function shRun(){
  const sess = ++SH.sess;
  SH.running = true; shPaintButtons();
  while(SH.running && sess === SH.sess && SH.idx < SH.queue.length){
    const it = SH.queue[SH.idx];
    shShow(it);
    for(let r = 0; r < SH.set.reps; r++){
      if(sess !== SH.sess) return;
      shState('بيتشغّل… اسمع كويس');
      const ok = await shPlayClip(it.clip, SH.set.rate);
      if(sess !== SH.sess) return;
      if(!ok){ shState('الصوت مش متسجل — بقولها بصوت المتصفح'); await shSpeak(it.text, SH.set.rate); }
      if(sess !== SH.sess) return;
      await shGap(sess);
      if(sess !== SH.sess) return;
    }
    SH.idx++;
    if(SH.idx >= SH.queue.length){
      SH.running = false; shState('خلصت كل الجمل. تحب تبدأ من الأول؟');
      shPaintButtons(); return;
    }
  }
}

async function shStart(){
  SH.queue = await shQueueFor(SH.set.level, SH.set.topic);
  if(!SH.queue.length) return;
  if(SH.set.mic) await shMicWarm();
  SH.idx = 0;
  $('#shsetup').hidden = true;
  $('#shplayer').hidden = false;
  window.scrollTo({top: 0, behavior: 'smooth'});
  shRun();
}

function initShadow(){
  if(!$('#shsetup')) return;
  SH.set = Object.assign({lang:'en',level:'a1',topic:'',rate:0.75,gap:3,reps:1,mic:false}, LS.get(SH_KEY, {}));
  SH.set.lang = SH.set.level && SH.set.level.startsWith('de-') ? 'de' : 'en';
  shPaintSetup();
  const start = $('#shstart'); if(start) start.onclick = shStart;
  const play = $('#shplay'); if(play) play.onclick = () => { if(SH.running) shStop(); else shRun(); };
  const prev = $('#shprev'); if(prev) prev.onclick = () => { shStop(); SH.idx = Math.max(0, SH.idx - 1); shRun(); };
  const next = $('#shnext'); if(next) next.onclick = () => { shStop(); SH.idx = Math.min(SH.queue.length - 1, SH.idx + 1); shRun(); };
  const back = $('#shback'); if(back) back.onclick = () => { shStop(); $('#shplayer').hidden = true; $('#shsetup').hidden = false; };
  const orig = $('#shorig'); if(orig) orig.onclick = () => { const it = SH.queue[SH.idx]; if(it) shPlayClip(it.clip, SH.set.rate); };
  const mine = $('#shmine'); if(mine) mine.onclick = () => { if(SH.mine && SH.recUrl){ stopClip(); try{ SH.mine.currentTime = 0; }catch(e){} SH.mine.play(); } };
  shPaintButtons();
}
document.addEventListener('DOMContentLoaded', initShadow);
