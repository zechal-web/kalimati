/* level tests: a timed exam built from the level's own words and example sentences,
   plus one short reading passage per level. Nothing above the chosen level is used. */
const TEST_QUESTIONS = 30;
const TEST_MINUTES = 30;
const TEST_PASS = 70;

const T = {level:null, qs:[], answers:[], idx:0, left:0, timer:null, startedAt:0, lang:null, done:false, reading:null};

function tRand(n){ return Math.floor(Math.random()*n); }
function tShuffle(a){ const x=a.slice(); for(let i=x.length-1;i>0;i--){ const j=tRand(i+1); [x[i],x[j]]=[x[j],x[i]]; } return x; }
function tPick(a){ return a[tRand(a.length)]; }
function tNum(n){ return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
function tClock(s){ s=Math.max(0,s); const m=Math.floor(s/60), r=s%60; return tNum(m)+':'+tNum(String(r).padStart(2,'0')); }
function tLevels(){ return T.lang === 'de' ? ['de-a1','de-a2'] : ['a1','a2','b1','b2','c1']; }
function tLevelLabel(l){ return l.replace('de-','ألماني ').toUpperCase(); }
function tData(level){ return level.startsWith('de-') ? loadDe(level.slice(3)) : loadWords(level); }
function tText(ex){ return ex.en || ex.de || ''; }
function tAudio(level, slug, k){ return `audio/${level}/${slug}-ex${k+1}.mp3`; }
function tWordLink(level, w){
  const p = level.startsWith('de-') ? 'word.html?level=' + level.slice(3) : 'word.html?level=' + level;
  return p + '&w=' + encodeURIComponent(w.slug);
}

async function tBuild(level){
  const words = await tData(level);
  const usable = words.filter(w => w.ar && (w.ex||[]).length && tText(w.ex[0]));
  const pool = tShuffle(usable);
  const qs = [];
  const meanings = new Set();

  function meaningQ(w){
    const others = [];
    for(let i=0;i<pool.length && others.length<3;i++){
      const o = pool[i];
      if(o.slug !== w.slug && o.ar !== w.ar && !others.some(x=>x.ar===o.ar)) others.push(o);
    }
    if(others.length < 3) return null;
    const opts = tShuffle([w.ar, ...others.map(o=>o.ar)]);
    return {type:'meaning', prompt: w.w, sub:'إيه معنى الكلمة دي؟', options: opts, answer: opts.indexOf(w.ar), word: w, level, kind:'text'};
  }
  function listenQ(w){
    const k = tRand((w.ex||[]).length);
    const sentence = tText(w.ex[k]);
    const others = [];
    for(let i=0;i<pool.length && others.length<3;i++){
      const o = pool[i];
      if(o.slug === w.slug) continue;
      const s = tText((o.ex||[])[0] || {});
      if(s && s !== sentence && !others.includes(s)) others.push(s);
    }
    if(others.length < 3) return null;
    const opts = tShuffle([sentence, ...others]);
    return {type:'listen', prompt:'اسمع الجملة واختار اللي سمعته', audio: tAudio(level, w.slug, k), options: opts, answer: opts.indexOf(sentence), word: w, level, kind:'text', big:true};
  }
  function gapQ(w){
    for(const ex of (w.ex||[])){
      const text = tText(ex);
      const toks = text.split(/\s+/);
      const base = w.w.toLowerCase().replace(/^(der|die|das)\s+/,'');
      const hit = toks.findIndex(t => t.toLowerCase().replace(/[^a-zäöüß]/g,'').startsWith(base.slice(0, Math.max(3, base.length-2))));
      if(hit < 0) continue;
      const word = toks[hit].replace(/[.,!?;:]$/,'');
      const distract = [];
      for(let i=0;i<pool.length && distract.length<3;i++){
        const o = pool[i];
        if(o.slug === w.slug) continue;
        const t = (o.w||'').toLowerCase().replace(/^(der|die|das)\s+/,'');
        if(t && t !== word.toLowerCase() && !distract.includes(t)) distract.push(t);
      }
      if(distract.length < 3) continue;
      const opts = tShuffle([word, ...distract]);
      const blanked = toks.map((t,i) => i===hit ? t.replace(word,'______') : t).join(' ');
      return {type:'gap', prompt: blanked, sub:'كمّل الفراغ بالكلمة الصح', options: opts, answer: opts.indexOf(word), word: w, level, kind:'text', big:true};
    }
    return null;
  }
  function orderQ(w){
    const cand = (w.ex||[]).map(tText).filter(s => s && s.split(/\s+/).length >= 4 && s.split(/\s+/).length <= 9);
    if(!cand.length) return null;
    const sentence = tPick(cand);
    const toks = sentence.replace(/[.,!?;:]$/,'').split(/\s+/);
    const shuffled = tShuffle(toks);
    if(shuffled.join(' ') === toks.join(' ')) shuffled.reverse();
    return {type:'order', prompt:'رتّب الكلمات واعمل الجملة الصح', tokens: shuffled, answer: toks, word: w, level, kind:'order'};
  }

  const gens = [['meaning',8,meaningQ],['listen',6,listenQ],['gap',6,gapQ],['order',4,orderQ]];
  const used = new Set();
  for(const [type, count, fn] of gens){
    let made = 0, guard = 0;
    while(made < count && guard++ < pool.length * 3){
      const w = pool[tRand(pool.length)];
      if(!w || used.has(type+':'+w.slug)) continue;
      const q = fn(w);
      if(!q) continue;
      used.add(type+':'+w.slug);
      qs.push(q); made++;
    }
  }

  // reading: the passage's own questions, capped so the exam stays the advertised size
  const reading = ((T.reading || {})[level] || [])[0];
  if(reading){
    reading.q.slice(0, 4).forEach((r, i) => {
      qs.push({type:'reading', prompt: r.q, options: r.opts, answer: r.a, kind:'text', big:true,
               passage: reading, passageTitle: reading.title});
    });
  }
  // fill to exactly the advertised number, then shuffle
  const extra = [meaningQ, listenQ];
  let guard = 0;
  while(qs.length < TEST_QUESTIONS && guard++ < pool.length * 3){
    const w = pool[tRand(pool.length)];
    const q = extra[qs.length % 2](w);
    if(!q) continue;
    if(qs.some(x => x.word && x.word.slug === q.word.slug && x.type === q.type)) continue;
    qs.push(q);
  }
  return tShuffle(qs).slice(0, TEST_QUESTIONS);
}

function tStartScreen(){
  const host = $('#teststage'); if(!host) return;
  const levels = tLevels();
  const last = LS.get('k_test_last_' + T.lang, null);
  host.innerHTML = `<div class="card">
    <p class="q">اختار المستوى</p>
    <div class="chips" id="tlevels">${levels.map(l => `<button class="chip ${l===levels[0]?'on':''}" data-l="${l}">${tLevelLabel(l)}</button>`).join('')}</div>
    <div class="tinfo">
      <div><b>${tNum(TEST_QUESTIONS)}</b><span>سؤال</span></div>
      <div><b>${tNum(TEST_MINUTES)}</b><span>دقيقة</span></div>
      <div><b>${tNum(TEST_PASS)}٪</b><span>النجاح</span></div>
    </div>
    <p class="muted small" style="margin:10px 0 0">الأسئلة من كلمات المستوى ده وجمله بالظبط: معنى، سماع، فراغ، ترتيب جملة، وقطعة قراءة. مفيش كلمة من مستوى أعلى.</p>
    ${last ? `<p class="muted small" style="margin:6px 0 0">آخر نتيجة: <b class="en">${tNum(last.score)}٪</b> في ${tLevelLabel(last.level)} — ${last.pass ? 'ناجح' : 'محتاج مراجعة'}.</p>` : ''}
    <button class="btn primary" id="tstart" style="width:100%;margin-top:14px">ابدأ الاختبار</button>
  </div>`;
  $$('#tlevels .chip').forEach(b => b.onclick = () => { $$('#tlevels .chip').forEach(x => x.classList.toggle('on', x===b)); T.level = b.dataset.l; });
  T.level = levels[0];
  $('#tstart').onclick = tBegin;
}

async function tBegin(){
  const host = $('#teststage'); if(!host) return;
  host.innerHTML = '<p class="muted">بيجهّز الأسئلة…</p>';
  if(!T.reading){
    try{ T.reading = await (await fetch('data/reading.json')).json(); }catch(e){ T.reading = {}; }
  }
  T.qs = await tBuild(T.level);
  T.answers = new Array(T.qs.length).fill(null);
  T.idx = 0; T.left = TEST_MINUTES * 60; T.startedAt = Date.now(); T.done = false;
  tPaintExam();
  clearInterval(T.timer);
  T.timer = setInterval(() => {
    T.left--;
    const el = $('#ttimer'); if(el) el.textContent = tClock(T.left);
    if(T.left <= 0){ clearInterval(T.timer); tFinish(true); }
  }, 1000);
}

function tPaintExam(){
  const host = $('#teststage'); if(!host) return;
  const q = T.qs[T.idx];
  if(!q) return;
  const done = T.answers.filter(a => a !== null).length;
  let body = '';
  if(q.passage){
    body += `<div class="tpassage"><div class="muted small" style="font-weight:800">${q.passageTitle}</div><p>${q.passage.text}</p></div>`;
  }
  if(q.type === 'order'){
    const picked = Array.isArray(T.answers[T.idx]) ? T.answers[T.idx] : [];
    body += `<div class="tprompt">${q.prompt}</div>
      <div class="torder" id="tpicked">${picked.map((ti,pos) => `<button class="chip on" data-pos="${pos}">${q.tokens[ti]}</button>`).join('') || '<span class="muted small">اضغط الكلمات بالترتيب…</span>'}</div>
      <div class="torder">${q.tokens.map((w,i) => picked.includes(i) ? '' : `<button class="chip" data-w="${i}">${w}</button>`).join('')}</div>`;
  }else{
    if(q.audio) body += `<button class="btn ghost small" id="tplay">🔊 اسمع تاني</button>`;
    body += `<div class="tprompt ${q.big ? 'big' : ''}">${q.prompt}</div>`;
    if(q.sub) body += `<div class="muted small">${q.sub}</div>`;
    body += `<div class="topts">${q.options.map((o,i) => `<button class="topt ${T.answers[T.idx]===i?'sel':''}" data-o="${i}">${o}</button>`).join('')}</div>`;
  }
  host.innerHTML = `<div class="card tcard">
    <div class="thead"><span class="en" id="ttimer">${tClock(T.left)}</span>
      <span class="muted small">سؤال ${tNum(T.idx+1)} من ${tNum(T.qs.length)} · اتجاوب ${tNum(done)}</span>
      <button class="btn ghost small" id="tquit">إنهاء</button></div>
    <div class="tprog"><i style="width:${(T.idx+1)/T.qs.length*100}%"></i></div>
    ${body}
    <div class="tbtns"><button class="btn ghost" id="tprev" ${T.idx===0?'disabled':''}>السابق</button>
      <button class="btn primary" id="tnext">${T.idx === T.qs.length-1 ? 'سلّم الاختبار' : 'التالي'}</button></div>
  </div>`;

  if($('#tplay')) $('#tplay').onclick = () => shPlayClip(q.audio, 1);
  $$('.topt').forEach(b => b.onclick = () => { T.answers[T.idx] = Number(b.dataset.o); tPaintExam(); });
  if(q.type === 'order'){
    const picked = Array.isArray(T.answers[T.idx]) ? T.answers[T.idx].slice() : [];
    $$('#teststage .torder [data-w]').forEach(b => b.onclick = () => {
      picked.push(Number(b.dataset.w));
      T.answers[T.idx] = picked.slice(); tPaintExam();
    });
    $$('#tpicked [data-pos]').forEach(b => b.onclick = () => {
      picked.splice(Number(b.dataset.pos), 1);
      T.answers[T.idx] = picked.length ? picked.slice() : null; tPaintExam();
    });
  }
  $('#tprev').onclick = () => { if(T.idx > 0){ T.idx--; tPaintExam(); } };
  $('#tnext').onclick = () => {
    if(T.idx < T.qs.length - 1){ T.idx++; tPaintExam(); }
    else tFinish(false);
  };
  $('#tquit').onclick = () => { if(confirm('تسلّم الاختبار دلوقتي؟')) tFinish(false); };
}

function tScore(){
  let right = 0;
  T.qs.forEach((q,i) => {
    const a = T.answers[i];
    if(q.type === 'order'){
      const words = Array.isArray(a) ? a.map(i => q.tokens[i]) : [];
      if(words.join(' ').toLowerCase() === q.answer.join(' ').toLowerCase()) right++;
    }else if(a === q.answer) right++;
  });
  return Math.round(right / T.qs.length * 100);
}

function tFinish(timeout){
  clearInterval(T.timer);
  T.done = true;
  const score = tScore();
  const pass = score >= TEST_PASS;
  const secs = Math.round((Date.now() - T.startedAt) / 1000);
  const wrong = T.qs.map((q,i) => {
    const a = T.answers[i];
    const ok = q.type === 'order'
      ? (Array.isArray(a) && a.map(x => q.tokens[x]).join(' ').toLowerCase() === q.answer.join(' ').toLowerCase())
      : a === q.answer;
    return {q, a, ok};
  }).filter(x => !x.ok);
  LS.set('k_test_last_' + T.lang, {level:T.level, score, pass, at:Date.now()});
  const host = $('#teststage');
  host.innerHTML = `<div class="card tresult">
    <div class="tscore ${pass?'good':'bad'}">${tNum(score)}٪</div>
    <h3 style="margin:6px 0 0">${pass ? 'ناجح — كمّل للمستوى اللي بعده' : 'محتاج مراجعة قبل المستوى اللي بعده'}</h3>
    <p class="muted small" style="margin:6px 0 0">${tLevelLabel(T.level)} · ${tNum(T.qs.length - wrong.length)} صح من ${tNum(T.qs.length)} · الوقت ${tClock(secs)}${timeout?' · الوقت خلص':''}</p>
    <div class="tbtns" style="margin-top:14px"><button class="btn primary" id="tagain">اختبار تاني</button>
      <a class="btn ghost" href="${window.SITE_PREFIX||''}words.html?level=${T.level.startsWith('de-')?T.level.slice(3):T.level}">راجع كلمات المستوى</a></div>
    ${wrong.length ? `<h3 style="margin:20px 0 6px;font-size:17px">اللي غلطت فيه</h3>
      <ul class="twrong">${wrong.map(x => `<li>
        <div class="en" style="font-weight:800">${x.q.word ? x.q.word.w : ''}</div>
        <div class="muted small">${x.q.type==='order' ? 'الجملة الصح: <span class="en">'+x.q.answer.join(' ')+'</span>' : 'الإجابة الصح: <b>'+(x.q.options? x.q.options[x.q.answer] : '')+'</b>'}</div>
        ${x.q.word ? `<a class="chip" href="${window.SITE_PREFIX||''}${tWordLink(x.q.level, x.q.word)}">افتح الكلمة</a>` : ''}
      </li>`).join('')}</ul>` : '<p class="muted small" style="margin-top:16px">مفيش ولا غلطة. تمام.</p>'}
  </div>`;
  $('#tagain').onclick = () => tStartScreen();
}

function initTests(){
  if(!$('#teststage')) return;
  T.lang = window.SITE_LANG === 'de' ? 'de' : 'en';
  tStartScreen();
}
document.addEventListener('DOMContentLoaded', initTests);
