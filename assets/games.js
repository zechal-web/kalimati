/* games: flashcards + write-the-word-from-the-picture.
   Scope is either "words I studied" (opened a word page or starred it) or "level X and everything below it".
   Nothing above the chosen level is ever offered. */
(function(){
const ORDER = ['a1','a2','b1','b2','c1'];
const FORCED = window.SITE_LANG === 'de' ? 'de' : (window.SITE_LANG === 'en' ? 'en' : '');
const G = {lang: FORCED || (LS.get('k_glang','en')==='de'?'de':'en'), mode: LS.get('k_gmode','flash')==='pic'?'pic':'flash'};
let run = 0;
function scopeKey(lang){ return lang==='de'?'k_gscope_de':'k_gscope'; }
function getScope(lang){
  const saved = LS.get(scopeKey(lang),'a1');
  return saved==='studied'||liveLevels(lang).includes(saved)?saved:'a1';
}
G.scope = getScope(G.lang);
const MODES = {flash:'بطاقات الحفظ', pic:'اكتب الكلمة من الصورة'};
function levelMap(lang){ return lang==='de'?DE_LEVELS:LEVELS; }
function liveLevels(lang){ const map=levelMap(lang); return ORDER.filter(l => map[l] && map[l].live); }
function seenSet(lang){
  if(lang==='de') return new Set(LS.get('k_seen_de',[])||[]);
  return new Set([...(LS.get('k_seen',[])||[]), ...((LS.get('k_favs',[])||[]).map(x => typeof x==='string'?x:''))]);
}
async function pool({lang,scope}){
  const active = liveLevels(lang);
  const levels = scope==='studied'?active:active.slice(0,active.indexOf(scope)+1);
  const lists = await Promise.all(levels.map(l => (lang==='de'?loadDe(l):loadWords(l))));
  let out = lists.flatMap((ws,i) => ws.map(w => ({...w, level:levels[i], lang})));
  if(scope==='studied'){
    const s=seenSet(lang);
    const occurrences=new Map();
    if(lang==='en') out.forEach(w=>occurrences.set(w.slug,(occurrences.get(w.slug)||0)+1));
    out=out.filter(w => s.has(w.level+'/'+w.slug)||(lang==='en'&&occurrences.get(w.slug)===1&&s.has(w.slug)));
  }
  return out;
}
function title(w){ return (w.art?w.art+' ':'')+w.w; }
function say(w,btn){ return w.lang==='de'?playDe(w.level,w.slug,'word',title(w),btn):playClip(w.level,w.slug,'us',w.w,btn); }
function picture(w){ return (w.lang==='de'?window.K_DE_PICS:window.K_PICS)?.[w.slug]; }
function pictureMarkup(w){
  const emoji=picture(w);
  const file=Array.from(emoji).filter(c=>c!=='\uFE0F').map(c=>c.codePointAt(0).toString(16)).join('-');
  return `<img src="assets/game-pics/${file}.svg" width="128" height="128" alt="" aria-hidden="true">`;
}

function shuffle(a){ a = a.slice(); for(let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; }
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

function drawChips(){
  if(FORCED){ const row = $('#glang'); if(row) row.innerHTML = `<span class="chip on">${FORCED==='de'?'الألماني':'الإنجليزي'}</span>`; } else
  $('#glang').innerHTML = Object.entries({en:'الإنجليزي',de:'الألماني'}).map(([k,label]) => `<button class="chip ${G.lang===k?'on':''}" data-l="${k}" aria-pressed="${G.lang===k}">${label}</button>`).join('');
  $$('#glang .chip').forEach(b => b.onclick = () => { G.lang=b.dataset.l; G.scope=getScope(G.lang); LS.set('k_glang',G.lang); drawChips(); start(); });
  $('#gmode').innerHTML = Object.keys(MODES).map(k => `<button class="chip ${G.mode===k?'on':''}" data-m="${k}" aria-pressed="${G.mode===k}">${MODES[k]}</button>`).join('');
  $$('#gmode .chip').forEach(b => b.onclick = () => { G.mode = b.dataset.m; LS.set('k_gmode', G.mode); drawChips(); start(); });
  const active = liveLevels(G.lang), map = levelMap(G.lang);
  const sc = ['studied', ...active];
  $('#gscope').innerHTML = sc.map(k => `<button class="chip ${G.scope===k?'on':''}" data-s="${k}" aria-pressed="${G.scope===k}">${k==='studied'?'الكلمات اللي ذاكرتها':(map[k].label + (k==='a1'?'':' وأقل'))}</button>`).join('');
  $$('#gscope .chip').forEach(b => b.onclick = () => { G.scope = b.dataset.s; LS.set(scopeKey(G.lang), G.scope); drawChips(); start(); });
  $('#gscopenote').textContent = G.scope==='studied' ? (G.lang==='de'?'كلمات ألماني فتحت صفحتها.':'كلمات إنجليزي فتحت صفحتها أو حطيتلها نجمة.') : ('كلمات من ' + active.slice(0,active.indexOf(G.scope)+1).map(l=>map[l].label).join(' + ') + '. مفيش كلمة من مستوى أعلى.');
  $('#gcredit').hidden = G.mode!=='pic';
}

async function start(){
  const stage = $('#gstage'), state={...G}, thisRun=++run;
  stage.innerHTML = '<p class="muted">بجهز الكلمات…</p>';
  let words;
  try { words=await pool(state); }
  catch (e) { if(thisRun===run) stage.innerHTML='<p class="muted">الكلمات متحمّلتش. جرّب تفتح الصفحة تاني.</p>'; return; }
  if(thisRun!==run) return;
  if(state.mode==='pic') words = words.filter(w => picture(w) && !/ /.test(w.w));
  if(!words.length){
    const url=state.lang==='de'?'german.html':'words.html';
    stage.innerHTML = `<div class="card"><h3>مفيش كلمات مناسبة هنا لسه</h3><p class="muted">${state.scope==='studied'?`افتح كلمات من <a href="${url}" style="color:var(--accent);font-weight:700">صفحة الكلمات</a> وارجع، أو اختار مستوى.`:'جرب مستوى تاني.'}</p></div>`;
    return;
  }
  state.mode==='flash' ? flash(words) : pic(words);
}

/* ---------- flashcards ---------- */
function flash(words){
  const stage = $('#gstage');
  let queue = shuffle(words), known = 0, seen = 0, flipped = false;
  const total = words.length;
  function draw(){
    if(!queue.length){
      stage.innerHTML = `<div class="card gcenter"><div class="stat en">${known}/${total}</div><h3>خلصت الدور 🎉</h3><p class="muted">عرفت ${known} كلمة من ${total}.</p><button class="btn primary" id="again">دور جديد</button></div>`;
      $('#again').onclick = () => start(); return;
    }
    const w = queue[0]; flipped = false;
    stage.innerHTML = `
    <div class="gprog"><span class="muted small">متبقي <b class="en">${queue.length}</b> · عرفت <b class="en">${known}</b></span><div class="gbar"><i style="width:${Math.round(known/total*100)}%"></i></div></div>
    <div class="fcard" id="fcard" tabindex="0">
      <div class="fface front"><span class="tag">${levelMap(w.lang)[w.level].label}</span><div class="big en">${esc(title(w))}</div><div class="ipa">${esc(w.ipa)}</div>
        <button class="btn ghost small" id="fplay">🔊 اسمع</button><div class="muted small" style="margin-top:14px">اضغط عشان تقلب البطاقة</div></div>
      <div class="fface back"><div class="meaning" style="border:0;padding:0;margin:0 0 6px;font-size:28px">${esc(w.ar)}</div>
        <div class="exen en" style="direction:ltr;margin-top:8px">${esc((w.ex[0]||{})[w.lang]||'')}</div><div class="exar muted small">${esc((w.ex[0]||{}).ar||'')}</div></div>
    </div>
    <div class="gbtns" id="gb" style="visibility:hidden"><button class="btn ghost" id="gno">لسه</button><button class="btn primary" id="gyes">عرفتها</button></div>`;
    const card = $('#fcard');
    $('#fplay').onclick = e => { e.stopPropagation(); say(w,e.currentTarget); };
    const flip = () => { flipped = !flipped; card.classList.toggle('flip', flipped); $('#gb').style.visibility = flipped ? 'visible' : 'hidden'; };
    card.onclick = flip; card.onkeydown = e => { if(e.target===card&&(e.key===' '||e.key==='Enter')){ e.preventDefault(); flip(); } };
    $('#gyes').onclick = () => { queue.shift(); known++; draw(); };
    $('#gno').onclick = () => { queue.push(queue.shift()); draw(); };
  }
  draw();
}

/* ---------- picture game ---------- */
function pic(words){
  const stage = $('#gstage');
  let queue = shuffle(words), score = 0, n = 0;
  const total = Math.min(10, queue.length); queue = queue.slice(0, total);
  function draw(){
    if(!queue.length){
      stage.innerHTML = `<div class="card gcenter"><div class="stat en">${score}/${total}</div><h3>خلصت الجولة 🎉</h3><p class="muted">كتبت ${score} كلمة صح من أول مرة ومن غير تلميح.</p><button class="btn primary" id="again">جولة جديدة</button></div>`;
      $('#again').onclick = () => start(); return;
    }
    const w = queue[0]; let hints = 0, wrong = 0, done = false;
    stage.innerHTML = `
    <div class="gprog"><span class="muted small">سؤال <b class="en">${n+1}</b> من <b class="en">${total}</b> · نقاطك <b class="en">${score}</b></span><div class="gbar"><i style="width:${Math.round(n/total*100)}%"></i></div></div>
    <div class="card gcenter">
      <div class="gpic">${pictureMarkup(w)}</div>
      <div class="muted small">اكتب الكلمة ${w.lang==='de'?'بالألماني من غير أداة':'بالإنجليزي'} · ${esc(w.ar)}</div>
      <div class="gmask en" id="gmask"></div>
      <input id="gin" class="ginput en" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="اكتب هنا…">
      <div class="gbtns"><button class="btn ghost small" id="ghint">تلميح</button><button class="btn ghost small" id="gskip">مش عارفها</button><button class="btn primary" id="gok">تأكيد</button></div>
      <div id="gmsg" class="gmsg"></div>
    </div>`;
    const target = w.w;
    const normalize = text => text.trim().normalize('NFC').toLowerCase();
    const maskEl = $('#gmask'), input = $('#gin'), msg = $('#gmsg');
    const mask = () => { maskEl.textContent = target.split('').map((c,i) => i<hints ? c : '_').join(' '); };
    mask(); input.focus();
    function finish(ok){
      if(done) return; done = true;
      if(ok && wrong===0 && hints===0) score++;
      maskEl.textContent = target.split('').join(' ');
      msg.className = 'gmsg ' + (ok?'good':'bad');
      msg.innerHTML = (ok ? 'صح! ' : 'الكلمة: ') + `<b class="en">${esc(title(w))}</b> <span class="ipa">${esc(w.ipa)}</span> <button class="btn ghost small" id="gsay">🔊</button> <button class="btn primary small" id="gnext">التالي</button>`;
      $('#gsay').onclick = e => say(w,e.currentTarget);
      say(w,null);
      $('#gnext').onclick = () => { queue.shift(); n++; draw(); };
      $('#gnext').focus();
    }
    function check(){
      if(done) return;
      const v = normalize(input.value); if(!v) return;
      if(v === normalize(target)) finish(true);
      else { wrong++; msg.className = 'gmsg bad'; msg.textContent = 'مش دي، جرب تاني'; input.select(); }
    }
    $('#gok').onclick = check;
    input.onkeydown = e => { if(e.key==='Enter') check(); };
    $('#ghint').onclick = () => { if(done) return; if(hints < target.length-1){ hints++; mask(); } input.focus(); };
    $('#gskip').onclick = () => finish(false);
  }
  draw();
}

drawChips(); start();
})();
