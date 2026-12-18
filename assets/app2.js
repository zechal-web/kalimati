/* English practice app: shared pages for the sections in the menu.
   Each page sets <body data-page="..."> and calls ACC pages from here.
   Storage is per profile through window.ACC (see profiles.js). */
(function(){
  const A2 = {};
  const q = s => document.querySelector(s);
  const qa = s => [...document.querySelectorAll(s)];
  const AR = n => String(n == null ? 0 : n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let WORDS = {en: null, de: null}, DATA = null;
  const EN_LEVELS = ['a1','a2','b1','b2','c1'];
  const DE_LEVELS = ['de-a1','de-a2'];
  function normalise(list, lang, level){
    return list.map(w => ({
      lang, level,
      w: w.w, ipa: w.ipa || '', ar: w.ar || '', slug: w.slug,
      art: w.art || '', pl: w.pl || '',
      ex: (w.ex || []).map(e => ({src: e.en || e.de || '', ar: e.ar || ''})),
      audio: lang === 'de' ? 'audio/' + level + '/' + w.slug : ''
    }));
  }
  async function loadLang(lang){
    if(WORDS[lang]) return WORDS[lang];
    const levels = lang === 'de' ? DE_LEVELS : EN_LEVELS;
    const sets = await Promise.all(levels.map(l => fetch('data/' + l + '.json').then(r => r.json()).catch(() => [])));
    const out = [];
    sets.forEach((arr, i) => out.push(...normalise(arr, lang, levels[i])));
    WORDS[lang] = out;
    return out;
  }
  async function words(lang){
    lang = lang || (window.SITE_LANG === 'de' ? 'de' : 'en');
    return loadLang(lang);
  }
  function say(text, lang){
    try{
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang || 'en-US'; u.rate = 0.92;
      speechSynthesis.speak(u);
    }catch(e){}
  }
  A2.say = say;
  A2.normAr = normAr;

  /* pages sit in en/ or de/ but declare <base href="../"> for the shared assets, so a
     plain href="plan.html" would point at the site root and 404. Prefix every in-page
     link with the section, and keep doing it as content renders. */
  function fixLinks(root){
    const pfx = window.SITE_PREFIX || '';
    if(!pfx) return;
    (root || document).querySelectorAll('a[href]').forEach(a => {
      const h = a.getAttribute('href');
      if(!h || a.hasAttribute('data-abs') || /^(https?:|mailto:|tel:|#|\/)/.test(h) || h.indexOf(pfx) === 0) return;
      a.setAttribute('href', pfx + h);
    });
  }
  A2.fixLinks = fixLinks;
  function watchLinks(){
    fixLinks(document);
    try{
      new MutationObserver(muts => {
        for(const m of muts){
          if(m.type === 'childList' && m.addedNodes.length){ fixLinks(document); return; }
        }
      }).observe(document.body, {childList:true, subtree:true});
    }catch(e){}
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchLinks);
  else watchLinks();

  /* ---------- dictionary ---------- */
  /* search the whole set: the word, its meaning, and inside the example sentences */
  /* Arabic is written several ways for the same word: أ إ آ ا, ة ه, ى ي, plus the
     little diacritics and the tatweel stretch. People type it plain, so we flatten
     both sides before comparing, and a part of a word still finds the whole one. */
  function normAr(v){
    return String(v == null ? '' : v)
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .toLowerCase().trim();
  }
  function findWords(list, term, limit){
    const t = String(term || '').trim().toLowerCase();
    if(!t) return [];
    const ta = normAr(term);
    const exact = [], starts = [], meaning = [], inside = [];
    for(const w of list){
      const lw = w.w.toLowerCase();
      const wa = normAr(w.ar);
      if(lw === t) exact.push(w);
      else if(lw.startsWith(t)) starts.push(w);
      else if(wa === ta || wa.includes(ta)) meaning.push(w);
      else if((w.ex || []).some(e => (e.src || '').toLowerCase().includes(t) || normAr(e.ar).includes(ta))) inside.push(w);
    }
    return exact.concat(starts, meaning, inside).slice(0, limit || 12);
  }
  function wordCard(w, opts){
    const ex = (w.ex || []).slice(0, 2).map((e, i) => `<li><span class="en">${esc(e.src)}</span><span class="ar">${esc(e.ar)}</span></li>`).join('');
    const head = w.art ? (w.art + ' ' + w.w) : w.w;
    /* the card stays one line high by default: word, phonetic, meaning, sound.
       the sentences and the save button are one tap away behind the + */
    return `<div class="wcard">
      <div class="whead">
        <button class="wplay" data-say="${esc(w.w)}" data-audio="${esc(w.audio || '')}" data-lang="${esc(w.lang)}" aria-label="نطق">🔊</button>
        <div class="wmain"><div class="wtitle en">${esc(head)}</div>
          <div class="wmeta"><span class="en">${esc(w.ipa || '')}</span><span class="lv">${esc((w.lang === 'de' ? 'DE ' : '') + (w.level || '').replace('de-','').toUpperCase())}</span></div></div>
        <button class="wexp" aria-label="أمثلة" aria-expanded="false">＋</button>
      </div>
      <div class="wmean">${esc(w.ar || '')}</div>
      <div class="wmore" hidden>
        ${ex ? `<ul class="wex">${ex}</ul>` : '<p class="muted small" style="margin:8px 0 0">مفيش أمثلة للكلمة دي.</p>'}
        ${w.pl ? `<p class="muted small" style="margin:6px 0 0">الجمع: ${esc(w.pl)}</p>` : ''}
        ${opts && opts.save === false ? '' : `<button class="btn ghost small" style="margin-top:8px" data-save="${esc(w.slug)}" data-lang="${esc(w.lang)}">احفظ الكلمة</button>`}
      </div>
    </div>`;
  }
  function bindWords(root){
    qa('button[data-say]').forEach(b => b.onclick = () => playWord(b));
    (root || document).querySelectorAll('.wexp').forEach(b => b.onclick = () => {
      const card = b.closest('.wcard'); const more = card && card.querySelector('.wmore');
      if(!more) return;
      more.hidden = !more.hidden;
      b.setAttribute('aria-expanded', String(!more.hidden));
      b.textContent = more.hidden ? '＋' : '−';
    });
    qa('button[data-save]').forEach(b => b.onclick = async () => {
      const list = await words(b.dataset.lang || undefined);
      const w = list.find(x => x.slug === b.dataset.save); if(!w) return;
      const saved = ACC.get('saved', []) || [];
      if(!saved.some(x => x.slug === w.slug && x.lang === w.lang)){ saved.push({slug: w.slug, w: w.w, ar: w.ar, ipa: w.ipa, level: w.level, lang: w.lang}); ACC.set('saved', saved); ACC.addXp(5); }
      b.textContent = '✓';
      if(root) paintStrip();
    });
  }

  /* ---------- profile strip ---------- */
  function paintStrip(){
    const box = q('#strip'); if(!box) return;
    const me = ACC.current();
    const xp = ACC.get('xp', 0) || 0, st = ACC.streak();
    const saved = (ACC.get('saved', []) || []).length;
    box.innerHTML = `<div class="pcard">
      <div class="pname">${me ? esc(me) : 'زائر'}</div>
      <div class="pstats"><span><b>${AR(xp)}</b> XP</span><span><b>${AR(st)}</b> يوم متواصل</span><span><b>${AR(saved)}</b> كلمة محفوظة</span></div>
      ${me ? '' : '<a class="btn small primary" href="howto.html#profile">اعمل ملف باسم وكلمة سر</a>'}
    </div>`;
  }

  /* ---------- pages ---------- */
  const dictChips = () =>
    `<div class="chips" id="dictlang"><button class="chip ${IS_DE ? '' : 'on'}" data-l="en">إنجليزي</button><button class="chip ${IS_DE ? 'on' : ''}" data-l="de">ألماني</button></div>`;
  const PAGES = {
    home(){
      return `<section class="hero2">
        <h1>${IS_DE ? 'اتكلم ألماني بجد' : 'اتكلم إنجليزي بجد'}</h1>
        <p class="muted">دوّر على أي كلمة، اسمع نطقها، واحفظها في كلماتك. كل حاجة بالعربي وبالمصري.</p>
        ${dictChips()}
        <form class="dictbox" id="dictform">
          <input id="dictq" type="search" placeholder="${IS_DE ? 'اكتب كلمة ألماني أو معناها بالمصري' : 'اكتب كلمة إنجليزي أو معناها بالمصري'}" autocomplete="off" aria-label="بحث في القاموس">
          <button class="btn primary" type="submit">دوّر</button>
        </form>
        <div class="dictout" id="dictout"></div>
        <div class="credit">البحث هنا في قاموسنا على جهازك. الترجمة الحية (اختيارية) من <a href="https://mymemory.translated.net/" target="_blank" rel="noopener">MyMemory</a>.</div>
        <a class="wabtn" href="https://wa.me/201228124879" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.5 15.2L2 22l4.9-1.4A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20zm4.5-5.9c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.7 1-.3.2-.5.1a6.5 6.5 0 0 1-1.9-1.2 7.3 7.3 0 0 1-1.3-1.7c-.1-.2 0-.4.1-.5l.4-.5c.1-.2.2-.3.3-.5s0-.3 0-.4-.5-1.3-.7-1.8-.4-.4-.5-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c.6.3 1.1.4 1.5.5a3.5 3.5 0 0 0 1.6.1 2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.2-.5-.3z"/></svg> كلّمنا على واتساب</a>
      </section>
      <div class="qgrid">
        <a class="qcard" href="speak.html"><b>اتكلم</b><span>سجّل صوتك وقارنه بالأصل</span></a>
        <a class="qcard" href="plan.html"><b>خطتي الأسبوعية</b><span>٧ أيام بمهام صغيرة</span></a>
        <a class="qcard" href="dict.html"><b>القاموس</b><span>${IS_DE ? '٩٣٥ كلمة بالمصري' : '٤٧١٣ كلمة بالمصري'}</span></a>
        <a class="qcard" href="videos.html"><b>فيديوهات</b><span>جملة جملة بترجمة</span></a>
      </div>
      <div id="homeplan"></div>`;
    },
    dict(){
      return `<h1 class="pgh">القاموس</h1>
        ${dictChips()}
        <form class="dictbox" id="dictform"><input id="dictq" type="search" placeholder="${IS_DE ? 'كلمة ألماني أو معناها' : 'كلمة إنجليزي أو معناها'}" autocomplete="off" aria-label="بحث"><button class="btn primary" type="submit">دوّر</button></form>
        <div class="dictout" id="dictout"></div>
        <div class="credit">الترجمة الآلية من <a href="https://mymemory.translated.net/" target="_blank" rel="noopener">MyMemory</a></div>`;
    },
    translate(){
      return `<h1 class="pgh">الترجمة</h1>
        <p class="muted">اكتب كلمة أو جملة. لو عندنا في القاموس هتلاقيها بالمعنى والأمثلة والصوت، ولو مش عندنا بتتترجم لايف.</p>
        <div class="trbox">
          <textarea id="trin" rows="4" placeholder="اكتب هنا…"></textarea>
          <p class="muted small" style="margin:6px 2px 0">لو الكلمة أو الجملة مش في قاموسنا، الترجمة الحية بتبعث النص لخدمة MyMemory على الإنترنت. متلصقش فيها حاجة خاصة — أسماء، أرقام، كلام شخصي.</p>
          <div class="trrow"><button class="chip on" id="tren">${IS_DE ? 'ألماني ← عربي' : 'إنجليزي ← عربي'}</button><button class="chip" id="trar">${IS_DE ? 'عربي ← ألماني' : 'عربي ← إنجليزي'}</button></div>
          <button class="btn primary" id="trgo" style="width:100%">ترجم</button>
        </div>
        <div id="trdict"></div>
        <div id="trout"></div>`;
    },
    mywords(){
      return `<h1 class="pgh">كلماتي</h1><p class="muted">الكلمات اللي حفظتها من القاموس أو من الدروس.</p><div id="myout"></div>`;
    },
    progress(){
      return `<h1 class="pgh">تقدمي</h1><div id="progout"></div>`;
    },
    achievements(){
      return `<h1 class="pgh">إنجازاتي</h1><div id="achout"></div>`;
    },
    pronounce(){
      return `<h1 class="pgh">نطق الكلمات</h1>
        <p class="muted">اسمع الكلمة، كررها، وسجّل نفسك وسمع الفرق.</p>
        <div class="pbox"><div class="pword" id="pword">—</div>
          <div class="pctl"><button class="btn ghost" id="pnext">كلمة تانية</button><button class="btn ghost" id="psay">اسمع</button></div>
          <div class="recwrap" id="recwrap"></div></div>`;
    },
    speak(){
      return `<h1 class="pgh">التحدث</h1>
        <p class="muted">جملة واحدة في المرة: اسمع الأصل، سجّل، وسمع الاتنين ورا بعض.</p>
        <div class="chips" id="splevel"><button class="chip on" data-l="">الكل</button>${(IS_DE ? ['A1','A2'] : ['A1','A2','B1','B2','C1']).map(l => `<button class="chip" data-l="${l}">${l}</button>`).join('')}</div>
        <div class="pbox">
          <div class="sen en" id="sen">—</div><div class="senar" id="senar"></div>
          <div class="pctl"><button class="btn ghost" id="snext">جملة تانية</button><button class="btn ghost" id="sorig">اسمع الأصل</button></div>
          <div class="recwrap" id="recwrap"></div>
        </div>`;
    },
    write(){
      return `<h1 class="pgh">الكتابة</h1><p class="muted">اكتب ٥ جمل كل يوم عن الموضوع اللي قدامك. الكلام بيتحفظ في ملفك.</p>
        <div class="card"><div class="prompt" id="prompt">—</div><button class="btn ghost small" id="newprompt">موضوع تاني</button>
        <textarea id="wtext" rows="8" placeholder="${IS_DE ? 'اكتب هنا بالألماني…' : 'اكتب هنا بالإنجليزي…'}"></textarea>
        <div class="wrow"><span class="muted small" id="wcount">٠ كلمة</span><button class="btn primary small" id="wsave">احفظ</button></div></div>
        <div id="wlist"></div>`;
    },
    read(){
      return `<h1 class="pgh">القراءة</h1><p class="muted">نصوص قصيرة بمستوياتها. اقرا، وبعدين اسمعها بصوت المتصفح.</p><div id="readout"></div>`;
    },
    grammar(){
      return `<h1 class="pgh">القواعد</h1><div id="grout"></div>`;
    },
    listen(){
      return `<h1 class="pgh">الاستماع</h1>
        <div class="qgrid">
          <a class="qcard" href="podcast.html"><b>البودكاست</b><span>حلقات بالمستوى</span></a>
          <a class="qcard" href="videos.html"><b>فيديوهات</b><span>بترجمة وتوقيتات</span></a>
          <a class="qcard" href="shadow.html"><b>الترديد</b><span>جملة جملة</span></a>
          <a class="qcard" href="street.html"><b>الشارع</b><span>جمل من الحياة</span></a>
        </div>`;
    },
    library(){
      return `<h1 class="pgh">المكتبة</h1>
        <div class="qgrid">
          <a class="qcard" href="words.html"><b>الكلمات</b><span>٤٧١٣ كلمة بالمستويات</span></a>
          <a class="qcard" href="read.html"><b>القراءة</b><span>نصوص قصيرة</span></a>
          <a class="qcard" href="videos.html"><b>فيديوهات</b><span>جملة جملة</span></a>
          <a class="qcard" href="podcast.html"><b>البودكاست</b><span>حلقات</span></a>
          <a class="qcard" href="street.html"><b>الشارع</b><span>جمل يومية</span></a>
          <a class="qcard" href="tests.html"><b>الاختبارات</b><span>اختبار مستوى</span></a>
        </div>`;
    },
    plan(){
      return `<h1 class="pgh">خطتي</h1>
        <p class="muted">اختار مستواك، والمستوى اللي عايز توصله، والمدة. هنعملك خطة يوم بيوم لحد التاريخ اللي تحدده.</p>
        <div class="card" id="planset">
          <div class="frow"><label>مستواك دلوقتي</label><select id="pl_from"></select></div>
          <div class="frow"><label>المستوى اللي عايزه</label><select id="pl_to"></select></div>
          <div class="frow"><label>المدة</label><div class="frow2"><input id="pl_num" type="number" min="1" value="3" inputmode="numeric"><select id="pl_unit"><option value="m">شهر</option><option value="d">يوم</option></select></div></div>
          <button class="btn primary" id="pl_make" style="width:100%;margin-top:10px">اعمل الخطة</button>
          <div id="pl_warn"></div>
        </div>
        <div id="planout"></div>`;
    },
    settings(){
      return `<h1 class="pgh">الإعدادات</h1><div id="setout"></div>`;
    },
    howto(){
      return `<h1 class="pgh">كيف أستخدم الموقع</h1>
        <div class="card"><h3>ابدأ بملف</h3><p>اعمل ملف باسمك وكلمة سر من <a href="howto.html#profile">هنا</a>، وكل تقدمك بيتحفظ في الملف ده لوحده.</p>
        <h3>كل يوم</h3><p>كلمة جديدة من القاموس، جملة تسمعها وتكررها، وخمس جمل كتابة. ١٥ دقيقة كفاية.</p>
        <h3>الاستماع والتحدث</h3><p>الفيديوهات بتتشغل جملة جملة. في صفحة التحدث تسجّل صوتك وتسمع الأصل وصوتك ورا بعض.</p>
        <h3 id="profile">ملفات وكلمة سر</h3><p class="warn">${ACC.NOTE}</p>
        <div id="profiles"></div></div>`;
    }
  };

  /* ---------- page init ---------- */
  async function boot(){
    const page = document.body.dataset.page || 'home';
    const host = q('#page');
    if(host && PAGES[page]) host.innerHTML = PAGES[page]();
    paintStrip();
    if(page === 'home' || page === 'dict') initDict();
    if(page === 'home') homePlan();
    if(page === 'translate') initTranslate();
    if(page === 'mywords') await initMyWords();
    if(page === 'progress') await initProgress();
    if(page === 'achievements') await initAch();
    if(page === 'pronounce') await initPronounce();
    if(page === 'speak') await initSpeak();
    if(page === 'write') initWrite();
    if(page === 'read') await initRead();
    if(page === 'grammar') initGrammar();
    if(page === 'plan') initPlan();
    if(page === 'howto') initProfiles();
    if(page === 'settings') initSettings();
  }

  function homePlan(){
    const host = q('#homeplan'); if(!host) return;
    const st = planState();
    if(!st){ host.innerHTML = `<a class="qcard wide" href="plan.html"><b>لسه مفيش خطة</b><span>اختار مستواك واللي عايز توصله، وهنعملك خطة يوم بيوم</span></a>`; return; }
    const start = new Date(st.p.cfg.start || Date.now());
    const day = Math.min(st.p.tasks.length, Math.floor((Date.now() - start.getTime()) / 86400000) + 1);
    const t = st.p.tasks[day - 1] || st.p.tasks[0];
    const done = new Set(st.done || []).size;
    host.innerHTML = `<div class="card homeplan">
      <div class="hphead"><b>خطتي: ${st.p.cfg.from} ← ${st.p.cfg.to}</b><span>${AR(done)} / ${AR(st.p.tasks.length)} يوم</span></div>
      <div class="planbar"><i style="width:${(done / st.p.tasks.length * 100).toFixed(1)}%"></i></div>
      <div class="hptoday"><b>النهاردة — يوم ${AR(day)}</b><ul>${(t.items || []).map(i => `<li>${esc(i.label)}</li>`).join('')}</ul></div>
      <a class="btn ghost small" href="plan.html" style="width:100%;margin-top:8px">افتح الخطة</a>
    </div>`;
  }

  function initDict(){
    const f = q('#dictform'), i = q('#dictq'), out = q('#dictout');
    if(!f) return;
    const langBox = q('#dictlang');
    let lang = window.SITE_LANG === 'de' ? 'de' : 'en';
    if(langBox){
      qa('#dictlang .chip').forEach(b => b.onclick = () => {
        lang = b.dataset.l;
        qa('#dictlang .chip').forEach(x => x.classList.toggle('on', x === b));
        i.value = '';
        out.innerHTML = '';
        words(lang).then(list => { out.innerHTML = `<p class="muted small">${AR(list.length)} كلمة في القاموس ${lang === 'de' ? 'الألماني' : 'الإنجليزي'} — اكتب كلمة، أو معناها بالمصري، أو جزء من جملة.</p>`; });
      });
    }
    async function run(){
      const list = await words(lang);
      const term = (i.value || '').trim();
      if(!term){
        out.innerHTML = `<p class="muted small">${AR(list.length)} كلمة في القاموس ${lang === 'de' ? 'الألماني' : 'الإنجليزي'}. اكتب كلمة أو جملة — اللي مش عندنا بيتترجم.</p>`;
        return;
      }
      const res = findWords(list, term, 10);
      ACC.touch();
      if(res.length){
        out.innerHTML = `<p class="muted small">${AR(res.length)} نتيجة في القاموس</p>` + res.map(w => wordCard(w)).join('');
        bindWords(out);
        return;
      }
      /* مش في القاموس: مفيش نتيجة فاضية أبدًا — بنترجم في نفس الصندوق */
      const isAr = /[\u0600-\u06FF]/.test(term);
      const pair = isAr ? ('ar|' + lang) : (lang + '|ar');
      out.innerHTML = `<p class="muted small">مش في قاموسنا — بيترجم…</p>`;
      try{
        const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(term) + '&langpair=' + pair);
        const j = await r.json();
        let t = j && j.responseData && j.responseData.translatedText;
        if(t) t = String(t).normalize('NFKC');
        if(!t || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t)) throw new Error(/MYMEMORY WARNING/i.test(t) ? 'quota' : 'empty');
        out.innerHTML = `<div class="trsec livebox"><span class="tagtag">مش في قاموسنا — ترجمة حية من MyMemory</span>
          <div class="trres">${esc(t)}</div>
          <div class="pctl"><button class="btn ghost small" id="dsay">اسمع</button></div>
          <div class="credit">جاية من خدمة خارجية وممكن تكون غلط. الكلمات اللي عندنا في القاموس معاها أمثلة وصوت، فهي أدق.</div></div>`;
        const b2 = q('#dsay');
        if(b2) b2.onclick = () => say(t, isAr ? (lang === 'de' ? 'de-DE' : 'en-US') : 'ar');
        ACC.addXp(1);
      }catch(e){
        const why = e.message === 'quota'
          ? 'خدمة الترجمة وصلت حد الاستخدام المجاني للنهاردة.'
          : 'خدمة الترجمة مش ردّت دلوقتي.';
        out.innerHTML = `<div class="trsec"><p class="muted">«${esc(term)}» مش في قاموسنا، و${why} جرّب كلمة تانية، أو جرّب بعد شوية.</p></div>`;
      }
    }
    f.onsubmit = e => { e.preventDefault(); run(); };
    words(lang).then(list => {
      if(!i.value) out.innerHTML = `<p class="muted small">${AR(list.length)} كلمة في القاموس ${lang === 'de' ? 'الألماني' : 'الإنجليزي'} — اكتب كلمة، أو معناها بالمصري، أو جزء من جملة.</p>`;
    });
  }

  async function initTranslate(){
    let dir = L1;
    const inp = q('#trin'), out = q('#trout'), dbox = q('#trdict');
    q('#tren').onclick = () => { dir = L1; q('#tren').classList.add('on'); q('#trar').classList.remove('on'); };
    q('#trar').onclick = () => { dir = 'ar'; q('#trar').classList.add('on'); q('#tren').classList.remove('on'); };

    /* one press, like the big engines: the dictionary answers on this device when it
       has the word; only when it does not do we go out to MyMemory, and we say so. */
    q('#trgo').onclick = async () => {
      const txt = (inp.value || '').trim();
      out.innerHTML = ''; dbox.innerHTML = '';
      if(!txt){ dbox.innerHTML = '<p class="muted">اكتب حاجة الأول.</p>'; return; }
      const srcLang = dir === L1 ? L1 : 'ar';
      const own = await words(srcLang === 'ar' ? L1 : srcLang);
      const hit = findWords(own, txt, 4);
      if(hit.length){
        dbox.innerHTML = `<div class="trsec"><span class="tagtag">من القاموس — على جهازك، من غير أي إرسال</span>` + hit.map(w => wordCard(w)).join('') + '</div>';
        bindWords(dbox);
        ACC.addXp(1);
        return;
      }
      const pair = dir === L1 ? L1 + '|ar' : 'ar|' + L1;
      out.innerHTML = `<div class="trsec livebox"><p class="muted small">مش في القاموس — بيترجم لايف…</p></div>`;
      try{
        const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(txt) + '&langpair=' + pair);
        const j = await r.json();
        let t = j && j.responseData && j.responseData.translatedText;
        if(t) t = String(t).normalize('NFKC');
        if(!t) throw new Error('empty');
        out.innerHTML = `<div class="trsec livebox"><span class="tagtag">ترجمة حية من MyMemory — النص اتفضل برّه</span>
          <div class="trres">${esc(t)}</div>
          <div class="pctl"><button class="btn ghost small" id="trsay">اسمع</button></div>
          <div class="credit">مش من قاموسنا، وممكن تكون غلط. لو الكلمة عندنا في القاموس فهي أدق.</div></div>`;
        const b2 = q('#trsay');
        if(b2) b2.onclick = () => say(t, dir === 'ar' ? (L1 === 'de' ? 'de-DE' : 'en-US') : 'ar');
        ACC.addXp(2);
      }catch(e){
        out.innerHTML = '<div class="trsec"><p class="muted">مش في القاموس، والخدمة مش ردّت دلوقتي. جرّب تاني بعد شوية.</p></div>';
      }
    };
  }

  /* words move between phones as one file: export writes it, import reads it back.
     Nothing leaves the device — the file is the user's own. */
  function mywordsTools(){
    return `<div class="card" style="margin-bottom:12px"><h3 style="margin-top:0">كلماتك على جهاز تاني</h3>
      <p class="muted small" style="margin:0 0 8px">نزّل ملف بكلماتك واحفظه، وفي الجهاز الجديد افتح الصفحة دي واستورد الملف. الملف بيتحفظ على جهازك إنت، ومش بيتبعت لأي مكان.</p>
      <div class="pctl">
        <button class="btn ghost small" id="wexport">نزّل كلماتي</button>
        <button class="btn ghost small" id="wimport">استورد ملف</button>
        <input type="file" id="wfile" accept="application/json,.json" hidden>
      </div>
      <p class="muted small" id="wmsg"></p></div>`;
  }
  function bindMywordsTools(){
    const ex = q('#wexport'), im = q('#wimport'), fi = q('#wfile'), msg = q('#wmsg');
    if(ex) ex.onclick = () => {
      const saved = ACC.get('saved', []) || [];
      if(!saved.length){ if(msg) msg.textContent = 'لسه مفيش كلمات تحفظها.'; return; }
      const blob = new Blob([JSON.stringify({kind:'accent-words', version:1, at:new Date().toISOString(), words:saved}, null, 2)], {type:'application/json'});
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'accent-words-' + new Date().toISOString().slice(0,10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      if(msg) msg.textContent = 'نزل الملف فيه ' + AR(saved.length) + ' كلمة.';
    };
    if(im) im.onclick = () => { if(fi) fi.click(); };
    if(fi) fi.onchange = () => {
      const f = fi.files && fi.files[0]; if(!f) return;
      const r = new FileReader();
      r.onload = () => {
        try{
          const j = JSON.parse(String(r.result || '{}'));
          const incoming = Array.isArray(j) ? j : (j.words || []);
          if(!incoming.length) throw new Error('empty');
          const saved = ACC.get('saved', []) || [];
          let added = 0;
          incoming.forEach(w => {
            if(w && w.slug && !saved.some(x => x.slug === w.slug && x.lang === w.lang)){ saved.push(w); added++; }
          });
          ACC.set('saved', saved);
          if(msg) msg.textContent = 'اتضاف ' + AR(added) + ' كلمة. عندك دلوقتي ' + AR(saved.length) + '.';
          initMyWords();
          paintStrip();
        }catch(e){ if(msg) msg.textContent = 'الملف مش مفهوم. لازم يكون الملف اللي نزلته من هنا.'; }
      };
      r.readAsText(f);
      fi.value = '';
    };
  }

  async function initMyWords(){
    const out = q('#myout');
    const saved = ACC.get('saved', []) || [];
    if(!saved.length){ out.innerHTML = mywordsTools() + '<p class="muted">لسه مفيش كلمات. افتح <a href="dict.html">القاموس</a> واضغط ＋ على أي كلمة.</p>'; bindMywordsTools(); return; }
    out.innerHTML = mywordsTools() + saved.map(w => `<div class="wcard"><div class="whead"><button class="wplay" data-say="${esc(w.w)}" data-audio="${esc(w.lang === 'de' ? 'audio/' + (w.level||'') + '/' + w.slug : '')}" data-lang="${esc(w.lang || 'en')}">🔊</button>
      <div class="wmain"><div class="wtitle en">${esc(w.w)}</div><div class="wmeta"><span class="en">${esc(w.ipa||'')}</span><span class="lv">${esc(w.level||'')}</span></div></div>
      <button class="wsave" data-del="${esc(w.slug)}">✕</button></div><div class="wmean">${esc(w.ar||'')}</div></div>`).join('');
    bindWords(out);
    bindMywordsTools();
    qa('button[data-del]').forEach(b => b.onclick = () => {
      const rest = (ACC.get('saved', []) || []).filter(x => x.slug !== b.dataset.del);
      ACC.set('saved', rest); initMyWords(); paintStrip();
    });
  }

  async function initProgress(){
    const planSt = planState();
    const out = q('#progout');
    const xp = ACC.get('xp', 0) || 0, st = ACC.streak();
    const saved = (ACC.get('saved', []) || []).length;
    const writes = (ACC.get('writes', []) || []).length;
    const read = (ACC.get('read', []) || []).length;
    const tasks = (ACC.get('tasks', []) || []).length;
    const rows = [['XP', xp], ['أيام متواصلة', st], ['كلمات محفوظة', saved], ['جمل مكتوبة', writes], ['نصوص مقروءة', read], ['مهام خلصتها', tasks]];
    let planHtml = '';
    if(planSt){
      const done = (planSt.done || []).length, total = planSt.p.tasks.length;
      const start = new Date(planSt.p.cfg.start || Date.now());
      const day = Math.min(total, Math.floor((Date.now() - start.getTime()) / 86400000) + 1);
      planHtml = `<div class="card" style="margin-bottom:12px"><h3 style="margin-top:0">خطتي</h3>
        <p class="muted small">${planSt.p.cfg.from} ← ${planSt.p.cfg.to} · النهاردة يوم ${AR(day)} من ${AR(total)} · ${AR(done)} يوم خلصت</p>
        <div class="planbar"><i style="width:${(done/total*100).toFixed(1)}%"></i></div></div>`;
    }
    out.innerHTML = `<div class="statgrid">${rows.map(([k,v]) => `<div class="stat"><b>${AR(v)}</b><span>${k}</span></div>`).join('')}</div>
      ${planHtml}
      <div class="card"><h3>آخر حاجة عملتها</h3><p class="muted">${esc(ACC.get('last', 'لسه مفيش نشاط') || '')}</p></div>`;
  }

  async function initAch(){
    const xp = ACC.get('xp', 0) || 0, st = ACC.streak();
    const saved = (ACC.get('saved', []) || []).length;
    const writes = (ACC.get('writes', []) || []).length;
    const planDone = ((ACC.get('plan', null) || {}).done || []).length;
    const readN = (ACC.get('read', []) || []).length;
    const list = [
      ['أول خطوة', xp >= 10, '١٠ XP'],
      ['مثابر', xp >= 200, '٢٠٠ XP'],
      ['مش بتنسى', st >= 3, '٣ أيام ورا بعض'],
      ['أسبوع كامل', st >= 7, '٧ أيام ورا بعض'],
      ['جامع كلمات', saved >= 10, '١٠ كلمات محفوظة'],
      ['قاموس صغير', saved >= 50, '٥٠ كلمة محفوظة'],
      ['كاتب', writes >= 5, '٥ جمل مكتوبة'],
      ['قاري', readN >= 5, '٥ نصوص مقروءة'],
      ['ملتزم بالخطة', planDone >= 7, '٧ أيام من خطتك'],
      ['نص الخطة', planDone >= 15, '١٥ يوم من خطتك']
    ];
    q('#achout').innerHTML = `<div class="achgrid">${list.map(([n, ok, d]) => `<div class="ach ${ok?'on':''}"><b>${n}</b><span>${d}</span><i>${ok?'✓':'—'}</i></div>`).join('')}</div>`;
  }

  async function initPronounce(){
    const list = await words();
    const pick = () => list[Math.floor(Math.random() * list.length)];
    let cur = pick();
    const paint = () => { q('#pword').textContent = cur.w; q('#pword').dataset.ipa = cur.ipa || ''; q('#recwrap').innerHTML = ''; recorder(q('#recwrap'), cur.w); };
    q('#psay').onclick = () => say(cur.w);
    q('#pnext').onclick = () => { cur = pick(); paint(); };
    paint();
  }

  async function initSpeak(){
    const list = await words();
    let level = '';
    let pool = list.filter(w => (w.ex || []).length);
    const withEx = () => pool;
    qa('#splevel .chip').forEach(b => b.onclick = () => {
      level = b.dataset.l;
      qa('#splevel .chip').forEach(x => x.classList.toggle('on', x === b));
      pool = list.filter(w => (w.ex || []).length && (!level || String(w.level || '').toUpperCase() === level));
      if(!pool.length){ pool = list.filter(w => (w.ex || []).length); }
      cur = pool[Math.floor(Math.random() * pool.length)]; idx = 0; paint();
    });
    let cur = pool[Math.floor(Math.random() * pool.length)];
    let idx = 0;
    const paint = () => {
      if(!cur) return;
      const e = (cur.ex || [])[0] || {src:'', ar:''};
      q('#sen').textContent = e.src; q('#senar').textContent = e.ar || '';
      q('#recwrap').innerHTML = ''; recorder(q('#recwrap'), e.src);
    };
    q('#sorig').onclick = () => say(q('#sen').textContent);
    q('#snext').onclick = () => {
      if(idx + 1 < (cur.ex || []).length){ idx++; }
      else { cur = pool[Math.floor(Math.random() * pool.length)]; idx = 0; }
      paint();
    };
    paint();
  }

  /* one recorder used everywhere: record with a level meter, then hear the original
     and your take back to back */
  function recorder(host, text){
    const words = String(text || '').split(/\s+/).filter(Boolean).length;
    const maxMs = Math.max(4000, words * 700 + 2500);
    host.innerHTML = `<div class="recbar">
      <button class="btn primary micbtn" id="recbtn">سجّل</button>
      <button class="btn ghost small" id="cmpbtn" hidden>قارن: الأصل ← صوتي</button>
      <button class="btn ghost small" id="mybtn" hidden>اسمع صوتي</button>
      <span class="muted small" id="recmsg"></span></div>
      <div class="meterwrap" hidden><div class="meter"><i id="meterbar"></i></div><span class="mtimer en" id="mtimer">0.0s</span></div>`;
    let stream = null, rec = null, chunks = [], url = null, blobType = '', ac = null, raf = 0, t0 = 0, auto = 0;
    const btn = host.querySelector('#recbtn'), cmp = host.querySelector('#cmpbtn'), my = host.querySelector('#mybtn'), msg = host.querySelector('#recmsg');
    const wrap = host.querySelector('.meterwrap'), bar = host.querySelector('#meterbar'), timer = host.querySelector('#mtimer');

    /* Android Chrome records webm, iPhone records mp4. Ask the browser what it can do
       instead of assuming, or the take is saved with the wrong type and will not play. */
    const TYPES = ['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/aac','audio/ogg;codecs=opus','audio/mpeg'];
    function pickType(){
      if(!window.MediaRecorder) return '';
      if(!MediaRecorder.isTypeSupported) return '';
      for(const t of TYPES){ try{ if(MediaRecorder.isTypeSupported(t)) return t; }catch(e){} }
      return '';
    }
    function releaseMic(){
      if(stream){ try{ stream.getTracks().forEach(tr => tr.stop()); }catch(e){} stream = null; }
    }
    function stopMeter(){
      cancelAnimationFrame(raf); raf = 0;
      if(ac){ try{ ac.close(); }catch(e){} ac = null; }
      wrap.hidden = true;
    }
    function tick(){
      const el = (Date.now() - t0) / 1000;
      timer.textContent = el.toFixed(1) + 's';
      raf = requestAnimationFrame(tick);
    }
    function meter(){
      if(!ac) return;
      const data = new Uint8Array(ac.analyser.fftSize);
      ac.analyser.getByteTimeDomainData(data);
      let sum = 0;
      for(let i = 0; i < data.length; i++){ const v = (data[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / data.length);
      bar.style.width = Math.min(100, Math.round(rms * 220)) + '%';
      raf = requestAnimationFrame(meter);
    }
    btn.onclick = async () => {
      if(rec){ try{ rec.stop(); }catch(e){} return; }
      if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
        msg.textContent = 'المتصفح ده مش بيدعم التسجيل. جرّب Chrome أو Safari جديد.';
        return;
      }
      btn.disabled = true;
      try{
        stream = stream || await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}});
      }catch(e){
        btn.disabled = false;
        msg.textContent = (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'))
          ? 'الميكروفون مرفوض. من إعدادات المتصفح اسمح للموقع يستخدم الميكروفون، وبعدين جرّب تاني.'
          : 'الميكروفون مش متاح على الجهاز ده.';
        return;
      }
      btn.disabled = false;
      try{
        const mt = pickType();
        blobType = mt;
        chunks = [];
        rec = mt ? new MediaRecorder(stream, {mimeType: mt}) : new MediaRecorder(stream);
        blobType = rec.mimeType || mt || 'audio/webm';
        rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
        rec.onerror = () => { msg.textContent = 'حصلت مشكلة في التسجيل. جرّب تاني.'; };
        rec.onstop = () => {
          rec = null; clearTimeout(auto); stopMeter(); releaseMic();
          const blob = new Blob(chunks, {type: blobType});
          if(url) URL.revokeObjectURL(url);
          url = URL.createObjectURL(blob);
          btn.textContent = 'سجّل'; btn.classList.remove('rec');
          if(!blob.size){ msg.textContent = 'التسجيل طلع فاضي. جرّب تاني واتكلم أوضح.'; return; }
          cmp.hidden = false; my.hidden = false;
          msg.textContent = 'اتسجل ' + (blob.size > 1024 ? Math.round(blob.size / 1024) + ' كيلو' : '') + '. اسمع الأصل وبعدين صوتك.';
          ACC.addXp(3);
        };
        rec.start();
        btn.textContent = 'وقف'; btn.classList.add('rec'); msg.textContent = 'بيسجل…';
        wrap.hidden = false; t0 = Date.now();
        try{
          ac = new (window.AudioContext || window.webkitAudioContext)();
          const src = ac.createMediaStreamSource(stream);
          ac.analyser = ac.createAnalyser(); ac.analyser.fftSize = 1024;
          src.connect(ac.analyser);
          meter(); tick();
        }catch(e){ tick(); }
        auto = setTimeout(() => { if(rec) rec.stop(); }, maxMs);
      }catch(e){
        releaseMic();
        msg.textContent = 'التسجيل مش شغال في المتصفح ده.';
      }
    };
    function playMine(){
      if(!url) return Promise.resolve(false);
      return new Promise(resolve => {
        const a = new Audio(url);
        a.onended = () => resolve(true);
        a.onerror = () => resolve(false);
        const pr = a.play();
        if(pr && pr.catch) pr.catch(() => resolve(false));
      });
    }
    my.onclick = () => { playMine(); };
    cmp.onclick = async () => {
      if(!url) return;
      cmp.disabled = true;
      say(text);
      await new Promise(r => setTimeout(r, Math.min(9000, Math.max(1500, words * 520))));
      const ok = await playMine();
      if(!ok){ msg.textContent = 'المتصفح منع التشغيل التلقائي — دوس «اسمع صوتي».'; }
      cmp.disabled = false;
    };
  }

  const PROMPTS = [
    'Describe your day in five sentences.', 'What did you eat today?', 'Write about your family.',
    'What do you want to do next year?', 'Describe your street.', 'What makes you happy?',
    'Write about your job or study.', 'Describe a person you like.', 'What did you do last weekend?',
    'Write about a place you want to visit.', 'What do you do every morning?', 'Describe your favourite food.'
  ];
  function initWrite(){
    const box = q('#prompt'), ta = q('#wtext'), cnt = q('#wcount');
    const pick = () => { box.textContent = PROMPTS[Math.floor(Math.random() * PROMPTS.length)]; };
    pick();
    q('#newprompt').onclick = pick;
    ta.oninput = () => { const n = (ta.value.trim().match(/\S+/g) || []).length; cnt.textContent = AR(n) + ' كلمة'; };
    q('#wsave').onclick = () => {
      const t = ta.value.trim(); if(!t) return;
      const list = ACC.get('writes', []) || [];
      list.unshift({t, prompt: box.textContent, at: new Date().toISOString()});
      ACC.set('writes', list.slice(0, 50)); ACC.addXp(10);
      ACC.set('last', 'كتبت جمل في ' + new Date().toLocaleDateString('ar-EG'));
      ta.value = ''; cnt.textContent = '٠ كلمة'; paintStrip(); renderWrites();
    };
    function renderWrites(){
      const list = ACC.get('writes', []) || [];
      q('#wlist').innerHTML = list.length ? list.map(w => `<div class="wcard"><div class="wmean muted small">${esc(w.prompt)}</div><div class="wtext2 en">${esc(w.t)}</div></div>`).join('') : '';
    }
    renderWrites();
  }

  async function initRead(){
    const r = await fetch('data/reading.json').then(x => x.json());
    const done = new Set(ACC.get('read', []) || []);
    const lv = Object.keys(r);
    q('#readout').innerHTML = lv.map(l => `<h3 class="lvh">${l.toUpperCase()}</h3>` +
      (r[l] || []).map((p, i) => {
        const k = l + ':' + i;
        return `<div class="card rd"><div class="rdhead"><b>${esc(p.title)}</b><span class="lv">${l.toUpperCase()}</span></div>
        <p class="rdtext en">${esc(p.text)}</p>
        <div class="pctl"><button class="btn ghost small" data-read="${esc(k)}">${done.has(k) ? '✓ قريته' : 'علّم كقراءة'}</button>
        <button class="btn ghost small" data-speak="${i}" data-l="${l}">اسمع</button></div></div>`;
      }).join('')).join('');
    qa('button[data-speak]').forEach(b => b.onclick = () => {
      const p = r[b.dataset.l][+b.dataset.speak]; say(p.text);
    });
    qa('button[data-read]').forEach(b => b.onclick = () => {
      const set = new Set(ACC.get('read', []) || []); set.add(b.dataset.read);
      ACC.set('read', [...set]); ACC.addXp(5); b.textContent = '✓ قريته'; paintStrip();
    });
  }

  const GRAMMAR = [
    ['المضارع البسيط', 'للحاجات المتكررة والحقايق. مع he/she/it بنزود s. <br><span class="en">I work every day.</span> — بشتغل كل يوم. <br><span class="en">She works in a bank.</span> — هي بتشتغل في بنك.'],
    ['المضارع المستمر', 'لحاجة بتحصل دلوقتي: am/is/are + الفعل + ing. <br><span class="en">I am studying now.</span> — بذاكر دلوقتي. <br><span class="en">They are not working today.</span> — هما مش شغالين النهاردة.'],
    ['الماضي البسيط', 'لحاجة خلصت في وقت معروف. الأفعال المنتظمة بتاخد ed. <br><span class="en">I visited my uncle yesterday.</span> — زرت عمي إمبارح. <br><span class="en">She went home early.</span> — هي راحت البيت بدري.'],
    ['الماضي المستمر', 'كان بيحصل في وقت معين في الماضي: was/were + ing. <br><span class="en">I was cooking at eight.</span> — كنت بطبخ الساعة ٨. <br><span class="en">They were waiting outside.</span> — كانوا مستنيين بره.'],
    ['المضارع التام', 'حاجة بدأت قبل ولسه ليها أثر دلوقتي: have/has + التصريف التالت. <br><span class="en">I have lived here for three years.</span> — ساكن هنا بقالي ٣ سنين. <br><span class="en">She has just finished.</span> — هي لسه خلصت.'],
    ['الماضي التام', 'حاجة حصلت قبل حاجة تانية في الماضي: had + التصريف التالت. <br><span class="en">The bus had left before I arrived.</span> — الأتوبيس كان مشي قبل ما أوصل.'],
    ['will للمستقبل', 'قرار في اللحظة أو توقع. <br><span class="en">I will call you tonight.</span> — هكلمك الليلة. <br><span class="en">It will rain tomorrow.</span> — هتمطر بكرة.'],
    ['going to', 'خطة متفق عليها أو حاجة واضحة من الدليل. <br><span class="en">I am going to travel in July.</span> — هسافر في يوليو. <br><span class="en">Look at those clouds — it is going to rain.</span> — بص على السحاب، هتمطر.'],
    ['أدوات النكرة والتعريف', 'a/an لأول مرة، the للحاجة المعروفة. <br><span class="en">I saw a dog. The dog was friendly.</span> — شفت كلب. الكلب كان ودود.'],
    ['الجمع', 'بنزود s، ولو الفعل خلص بـ y بعد حرف ساكن بنحولها ies. <br><span class="en">one city → two cities</span> <br><span class="en">one box → two boxes</span>'],
    ['العد واللي مش بيتعد', 'some في الإثبات، any في النفي والسؤال. <br><span class="en">I have some money.</span> — معايا شوية فلوس. <br><span class="en">Do you have any water?</span> — عندك مية؟'],
    ['المقارنة', 'الصفة القصيرة بتاخد er + than، والطويلة بتاخد more. <br><span class="en">Cairo is bigger than Alexandria.</span> — القاهرة أكبر من إسكندرية. <br><span class="en">This book is more useful.</span> — الكتاب ده أنفع.'],
    ['التفضيل', 'the + est للقصير، the most للطويل. <br><span class="en">This is the cheapest one.</span> — ده أرخص واحد. <br><span class="en">It is the most interesting film.</span> — ده أكتر فيلم مشوق.'],
    ['can و could', 'القدرة أو الطلب المؤدب. <br><span class="en">I can swim.</span> — أعرف أعوم. <br><span class="en">Could you help me?</span> — ممكن تساعدني؟'],
    ['must و have to', 'الإلزام. must من المتكلم، have to من الظروف. <br><span class="en">You must wear a seatbelt.</span> — لازم تلبس الحزام. <br><span class="en">I have to work on Friday.</span> — لازم أشتغل الجمعة.'],
    ['should', 'النصيحة. <br><span class="en">You should sleep early.</span> — المفروض تنام بدري.'],
    ['may و might', 'الاحتمال. <br><span class="en">It may rain later.</span> — ممكن تمطر بعدين. <br><span class="en">She might come.</span> — يمكن تيجي.'],
    ['حروف الجر للوقت', 'in للشهر والسنة، on لليوم، at للساعة. <br><span class="en">in July · on Monday · at seven</span>'],
    ['حروف الجر للمكان', 'in جوه، on على، at في نقطة محددة. <br><span class="en">in the room · on the table · at the door</span>'],
    ['أدوات السؤال', 'what, where, when, who, why, how. <br><span class="en">Where do you live?</span> — ساكن فين؟ <br><span class="en">Why are you late?</span> — إنت متأخر ليه؟'],
    ['there is و there are', 'للوجود. <br><span class="en">There is a bank near here.</span> — فيه بنك قريب. <br><span class="en">There are two chairs.</span> — فيه كرسيين.'],
    ['الملكية', 'my, your, his, her + اسم، و s للملك. <br><span class="en">My brother has a new phone.</span> — أخويا عنده موبايل جديد. <br><span class="en">Her car is new.</span> — عربيتها جديدة.'],
    ['ظروف التكرار', 'always, usually, often, sometimes, hardly ever, never — قبل الفعل الأساسي. <br><span class="en">I usually get up at seven.</span> — عادةً بصحى الساعة ٧.'],
    ['الشرط الأول', 'If + مضارع بسيط، والنتيجة will. <br><span class="en">If it rains, we will stay home.</span> — لو مطرت، هنقعد في البيت.'],
    ['الجملة الوصلية', 'who للناس، which للأشياء، that للاتنين. <br><span class="en">The man who called is my boss.</span> — الراجل اللي كلمني هو مديري.'],
    ['المصدر والـ ing', 'بعض الأفعال بتاخد to + مصدر، وبعضها ing. <br><span class="en">I want to learn.</span> — عايز أتعلم. <br><span class="en">I enjoy reading.</span> — بحب القراية.'],
    ['الروابط', 'and, but, because, so, although. <br><span class="en">I was tired, so I went to bed.</span> — كنت تعبان، فنمت. <br><span class="en">Although it was cold, we went out.</span> — رغم إن الجو كان برد، خرجنا.']
  ];
  function initGrammar(){
    q('#grout').innerHTML = GRAMMAR.map(([t, e], i) =>
      `<details class="gr"><summary>${t}</summary><p>${e}</p></details>`).join('');
  }

  const IS_DE = window.SITE_LANG === 'de';
  /* the German section holds A1 and A2, so its plan speaks those two and nothing else */
  const LEVELS = IS_DE ? ['A1','A2'] : ['A0','A1','A2','B1','B2','C1','C2'];
  /* hours of focused work a typical learner needs to move up one level */
  const HOURS = IS_DE ? {A1:60, A2:90} : {A0:40, A1:60, A2:90, B1:120, B2:150, C1:180};
  const PK = IS_DE ? 'de:' : '';   /* German plan and progress stay apart from the English ones */
  const L1 = IS_DE ? 'de' : 'en';  /* the language this section teaches */
  const DAYS_IN = {d:1, m:30};
  const MIN_DAYS = 30;          /* his floor: a month */
  const COMFORT = 45;           /* minutes a day we think a person can hold */

  function spanHours(from, to){
    let h = 0;
    for(let i = LEVELS.indexOf(from); i < LEVELS.indexOf(to); i++){
      h += HOURS[LEVELS[i]] || 60;
    }
    return h;
  }
  function fmtDate(d){ return d.toLocaleDateString('ar-EG', {day:'numeric', month:'long', year:'numeric'}); }

  function buildPlan(cfg){
    const {from, to, days, start} = cfg;
    const hours = spanHours(from, to);
    const minsPerDay = Math.ceil(hours * 60 / days);
    const tasks = [];
    const kinds = ['words','video','read','listen','speak','write','review'];
    for(let i = 0; i < days; i++){
      const week = Math.floor(i / 7);
      const items = [];
      const nWords = Math.max(3, Math.min(20, Math.round(minsPerDay / 5)));
      items.push({t:'words', n:nWords, label:'كلمات جديدة: ' + AR(nWords)});
      if(i % 2 === 0) items.push({t:'video', label:'فيديو: جملة جملة'});
      if(i % 3 === 0) items.push({t:'read', label:'نص قراءة قصير'});
      if(minsPerDay >= 30) items.push({t:'listen', label:'استماع ١٠ دقايق'});
      if(minsPerDay >= 20) items.push({t:'speak', label:'تحدث: ٣ جمل بصوتك'});
      if(minsPerDay >= 25) items.push({t:'write', label:'كتابة ٥ جمل'});
      if((i + 1) % 7 === 0) items.push({t:'review', label:'مراجعة الأسبوع + اختبار سريع'});
      tasks.push({day: i + 1, items});
    }
    return {cfg, hours, minsPerDay, tasks};
  }

  function planCfg(){ return ACC.get(PK + 'planCfg', null); }
  function planState(){ return ACC.get(PK + 'plan', null); }

  function realistic(from, to, days){
    const hours = spanHours(from, to);
    const mins = Math.ceil(hours * 60 / days);
    return {hours, mins, ok: mins <= 60 && days >= MIN_DAYS};
  }

  function initPlan(){
    const selF = q('#pl_from'), selT = q('#pl_to');
    selF.innerHTML = LEVELS.slice(0, -1).map(l => `<option value="${l}">${l}</option>`).join('');
    selT.innerHTML = LEVELS.slice(1).map(l => `<option value="${l}">${l}</option>`).join('');
    const saved = planCfg();
    if(saved){
      selF.value = saved.from; selT.value = saved.to;
      q('#pl_num').value = saved.days; q('#pl_unit').value = 'd';
    }
    q('#pl_make').onclick = () => {
      const from = selF.value, to = selT.value;
      let num = Math.max(1, Number(q('#pl_num').value) || 1);
      const unit = q('#pl_unit').value;
      let days = num * DAYS_IN[unit];
      const warn = q('#pl_warn');
      if(LEVELS.indexOf(to) <= LEVELS.indexOf(from)){
        warn.innerHTML = `<p class="warn">المستوى اللي عايزه لازم يكون أعلى من مستواك. اختار حاجة فوق ${from}.</p>`;
        return;
      }
      if(days < MIN_DAYS){
        warn.innerHTML = `<p class="warn">أقل مدة خطة شهر واحد. خليتها ${MIN_DAYS} يوم.</p>`;
        days = MIN_DAYS;
      }
      const r = realistic(from, to, days);
      if(!r.ok){
        const needDays = Math.ceil(r.hours * 60 / COMFORT);
        const altTo = LEVELS[Math.max(LEVELS.indexOf(from) + 1, LEVELS.indexOf(to) - 1)];
        warn.innerHTML = `<p class="warn"><b>الخطة دي مش منطقية.</b> الوصول من ${from} لـ ${to} محتاج حوالي ${AR(r.hours)} ساعة دراسة، يعني ${AR(r.mins)} دقيقة كل يوم لمدة ${AR(days)} يوم. ده مش واقعي — اليوم له حدود.<br>
        البديل الواقعي: ${AR(needDays)} يوم بنحو ${AR(COMFORT)} دقيقة في اليوم للوصول لـ ${to}، أو خطة ${AR(days)} يوم للوصول لـ ${altTo}.</p>
        <div class="pctl"><button class="btn ghost small" id="pl_take1">اعمل الخطة الواقعية (${AR(needDays)} يوم لـ ${to})</button><button class="btn ghost small" id="pl_take2">اعمل خطة ${AR(days)} يوم لـ ${altTo}</button></div>`;
        const t1 = q('#pl_take1'), t2 = q('#pl_take2');
        if(t1) t1.onclick = () => savePlan({from, to, days: needDays});
        if(t2) t2.onclick = () => savePlan({from, to: altTo, days});
        return;
      }
      warn.innerHTML = '';
      savePlan({from, to, days});
    };
    renderPlan();
    hydratePlanFromAccount();
  }

  function savePlan(cfg){
    const p = buildPlan(Object.assign({start: new Date().toISOString()}, cfg));
    const state = {p, done: [], made: new Date().toISOString()};
    ACC.set(PK + 'planCfg', cfg);
    ACC.set(PK + 'plan', state);
    ACC.set('last', 'عملت خطة ' + cfg.days + ' يوم');
    /* the plan also lives on the account, so a new phone or a cleared browser keeps it */
    try{
      if(window.BK && BK.configured && BK.configured() && BK.user && BK.user()) BK.savePlan(L1, state);
    }catch(e){}
    renderPlan();
  }

  /* signed in on a device with no local plan: pull the account's plan down */
  async function hydratePlanFromAccount(){
    try{
      if(!(window.BK && BK.configured && BK.configured() && BK.user && BK.user())) return;
      if(planState()) return;
      const remote = await BK.getPlan(L1);
      if(remote && remote.p){
        ACC.set(PK + 'plan', remote);
        if(remote.p.cfg) ACC.set(PK + 'planCfg', remote.p.cfg);
        renderPlan();
      }
    }catch(e){}
  }

  function renderPlan(){
    const host = q('#planout'); if(!host) return;
    const st = planState();
    if(!st){ host.innerHTML = ''; return; }
    const {p, done} = st;
    const start = new Date(p.cfg.start || Date.now());
    const doneSet = new Set(done || []);
    const todayIdx = Math.floor((Date.now() - start.getTime()) / 86400000);
    const rows = p.tasks.map(t => {
      const d = new Date(start.getTime() + (t.day - 1) * 86400000);
      const k = t.day;
      const isDone = doneSet.has(k);
      return `<div class="pday ${isDone ? 'on' : ''} ${t.day - 1 === todayIdx ? 'today' : ''}" data-day="${k}">
        <div class="pdhead"><b>يوم ${AR(t.day)}</b><span>${fmtDate(d)}</span><i>${isDone ? '✓' : ''}</i></div>
        <ul>${t.items.map(it => `<li>${esc(it.label)}</li>`).join('')}</ul></div>`;
    }).join('');
    const n = doneSet.size, total = p.tasks.length;
    const end = new Date(start.getTime() + (total - 1) * 86400000);
    host.innerHTML = `<div class="planhead">
        <div><b>${p.cfg.from} ← ${p.cfg.to}</b><span><span class="iso">مدة الخطة ${AR(total)} يوم</span> · <span class="iso">${AR(p.minsPerDay)} دقيقة في اليوم</span> · <span class="iso">تخلص ${fmtDate(end)}</span></span></div>
        <button class="btn ghost small" id="pl_reset">خطة جديدة</button></div>
      <div class="planbar"><i style="width:${(n / total * 100).toFixed(1)}%"></i></div>
      <p class="muted small">${AR(n)} من ${AR(total)} يوم خلصت</p>
      <div class="pdlist">${rows}</div>`;
    const reset = q('#pl_reset');
    if(reset) reset.onclick = () => { ACC.set(PK + 'plan', null); ACC.set(PK + 'planCfg', null); renderPlan(); };
    qa('.pday').forEach(el => el.onclick = () => {
      const k = Number(el.dataset.day);
      const cur = planState(); const set = new Set(cur.done || []);
      if(set.has(k)) set.delete(k); else { set.add(k); ACC.addXp(10); }
      cur.done = [...set]; ACC.set(PK + 'plan', cur); renderPlan(); paintStrip();
    });
  }

  function initSettings(){
    const host = q('#setout'); if(!host) return;
    const me = ACC.current();
    if(!me){
      host.innerHTML = `<div class="card"><p>لسه مفيش ملف مفتوح. اعمل ملف أو ادخل من <a href="howto.html#profile">صفحة الملفات</a>، وبعدها تقدر تغير كلمة السر من هنا.</p></div>`;
      return;
    }
    host.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0">كلمة السر</h3>
        <p class="muted small">الملف: <b>${esc(me)}</b>. كلمة السر بتتحقق على الجهاز ده، ومفيش حاجة بتتبعت لأي مكان.</p>
        <div class="pform">
          <input id="oldpw" type="password" placeholder="كلمة السر الحالية" autocomplete="current-password">
          <input id="newpw" type="password" placeholder="كلمة السر الجديدة (٤ حروف على الأقل)" autocomplete="new-password">
          <input id="newpw2" type="password" placeholder="الجديدة تاني" autocomplete="new-password">
          <button class="btn primary small" id="savepw">غيّر كلمة السر</button>
          <p class="muted small" id="pwmsg"></p>
        </div>
      </div>
      <div class="card" style="margin-top:12px">
        <h3 style="margin-top:0">بياناتي</h3>
        <p class="muted small">${ACC.NOTE}</p>
        <div class="pctl"><button class="btn ghost small" id="expbtn">نزّل نسخة من تقدمي</button><button class="btn ghost small" id="outbtn">خروج</button></div>
        <p class="muted small" id="setmsg"></p>
      </div>`;
    host.querySelector('#savepw').onclick = async () => {
      const msg = host.querySelector('#pwmsg');
      const r = await ACC.changePassword(me, host.querySelector('#oldpw').value, host.querySelector('#newpw').value, host.querySelector('#newpw2').value);
      msg.textContent = r.msg;
      if(r.ok){ host.querySelector('#oldpw').value = ''; host.querySelector('#newpw').value = ''; host.querySelector('#newpw2').value = ''; }
    };
    host.querySelector('#outbtn').onclick = () => { ACC.logout(); paintStrip(); initSettings(); };
    host.querySelector('#expbtn').onclick = () => {
      const dump = {profile: me, xp: ACC.get('xp',0), streak: ACC.get('streak',{}), saved: ACC.get('saved',[]), writes: ACC.get('writes',[]), read: ACC.get('read',[]), plan: ACC.get('plan',null)};
      const blob = new Blob([JSON.stringify(dump, null, 2)], {type:'application/json'});
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'accent-' + me + '.json'; a.click();
    };
  }

  function initProfiles(){
    const host = q('#profiles'); if(!host) return;
    const me = ACC.current();
    const db = ACC.all();
    const names = Object.keys(db);
    host.innerHTML = `
      <div class="pform">
        <input id="pname" placeholder="الاسم" autocomplete="username">
        <input id="ppw" type="password" placeholder="كلمة السر" autocomplete="current-password">
        <div class="pctl"><button class="btn primary small" id="pcreate">ملف جديد</button><button class="btn ghost small" id="plogin">دخول</button>${me ? '<button class="btn ghost small" id="plogout">خروج</button>' : ''}</div>
        <p class="muted small" id="pmsg">${me ? 'إنت داخل باسم ' + esc(me) : (names.length ? 'ملفات على الجهاز: ' + names.map(esc).join('، ') : 'لسه مفيش ملفات على الجهاز ده.')}</p>
      </div>`;
    const msg = host.querySelector('#pmsg');
    host.querySelector('#pcreate').onclick = async () => {
      const r = await ACC.create(host.querySelector('#pname').value, host.querySelector('#ppw').value);
      msg.textContent = r.ok ? 'اتعمل الملف ودخلت بيه.' : r.msg;
      if(r.ok){ paintStrip(); initProfiles(); }
    };
    host.querySelector('#plogin').onclick = async () => {
      const r = await ACC.login(host.querySelector('#pname').value, host.querySelector('#ppw').value);
      msg.textContent = r.ok ? 'دخلت.' : r.msg;
      if(r.ok){ paintStrip(); initProfiles(); }
    };
    const lo = host.querySelector('#plogout');
    if(lo) lo.onclick = () => { ACC.logout(); paintStrip(); initProfiles(); };
  }

  window.A2 = A2;
  document.addEventListener('DOMContentLoaded', boot);
})();
