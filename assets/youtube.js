/* يوتيوب — loop a section of any video with the official embed (no download, no audio extraction) */
const YT_KEY = 'k_yt';
const YTS = {player:null, ready:false, a:null, b:null, loop:false, rate:1, id:null, timer:null};
const YT_RATES = [0.5, 0.75, 1, 1.25, 1.5];

function ytTime(t){ t = Math.max(0, Math.floor(t||0)); return Math.floor(t/60) + ':' + String(t%60).padStart(2,'0'); }
function ytParse(raw){
  const s = String(raw || '').trim();
  if(/^[\w-]{11}$/.test(s)) return s;
  try{
    const u = new URL(s.startsWith('http') ? s : 'https://' + s);
    const host = u.hostname.replace(/^www\./, '');
    if(host === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if(/(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$/.test(host)){
      const v = u.searchParams.get('v');
      if(v) return v;
      const m = u.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{6,})/);
      if(m) return m[2];
    }
  }catch(e){}
  return null;
}
function ytApiReady(){
  if(window.YT && window.YT.Player) return Promise.resolve();
  return new Promise(res => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if(typeof prev === 'function') try{ prev(); }catch(e){} res(); };
    if(!document.querySelector('script[src*="youtube.com/iframe_api"]')){
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    }
  });
}
function ytApplyRate(){
  if(YTS.ready && YTS.player && YTS.player.setPlaybackRate){
    try{ YTS.player.setPlaybackRate(YTS.rate); }catch(e){}
  }
}
function ytPaint(){
  const loop = $('#ytloop'); if(loop) loop.textContent = YTS.loop ? 'لوب: شغال' : 'لوب: مقفول';
  if(loop) loop.classList.toggle('on', YTS.loop);
  const at = $('#ytatxt'); if(at) at.textContent = YTS.a == null ? '—' : ytTime(YTS.a);
  const bt = $('#ytbtxt'); if(bt) bt.textContent = YTS.b == null ? '—' : ytTime(YTS.b);
  const dt = $('#ytdtxt'); if(dt) dt.textContent = (YTS.a != null && YTS.b != null && YTS.b > YTS.a) ? ytTime(YTS.b - YTS.a) : '—';
  const sp = $('#ytspeed');
  if(sp){
    sp.innerHTML = YT_RATES.map(r => `<button class="chip ${YTS.rate===r?'on':''}" data-r="${r}">${r}×</button>`).join('');
    $$('button', sp).forEach(b => b.onclick = () => { YTS.rate = Number(b.dataset.r); ytApplyRate(); ytPaint(); });
  }
}
function ytTick(){
  if(!YTS.loop || YTS.a == null || YTS.b == null || !YTS.ready || !YTS.player || !YTS.player.getCurrentTime) return;
  let t = 0;
  try{ t = YTS.player.getCurrentTime(); }catch(e){ return; }
  if(t >= YTS.b - 0.15 || t < YTS.a - 2){ try{ YTS.player.seekTo(YTS.a, true); }catch(e){} }
}
async function ytLoad(raw){
  const id = ytParse(raw);
  const msg = $('#ytmsg');
  if(!id){ if(msg) msg.textContent = 'اللينك ده مش واضح. جرب تلصق لينك فيديو يوتيوب كامل.'; return; }
  if(msg) msg.textContent = 'بيجهّز المشغل…';
  $('#ytwrap').hidden = false; $('#ytpanel').hidden = false;
  LS.set(YT_KEY, {url: String(raw).trim()});
  await ytApiReady();
  if(YTS.player && YTS.player.loadVideoById){
    YTS.player.loadVideoById(id);
  }else{
    YTS.player = new YT.Player('ytframe', {
      videoId: id,
      playerVars: {rel:0, playsinline:1, modestbranding:1, origin: location.origin},
      events: {
        onReady: () => { YTS.ready = true; ytApplyRate(); if(msg) msg.textContent = 'المشغل جاهز. شغّل، وحدد البداية والنهاية.'; },
        onStateChange: e => { if(e.data === 1 && YTS.loop && YTS.a != null){ try{ if(YTS.player.getCurrentTime() < YTS.a - 1) YTS.player.seekTo(YTS.a, true); }catch(err){} } }
      }
    });
  }
  YTS.id = id; YTS.a = null; YTS.b = null; YTS.loop = false;
  if(!YTS.timer) YTS.timer = setInterval(ytTick, 200);
  ytPaint();
}
function ytNow(){ try{ return YTS.ready && YTS.player ? YTS.player.getCurrentTime() : 0; }catch(e){ return 0; } }
function initYoutube(){
  if(!$('#yturl')) return;
  const saved = LS.get(YT_KEY, null);
  if(saved && saved.url) $('#yturl').value = saved.url;
  $('#ytgo').onclick = () => ytLoad($('#yturl').value);
  $('#yturl').addEventListener('keydown', e => { if(e.key === 'Enter') ytLoad($('#yturl').value); });
  $('#yta').onclick = () => { YTS.a = ytNow(); if(YTS.b != null && YTS.b <= YTS.a) YTS.b = null; ytPaint(); };
  $('#ytb').onclick = () => { const t = ytNow(); if(YTS.a != null && t <= YTS.a + 0.4){ const m = $('#ytmsg'); if(m) m.textContent = 'النهاية لازم تكون بعد البداية بشوية.'; return; } YTS.b = t; ytPaint(); };
  $('#ytloop').onclick = () => { YTS.loop = !YTS.loop; if(YTS.loop && YTS.a != null && YTS.b == null) YTS.b = YTS.a + 5; ytPaint(); };
  $('#ytfroma').onclick = () => { if(YTS.ready && YTS.a != null){ try{ YTS.player.seekTo(YTS.a, true); YTS.player.playVideo(); }catch(e){} } };
  $('#ytclear').onclick = () => { YTS.a = null; YTS.b = null; YTS.loop = false; ytPaint(); };
  ytPaint();
}
document.addEventListener('DOMContentLoaded', initYoutube);
