/* فيديوهات — shadowing sessions on real YouTube clips.
   List page: #vlist. Session page: #vsession.
   Everything is the official embed; nothing is downloaded. */
const VID = {
  lang: null, list: [], clip: null, player: null, ready: false,
  sentences: [], idx: 0, speed: 1, timer: null, playing: false,
  stream: null, rec: null, recUrl: null, mine: null, done: []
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

/* ---------- session ---------- */
function vTranscriptKey(id){ return 'tr_' + id; }
function vParseSentences(text, duration){
  const raw = String(text || '').trim();
  if(!raw) return [];
  let out = [];
  if(/-->/.test(raw)){                        // SRT
    const blocks = raw.split(/\n\s*\n/);
    blocks.forEach(b => {
      const lines = b.split('\n').map(x => x.trim()).filter(Boolean);
      const tl = lines.find(l => /-->/.test(l));
      if(!tl) return;
      const [a,b2] = tl.split('-->').map(s => s.trim());
      const toS = t => { const m = t.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? (+m[1])*3600 + (+m[2])*60 + (+m[3]) + (+m[4])/1000 : null; };
      const start = toS(a), end = toS(b2);
      const body = lines.filter(l => l !== tl && !/^\d+$/.test(l)).join(' ');
      if(body && start != null && end != null) out.push({text: body, start, end});
    });
  }else{
    out = raw.split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => ({text: s, start: null, end: null}));
  }
  if(!out.length) return [];
  if(out[0].start == null && duration){
    const per = duration / out.length;
    out = out.map((s, i) => ({text: s.text, start: i * per, end: (i + 1) * per}));
  }
  return out;
}
function vChunks(duration, size){
  size = size || 8;
  const out = [];
  for(let t = 0; t < duration - 0.5; t += size) out.push({text: '', start: t, end: Math.min(duration, t + size), chunk: true});
  return out;
}
function vEnsureMine(){
  if(!VID.mine){ VID.mine = new Audio(); VID.mine.preload = 'auto'; }
  return VID.mine;
}
async function vMic(){
  if(VID.stream) return true;
  try{
    VID.stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}});
    vEnsureMine();
    return true;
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
        if(VID.recUrl){ vEnsureMine().src = VID.recUrl; }
      }catch(e){}
      res();
    };
    try{ r.stop(); }catch(e){ res(); }
  });
}
function vApiReady(){
  if(window.YT && window.YT.Player) return Promise.resolve();
  return new Promise(res => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if(typeof prev === 'function') try{ prev(); }catch(e){} res(); };
    if(!document.querySelector('script[src*="youtube.com/iframe_api"]')){
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    }
  });
}
function vPaint(){
  const s = VID.sentences[VID.idx];
  const total = VID.sentences.length;
  $('#vpos').textContent = vNum(VID.idx + 1) + ' / ' + vNum(total);
  $('#vprog').style.width = ((VID.idx + 1) / total * 100) + '%';
  $('#vtext').textContent = s ? (s.text || ('المقطع ' + vNum(VID.idx + 1))) : '';
  const hint = $('#vhint');
  if(hint) hint.textContent = s && s.text ? 'اسمع المقطع، وبعدين كرره بصوتك' : 'مفيش نص للفيديو ده — تقدر تلصق النص وتقسّمه جمل';
  const k = VID.clip.id + '#' + VID.idx;
  const isDone = vDoneSet().has(k);
  const ok = $('#vdone'); if(ok){ ok.textContent = isDone ? '✓ خلصت' : 'تمام، الجملة اللي بعدها'; ok.classList.toggle('on', isDone); }
  const cmp = $('#vcompare'); if(cmp) cmp.hidden = !VID.recUrl;
}
async function initVideo(){
  const host = $('#vsession'); if(!host) return;
  VID.lang = window.SITE_LANG === 'de' ? 'de' : 'en';
  VID.data = await (await fetch('data/videos.json')).json();
  const id = new URLSearchParams(location.search).get('id') || '';
  const all = vAll();
  VID.clip = all.find(c => c.id === id) || null;
  if(!VID.clip){
    host.innerHTML = '<div class="card"><p class="muted">الفيديو مش موجود. <a href="' + (window.SITE_PREFIX||'') + 'videos.html">ارجع للفيديوهات</a></p></div>';
    return;
  }
  document.title = VID.clip.title + ' — أكسنت';
  $('#vtitle').textContent = VID.clip.title;
  $('#vch').textContent = VID.clip.ch + ' · ' + VID.clip.level;
  $('#vback').href = (window.SITE_PREFIX || '') + 'videos.html';

  /* sentences work before the player is ready: transcript first, else timed chunks */
  const saved = vGet(vTranscriptKey(id), '') || '';
  const est = 600;
  VID.sentences = vParseSentences(saved, est);
  if(!VID.sentences.length) VID.sentences = vChunks(est, 8);
  VID.idx = Math.min(Number(new URLSearchParams(location.search).get('i') || 0) || 0, VID.sentences.length - 1);
  if(!saved) $('#vpastebox').hidden = false;
  vPaint();

  /* handlers */
  $('#vplay').onclick = () => vPlaySegment();
  $('#vprev').onclick = () => { if(VID.idx > 0){ VID.idx--; vPaint(); vPlaySegment(); } };
  $('#vnext').onclick = () => { if(VID.idx < VID.sentences.length - 1){ VID.idx++; vPaint(); vPlaySegment(); } };
  $('#vdone').onclick = () => {
    const k = VID.clip.id + '#' + VID.idx;
    const d = vGet('done', []) || [];
    if(!d.includes(k)){ d.push(k); vSet('done', d); vAddXp(10); }
    if(VID.idx < VID.sentences.length - 1){ VID.idx++; vPaint(); vPlaySegment(); } else { vPaint(); }
  };
  $$('#vspeed .chip').forEach(b => b.onclick = () => {
    VID.speed = Number(b.dataset.r);
    $$('#vspeed .chip').forEach(x => x.classList.toggle('on', x === b));
    if(VID.ready) try{ VID.player.setPlaybackRate(VID.speed); }catch(e){}
  });
  const mic = $('#vmic');
  mic.onclick = async () => {
    if(VID.rec){ await vRecStop(); mic.classList.remove('rec'); mic.textContent = '🎤 سجّل'; vPaint(); return; }
    const ok = await vMic();
    if(!ok){ $('#vhint').textContent = 'الميكروفون مش متاح. اسمح للموقع يستخدمه من إعدادات المتصفح.'; return; }
    vRecStart(); mic.classList.add('rec'); mic.textContent = '⏹ وقف التسجيل';
  };
  $('#vorig').onclick = () => vPlaySegment();
  $('#vmine').onclick = () => { if(VID.recUrl){ try{ stopClip(); }catch(e){} vEnsureMine().currentTime = 0; vEnsureMine().play(); } };
  $('#vsavetr').onclick = () => {
    const txt = $('#vtr').value || '';
    const dur = (VID.ready && VID.player.getDuration) ? (VID.player.getDuration() || est) : est;
    const parsed = vParseSentences(txt, dur);
    if(!parsed.length){ $('#vhint').textContent = 'النص فاضي.'; return; }
    vSet(vTranscriptKey(VID.clip.id), txt);
    VID.sentences = parsed; VID.idx = 0;
    $('#vpastebox').hidden = true;
    vPaint();
  };
  $('#vshowtr').onclick = () => { const b = $('#vpastebox'); b.hidden = !b.hidden; if(!b.hidden && saved) $('#vtr').value = saved; };

  /* the player loads in the background; when it is ready the chunk timings get exact */
  try{
    await vApiReady();
    VID.player = new YT.Player('vframe', {
      videoId: id,
      playerVars: {rel:0, playsinline:1, modestbranding:1, origin: location.origin},
      events: {
        onReady: () => {
          VID.ready = true;
          const dur = VID.player.getDuration() || 0;
          if(!saved && dur){
            VID.sentences = vChunks(dur, 8);
            VID.idx = Math.min(VID.idx, VID.sentences.length - 1);
            vPaint();
          }
          try{ VID.player.setPlaybackRate(VID.speed); }catch(e){}
          try{
            const f = document.querySelector('.vplayer iframe');
            if(f){ f.style.width = '100%'; f.style.height = '100%'; f.style.position = 'absolute'; f.style.inset = '0'; }
          }catch(e){}
        },
        onStateChange: e => {
          if(e.data === 1) VID.playing = true;
          if(e.data === 2 || e.data === 0) VID.playing = false;
        }
      }
    });
    /* some browsers never deliver the API's ready event to the parent page,
       so also treat the player as usable once it reports a real duration */
    let tries = 0;
    const boot = setInterval(() => {
      tries++;
      try{
        const d = VID.player && VID.player.getDuration ? VID.player.getDuration() : 0;
        if(d > 0){
          clearInterval(boot);
          if(!VID.ready){
            VID.ready = true;
            if(!saved){ VID.sentences = vChunks(d, 8); VID.idx = Math.min(VID.idx, VID.sentences.length - 1); vPaint(); }
            try{ VID.player.setPlaybackRate(VID.speed); }catch(e){}
          }
        }
      }catch(e){}
      if(tries === 12 && !VID.ready){
        /* the embed refused to initialise (some networks get a bot check): drop to the
           plain embed so the clip still plays, and say so */
        clearInterval(boot);
        const box = document.querySelector('.vplayer');
        if(box && !VID.ready){
          box.innerHTML = '<iframe src="https://www.youtube.com/embed/' + id + '?rel=0&playsinline=1" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>';
          const hint = document.querySelector('#vhint');
          if(hint) hint.textContent = 'المشغل التفاعلي مش جاهز على الشبكة دي — الفيديو شغال بمشغل يوتيوب العادي. الترديد والتسجيل شغالين عادي.';
        }
      }
      if(tries > 40) clearInterval(boot);
    }, 500);
    clearInterval(VID.timer);
    VID.timer = setInterval(() => {
      if(!VID.ready || !VID.playing) return;
      const sg = VID.sentences[VID.idx]; if(!sg) return;
      try{ if(VID.player.getCurrentTime() >= sg.end - 0.05){ VID.player.pauseVideo(); VID.playing = false; } }catch(e){}
    }, 200);
  }catch(e){
    $('#vhint').textContent = 'المشغل مش حمل. تقدر تسجل وتقارن، بس الفيديو نفسه مش شغال دلوقتي.';
  }
}
function vPlaySegment(){
  const s = VID.sentences[VID.idx]; if(!s || !VID.ready) return;
  try{
    VID.player.seekTo(s.start, true);
    VID.player.setPlaybackRate(VID.speed);
    VID.player.playVideo();
    VID.playing = true;
  }catch(e){}
}
document.addEventListener('DOMContentLoaded', () => { initVideos(); initVideo(); });
