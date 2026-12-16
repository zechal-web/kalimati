/* games: flashcards + write-the-word-from-the-picture.
   Scope is either "words I studied" (opened a word page or starred it) or "level X and everything below it".
   Nothing above the chosen level is ever offered. */
(function(){
const ORDER = ['a1','a2','b1','b2','c1'];
const G = {mode: LS.get('k_gmode','flash'), scope: LS.get('k_gscope','a1')};
const MODES = {flash:'🃏 بطاقات الحفظ', pic:'🖼️ اكتب الكلمة من الصورة'};
function liveLevels(){ return ORDER.filter(l => LEVELS[l] && LEVELS[l].live); }
function seenSet(){ return new Set([...(LS.get('k_seen',[])||[]), ...((LS.get('k_favs',[])||[]).map(x => typeof x==='string'?x:''))]); }
async function pool(){
  let levels;
  if(G.scope === 'studied'){
    levels = liveLevels();
  } else {
    const upto = liveLevels().indexOf(G.scope); levels = liveLevels().slice(0, upto+1);
  }
  let out = [];
  for(const l of levels){ const ws = await loadWords(l); ws.forEach(w => out.push({...w, level:l})); }
  if(G.scope === 'studied'){
    const s = seenSet();
    out = out.filter(w => s.has(w.level+'/'+w.slug) || s.has(w.slug));
  }
  return out;
}
function shuffle(a){ a = a.slice(); for(let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; }
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

function drawChips(){
  $('#gmode').innerHTML = Object.keys(MODES).map(k => `<button class="chip ${G.mode===k?'on':''}" data-m="${k}">${MODES[k]}</button>`).join('');
  $$('#gmode .chip').forEach(b => b.onclick = () => { G.mode = b.dataset.m; LS.set('k_gmode', G.mode); drawChips(); start(); });
  const sc = ['studied', ...liveLevels()];
  $('#gscope').innerHTML = sc.map(k => `<button class="chip ${G.scope===k?'on':''}" data-s="${k}">${k==='studied'?'الكلمات اللي ذاكرتها':(LEVELS[k].label + (k==='a1'?'':' وأقل'))}</button>`).join('');
  $$('#gscope .chip').forEach(b => b.onclick = () => { G.scope = b.dataset.s; LS.set('k_gscope', G.scope); drawChips(); start(); });
  $('#gscopenote').textContent = G.scope==='studied' ? 'كلمات فتحت صفحتها أو حطيتلها نجمة. افتح كلمات من صفحة الكلمات وهتظهر هنا.' : ('كل كلمات ' + liveLevels().slice(0, liveLevels().indexOf(G.scope)+1).map(l => LEVELS[l].label).join(' + ') + ' — ولا كلمة من مستوى أعلى.');
}

async function start(){
  const stage = $('#gstage');
  stage.innerHTML = '<p class="muted">بجهز الكلمات…</p>';
  let words = await pool();
  if(G.mode === 'pic'){
    words = words.filter(w => window.K_PICS && K_PICS[w.slug] && !/ /.test(w.w));
  }
  if(words.length < 4){
    stage.innerHTML = `<div class="card"><h3>مفيش كلمات كفاية هنا لسه</h3><p class="muted">${G.scope==='studied'?'افتح كام كلمة من <a href="words.html" style="color:var(--accent);font-weight:700">صفحة الكلمات</a> وارجع، أو اختار مستوى.':'جرب مستوى تاني.'}</p></div>`;
    return;
  }
  G.mode === 'flash' ? flash(words) : pic(words);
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
      <div class="fface front"><span class="tag">${LEVELS[w.level].label}</span><div class="big en">${esc(w.w)}</div><div class="ipa">${esc(w.ipa)}</div>
        <button class="btn ghost small" id="fplay">🔊 اسمع</button><div class="muted small" style="margin-top:14px">اضغط عشان تقلب البطاقة</div></div>
      <div class="fface back"><div class="meaning" style="border:0;padding:0;margin:0 0 6px;font-size:28px">${esc(w.ar)}</div>
        <div class="exen en" style="direction:ltr;margin-top:8px">${esc((w.ex[0]||{}).en||'')}</div><div class="exar muted small">${esc((w.ex[0]||{}).ar||'')}</div></div>
    </div>
    <div class="gbtns" id="gb" style="visibility:hidden"><button class="btn ghost" id="gno">😅 لسه</button><button class="btn primary" id="gyes">✅ عرفتها</button></div>`;
    const card = $('#fcard');
    $('#fplay').onclick = e => { e.stopPropagation(); playClip(w.level, w.slug, 'us', w.w, e.currentTarget); };
    const flip = () => { flipped = !flipped; card.classList.toggle('flip', flipped); $('#gb').style.visibility = flipped ? 'visible' : 'hidden'; };
    card.onclick = flip; card.onkeydown = e => { if(e.key===' '||e.key==='Enter'){ e.preventDefault(); flip(); } };
    $('#gyes').onclick = () => { queue.shift(); known++; draw(); };
    $('#gno').onclick = () => { queue.push(queue.shift()); draw(); };
  }
  draw();
}

/* ---------- picture game ---------- */
function pic(words){
  const stage = $('#gstage');
  let queue = shuffle(words), score = 0, tries = 0, n = 0;
  const total = Math.min(10, queue.length); queue = queue.slice(0, total);
  function draw(){
    if(!queue.length){
      stage.innerHTML = `<div class="card gcenter"><div class="stat en">${score}/${total}</div><h3>خلصت الجولة 🎉</h3><p class="muted">كتبت ${score} كلمة صح من أول مرة تقريباً.</p><button class="btn primary" id="again">جولة جديدة</button></div>`;
      $('#again').onclick = () => start(); return;
    }
    const w = queue[0]; let hints = 0, wrong = 0, done = false;
    stage.innerHTML = `
    <div class="gprog"><span class="muted small">سؤال <b class="en">${n+1}</b> من <b class="en">${total}</b> · نقاطك <b class="en">${score}</b></span><div class="gbar"><i style="width:${Math.round(n/total*100)}%"></i></div></div>
    <div class="card gcenter">
      <div class="gpic">${K_PICS[w.slug]}</div>
      <div class="muted small">اكتب الكلمة بالإنجليزي · ${esc(w.ar)}</div>
      <div class="gmask en" id="gmask"></div>
      <input id="gin" class="ginput en" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type here…">
      <div class="gbtns"><button class="btn ghost small" id="ghint">💡 تلميح</button><button class="btn ghost small" id="gskip">⏭ مش عارفها</button><button class="btn primary" id="gok">تأكيد</button></div>
      <div id="gmsg" class="gmsg"></div>
    </div>`;
    const target = w.w.toLowerCase();
    const maskEl = $('#gmask'), input = $('#gin'), msg = $('#gmsg');
    const mask = () => { maskEl.textContent = target.split('').map((c,i) => i<hints ? c : '_').join(' '); };
    mask(); input.focus();
    function finish(ok){
      if(done) return; done = true;
      if(ok && wrong===0 && hints===0) score++;
      maskEl.textContent = target.split('').join(' ');
      msg.className = 'gmsg ' + (ok?'good':'bad');
      msg.innerHTML = (ok ? '✅ صح! ' : '❌ الكلمة: ') + `<b class="en">${esc(w.w)}</b> <span class="ipa">${esc(w.ipa)}</span> <button class="btn ghost small" id="gsay">🔊</button> <button class="btn primary small" id="gnext">التالي</button>`;
      $('#gsay').onclick = e => playClip(w.level, w.slug, 'us', w.w, e.currentTarget);
      playClip(w.level, w.slug, 'us', w.w, null);
      $('#gnext').onclick = () => { queue.shift(); n++; draw(); };
      $('#gnext').focus();
    }
    function check(){
      if(done) return;
      const v = input.value.trim().toLowerCase(); if(!v) return;
      if(v === target) finish(true);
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
