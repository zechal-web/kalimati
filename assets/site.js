/* site chrome: one place that builds the header, nav, language switch and footer
   for each language section. Pages set window.SITE_LANG ('en' | 'de') before this loads. */
(function(){
  const LANG = window.SITE_LANG === 'de' ? 'de' : (window.SITE_LANG === 'en' ? 'en' : '');
  const P = LANG ? LANG + '/' : '';
  const NAV = {
    en: [['index.html','الرئيسية'],['plan.html','خطتي'],['progress.html','تقدمي'],
         ['achievements.html','إنجازاتي'],['topics.html','المواضيع'],['games.html','الألعاب'],['library.html','المكتبة'],
         ['listen.html','الاستماع'],['speak.html','التحدث'],['read.html','القراءة'],['words.html','المفردات'],
         ['grammar.html','القواعد'],['write.html','الكتابة'],['mywords.html','كلماتي'],['dict.html','القاموس'],
         ['pronounce.html','نطق الكلمات'],['chat.html','الشات'],['translate.html','الترجمة'],['settings.html','الإعدادات'],['howto.html','كيف أستخدم الموقع']],

    de: [['index.html','الرئيسية'],['plan.html','خطتي'],['progress.html','تقدمي'],['achievements.html','إنجازاتي'],
         ['words.html','الكلمات'],['topics.html','المواضيع'],['games.html','الألعاب'],['shadow.html','الترديد'],
         ['videos.html','فيديوهات'],['tests.html','الاختبارات'],['dict.html','القاموس'],['speak.html','التحدث'],
         ['pronounce.html','نطق الكلمات'],['mywords.html','كلماتي'],['chat.html','الشات'],['translate.html','الترجمة'],
         ['settings.html','الإعدادات'],['admin.html','الإدارة'],['howto.html','كيف أستخدم الموقع']]
  };
  const DEV = {
    en: 'قسم الإنجليزي: A1 لحد C1 — قاموس، نطق، ترديد، فيديوهات، وخطة يومية.',
    de: 'قسم الألماني: A1 و A2 (935 كلمة) — خطة، قاموس، نطق، ترديد، ألعاب، واختبارات.'
  };
  /* theme: the phone's setting at first, then whatever the person chose, kept between pages */
  const TKEY = 'accent_theme';
  function savedTheme(){ try{ const v = localStorage.getItem(TKEY); return (v === 'dark' || v === 'light') ? v : null; }catch(e){ return null; } }
  function paintThemeBtn(){
    const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const b = document.querySelector('.js-theme');
    if(b){
      b.textContent = t === 'dark' ? '☀' : '☾';
      b.setAttribute('aria-label', t === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي');
      b.setAttribute('title', t === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي');
    }
  }
  function applyTheme(t){
    document.documentElement.setAttribute('data-theme', t);
    paintThemeBtn();
  }
  applyTheme(savedTheme() || ((window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'));
  if(window.matchMedia){
    try{
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
        if(!savedTheme()) applyTheme(e.matches ? 'dark' : 'light');
      });
    }catch(err){}
  }

  const page = (location.pathname.split('/').pop() || 'index.html');
  /* about.html sits at the site root; resolve it against the real base so it works
     from a section folder too, and mark it so the link fixer leaves it alone */
  const ABOUT = (() => { try{ return new URL('about.html', document.baseURI).href; }catch(e){ return 'about.html'; } })();
  const other = LANG === 'en' ? 'de' : 'en';
  const has = (lang, f) => (NAV[lang] || []).some(([x]) => x === f);
  const switchTo = has(other, page) ? other + '/' + page : other + '/index.html';

  function hdr(){
    const brand = LANG ? P + 'index.html' : 'index.html';
    const items = (NAV[LANG] || []).map(([f, label]) =>
      `<a href="${P}${f}"${f === page ? ' class="active"' : ''}>${label}</a>`).join('') +
      `<a href="${ABOUT}" data-abs="1"${page === 'about.html' ? ' class="active"' : ''}>عن الموقع</a>`;
    const navHtml = '';
    const toEn = LANG === 'en' ? P + 'index.html' : (LANG === 'de' ? switchTo : 'en/index.html');
    const toDe = LANG === 'de' ? P + 'index.html' : (LANG === 'en' ? switchTo : 'de/index.html');
    const sw = `<span class="langsw" role="group" aria-label="اللغة">
      <a href="${toEn}" class="${LANG === 'en' ? 'on' : ''}">EN</a>
      <a href="${toDe}" class="${LANG === 'de' ? 'on' : ''}">DE</a></span>`;
    return `<div class="devbar"><div class="wrap in">
      <span>${DEV[LANG] || 'أكسنت — إنجليزي وألماني بالمصري.'}</span><a href="${ABOUT}" data-abs="1">اعرف أكتر ←</a></div></div>
    <header class="site"><div class="wrap bar">
      <button class="iconbtn js-menu" aria-label="القائمة" aria-expanded="false" aria-controls="drawer">☰</button>
      <a class="brand" href="${brand}"><span class="logo">أ</span> أكسنت</a>
      ${sw}
      <button class="iconbtn js-theme" aria-label="الوضع الليلي">☾</button>
    </div></header>
    <div class="backdrop" id="drawerback" hidden></div>
    <aside class="drawer" id="drawer" aria-hidden="true" aria-label="القائمة">
      <div class="dhead"><span class="logo">أ</span><b>أكسنت</b><button class="iconbtn js-menu-close" aria-label="إغلاق">✕</button></div>
      <nav class="dnav">${items}</nav>
    </aside>`;
  }
  function ftr(){
    const links = (NAV[LANG] || []).slice(0, 5).map(([f, label]) => `<a href="${P}${f}">${label}</a>`).join('') +
      `<a href="${ABOUT}" data-abs="1">عن الموقع</a>`;
    return `<footer class="site"><div class="wrap row">
      <div>© <span id="year" class="en">2026</span> <span class="en" style="font-weight:700">Ahmed Abdel Fattah</span> — كل الحقوق محفوظة.<br>
      <a class="en" href="https://wa.me/201228124879" target="_blank" rel="noopener" style="color:inherit">+20 122 812 4879</a> · <a href="https://wa.me/201228124879" target="_blank" rel="noopener">واتساب</a></div>
      <div class="fl">${links}</div></div></footer>`;
  }
  function drawerOpen(open){
    const d = document.getElementById('drawer'), b = document.getElementById('drawerback');
    const btn = document.querySelector('.js-menu');
    if(!d || !b) return;
    d.classList.toggle('open', open);
    d.setAttribute('aria-hidden', String(!open));
    b.hidden = !open;
    document.body.classList.toggle('lock', open);
    if(btn) btn.setAttribute('aria-expanded', String(open));
  }
  function paint(){
    const h = document.getElementById('hdr'); if(h) h.innerHTML = hdr();
    const mb = document.querySelector('.js-menu');
    if(mb) mb.onclick = () => drawerOpen(true);
    const cl = document.querySelector('.js-menu-close');
    if(cl) cl.onclick = () => drawerOpen(false);
    const bk = document.getElementById('drawerback');
    if(bk) bk.onclick = () => drawerOpen(false);
    document.querySelectorAll('#drawer a').forEach(a => a.onclick = () => drawerOpen(false));
    document.addEventListener('keydown', e => { if(e.key === 'Escape') drawerOpen(false); });
    paintThemeBtn();
    const th = document.querySelector('.js-theme');
    if(th) th.onclick = () => {
      const now = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const nx = now === 'dark' ? 'light' : 'dark';
      applyTheme(nx);
      try{ localStorage.setItem(TKEY, nx); }catch(e){}
    };
    const f = document.getElementById('ftr'); if(f) f.innerHTML = ftr();
    const y = document.getElementById('year'); if(y) y.textContent = new Date().getFullYear();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  window.SITE = {lang: LANG, prefix: P, nav: NAV[LANG] || [], switchTo};
})();
