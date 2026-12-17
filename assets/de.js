/* German section: list page + word page. Nouns always show der/die/das and the plural. */
const DE_LEVELS = {a1:{label:'A1', live:true}, a2:{label:'A2', live:true}};
const DE_CACHE = {};
function deLevelOf(x){ return (DE_LEVELS[x] && DE_LEVELS[x].live) ? x : 'a1'; }
async function loadDe(level){
  level = deLevelOf(level);
  if(DE_CACHE[level]) return DE_CACHE[level];
  const r = await fetch('data/de-'+level+'.json'); DE_CACHE[level] = await r.json(); return DE_CACHE[level];
}
const DE_POS = {noun:'اسم', verb:'فعل', adj:'صفة', adv:'ظرف', prep:'حرف جر', pron:'ضمير', conj:'أداة ربط', det:'أداة تحديد', num:'عدد', modal:'فعل مساعد', interj:'تعجب', phr:'عبارة'};
const DPSP = window.SITE_PREFIX || '';
function deEsc(s){ return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function deTitle(w){ return (w.art ? `<span class="art art-${w.art}">${w.art}</span> ` : '') + deEsc(w.w); }
/* plays audio/de-<level>/<slug>-<kind>.mp3 (kind: word, informal, ex1, ex2), one shared
   element so taps never stack, and falls back to German speech if the file is missing */
function playDe(level, slug, kind, text, btn){
  stopClip();
  try{ speechSynthesis.cancel(); }catch(e){}
  const token = ++CLIP_TOKEN;
  const a = clipEl();
  let fell = false;
  const reset = () => { if(btn) btn.classList.remove('playing'); };
  const fallback = () => {
    if(fell || token !== CLIP_TOKEN) return;
    fell = true; reset();
    speak(text, {lang:'de-DE', rate: kind === 'informal' ? 0.9 : 0.85});
  };
  a.onended = () => { if(token === CLIP_TOKEN) reset(); };
  a.onerror = () => { if(token === CLIP_TOKEN) fallback(); };
  try{
    a.src = `audio/de-${level}/${slug}-${kind}.mp3`;
    const p = a.play(); if(p && p.catch) p.catch(() => { if(token === CLIP_TOKEN) fallback(); });
  }catch(e){ fallback(); }
}
async function initDeList(){
  const list = $('#delist'); if(!list) return;
  const params = new URLSearchParams(location.search);
  const level = deLevelOf(params.get('level'));
  const words = await loadDe(level);
  let state = {q:'', topic:params.get('topic')||'', art:''};
  $('#deeyebrow').textContent = 'Deutsch · ' + DE_LEVELS[level].label;
  $('#decount').textContent = words.length;
  $('#delevels').innerHTML = Object.keys(DE_LEVELS).map(k => `<a class="chip ${k===level?'on':''}" href="${DPSP}words.html?level=${k}" ${DE_LEVELS[k].live?'':'style="opacity:.45;pointer-events:none"'}>${DE_LEVELS[k].label}${DE_LEVELS[k].live?'':' قريباً'}</a>`).join('');
  const tally = {}; words.forEach(w => (w.tags||[]).forEach(t => tally[t] = (tally[t]||0)+1));
  $('#detopics').innerHTML = `<button class="chip ${!state.topic?'on':''}" data-t="">الكل<span class="n">${words.length}</span></button>` +
    Object.keys(tally).sort((a,b)=>tally[b]-tally[a]).map(t => `<button class="chip ${state.topic===t?'on':''}" data-t="${t}">${TOPICS[t]||t}<span class="n">${tally[t]}</span></button>`).join('');
  $$('#detopics .chip').forEach(c => c.onclick = () => { state.topic = c.dataset.t; $$('#detopics .chip').forEach(x => x.classList.toggle('on', x===c)); render(); });
  $$('#deart .chip').forEach(c => c.onclick = () => { state.art = state.art===c.dataset.a ? '' : c.dataset.a; $$('#deart .chip').forEach(x => x.classList.toggle('on', x.dataset.a===state.art)); render(); });
  $('#desearch').oninput = e => { state.q = e.target.value.trim().toLowerCase(); render(); };
  function render(){
    const out = words.filter(w =>
      (!state.topic || (w.tags||[]).includes(state.topic)) &&
      (!state.art || w.art === state.art) &&
      (!state.q || (w.w+' '+(w.inf||'')+' '+w.ar).toLowerCase().includes(state.q)));
    $('#decount').textContent = out.length;
    list.innerHTML = out.map(w => `<a class="wordcard" href="${DPSP}word.html?level=${level}&w=${w.slug}"><div class="w en">${deTitle(w)}</div><div class="ar">${deEsc(w.ar)}</div><div class="ipa">${deEsc(w.ipa)}</div></a>`).join('') || '<p class="muted">مفيش نتايج.</p>';
  }
  render();
}
async function initDeWord(){
  const host = $('#deword'); if(!host) return;
  const qs = new URLSearchParams(location.search);
  const level = deLevelOf(qs.get('level'));
  const words = await loadDe(level);
  const i = words.findIndex(w => w.slug === qs.get('w'));
  if(i<0){ host.innerHTML=`<p class="muted">الكلمة دي مش موجودة. <a href="${DPSP}words.html?level=${level}">ارجع لقائمة الكلمات</a></p>`; return; }
  const w = words[i];
  { const seen = LS.get('k_seen_de', []) || []; const k = level+'/'+w.slug; if(!seen.includes(k)){ seen.push(k); LS.set('k_seen_de', seen); } }
  document.title = `${w.art?w.art+' ':''}${w.w} — ${w.ar} | أكسنت`;
  host.innerHTML = `
  <span class="eyebrow">Deutsch · ${DE_LEVELS[level].label}</span>
  <div class="wordhead"><div class="wtop"><div>
    <div class="big en">${deTitle(w)}</div>
    <div class="ipa">${deEsc(w.ipa)}</div>
    ${w.art ? `<div class="muted small" style="margin-top:8px">${w.slug==='eltern'?'جمع بس':hasPlural(w)?`الجمع: <b class="en">die ${deEsc(pluralForm(w))}</b>${w.pl==='-'?' (نفس الشكل)':''}`:'مفيش جمع شائع'}</div>` : ''}
    ${w.inf ? `<div class="streetbox"><span class="muted small">في الكلام العادي: </span><span class="street-en">${deEsc(w.inf)}</span></div>` : ''}
  </div>
  <div class="pron">
    <button data-clip="word"><span>🔊</span> نطق <span class="tag">DE</span></button>
    ${w.inf ? `<button data-clip="informal"><span>🗣️</span> كلام عادي <span class="tag">casual</span></button>` : ''}
  </div></div>
  <div class="meaning">${deEsc(w.ar)}</div>
  <div class="chips">${(w.tags||[]).map(t => `<span class="chip">${TOPICS[t]||t}</span>`).join('')}<span class="chip">${DE_POS[w.pos]||w.pos}</span></div></div>
  <h2 style="font-size:20px;margin:18px 0 0">أمثلة</h2>
  <ul class="exlist">${w.ex.map((e,k) => `<li><div class="exen en">${deEsc(e.de)}</div><div class="exar">${deEsc(e.ar)}</div>
    <button class="btn ghost small play" data-clip="ex${k+1}">🔊 اسمع الجملة</button></li>`).join('')}</ul>
  <div class="nav2">
    ${i>0?`<a href="${DPSP}word.html?level=${level}&w=${words[i-1].slug}"><div class="lbl">السابقة</div><div class="en" style="font-weight:700">${deTitle(words[i-1])}</div></a>`:'<span></span>'}
    ${i<words.length-1?`<a href="${DPSP}word.html?level=${level}&w=${words[i+1].slug}" style="text-align:end"><div class="lbl">التالية</div><div class="en" style="font-weight:700">${deTitle(words[i+1])}</div></a>`:'<span></span>'}
  </div>`;
  const tracks = {word:(w.art?w.art+' ':'')+w.w, informal:w.inf, ...Object.fromEntries(w.ex.map((e,k)=>['ex'+(k+1),e.de]))};
  host.querySelectorAll('[data-clip]').forEach(b=>b.addEventListener('click',()=>playDe(level,w.slug,b.dataset.clip,tracks[b.dataset.clip],b)));
}
const DE_NO_PLURAL = new Set(['abendessen','arabisch','deutsch','englisch','essen','fleisch','fussball','gemuese','internet','milch','mittagsessen','mittagessen','musik','obst','regen','reis','wasser','wetter','zucker']);
function hasPlural(w){ return Boolean(w.pl) && !DE_NO_PLURAL.has(w.slug); }
function pluralForm(w){
  const p = w.pl;
  if(!p || p==='-') return w.w;
  if(p.startsWith('-')) return w.w + p.slice(1);          // -en, -e, -s, -er
  if(p.startsWith('¨')) return p;                          // unused
  return p;                                                // full plural written out, e.g. Männer
}
document.addEventListener('DOMContentLoaded', () => { initDeList(); initDeWord(); });
