/* Chat and admin pages. Both stay honest while the backend is not connected:
   they say so, explain what switches them on, and never pretend to work. */
(function(){
  const q = s => document.querySelector(s);
  const qa = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const AR = n => String(n == null ? 0 : n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const LEVELS = ['A1','A2','B1','B2','C1'];
  const NOT_READY = (subject) => `<div class="card"><h3 style="margin-top:0">${subject || 'الشات'} لسه مش متصل</h3>
    <p class="muted">الحتة دي محتاجة خدمة خلفية (حسابات حقيقية وقاعدة بيانات). باقي الموقع شغال من غيرها، ودي الحاجة الوحيدة اللي واقفة عليها.</p>
    <p class="muted small">لما يتم ربطها، الشات بيفتح لكل مستوى لوحده، وكل رسالة بتظهر باسم صاحبها ووقتها.</p></div>`;

  function signInCard(msg){
    return `<div class="card"><h3 style="margin-top:0">دخول بحساب حقيقي</h3>
      <p class="muted small">${esc(msg || 'الشات والاشتراكات محتاجة حساب بإيميل وكلمة سر.')}</p>
      <div class="pform">
        <input id="bk_email" type="email" placeholder="الإيميل" autocomplete="username">
        <input id="bk_pw" type="password" placeholder="كلمة السر" autocomplete="current-password">
        <button class="btn primary small" id="bk_login">دخول</button>
        <p class="muted small" id="bk_msg"></p>
      </div></div>
      <div class="card" style="margin-top:12px"><h3 style="margin-top:0">معندكش حساب؟ اعمله من هنا</h3>
      <p class="muted small">الاسم ده اللي هيظهر للناس في الشات. كلمة السر ٦ حروف على الأقل، وبتتخزن مشفّرة عند الخدمة — إحنا مش بنشوفها.</p>
      <div class="pform">
        <input id="bk_name" type="text" placeholder="اسمك" autocomplete="name">
        <input id="bk_email2" type="email" placeholder="الإيميل" autocomplete="email">
        <input id="bk_pw2" type="password" placeholder="كلمة سر جديدة" autocomplete="new-password">
        <button class="btn ghost small" id="bk_signup">اعمل حساب</button>
        <p class="muted small" id="bk_msg2"></p>
      </div></div>`;
  }
  function bindSignIn(after){
    const b = q('#bk_login');
    if(b) b.onclick = async () => {
      const msg = q('#bk_msg');
      msg.textContent = 'بيدخل…';
      try{ await BK.signIn(q('#bk_email').value.trim(), q('#bk_pw').value); after(); }
      catch(e){ msg.textContent = e.message === 'Invalid login credentials' ? 'الإيميل أو كلمة السر غلط.' : ('مش عارف أدخل: ' + e.message); }
    };
    const s = q('#bk_signup');
    if(s) s.onclick = async () => {
      const msg = q('#bk_msg2');
      const email = (q('#bk_email2').value || '').trim();
      const pw = q('#bk_pw2').value || '';
      const name = (q('#bk_name').value || '').trim();
      if(!email || pw.length < 6){ msg.textContent = 'اكتب إيميل صح وكلمة سر ٦ حروف على الأقل.'; return; }
      msg.textContent = 'بيعمل الحساب…';
      try{
        const r = await BK.signUp(email, pw, name);
        if(r && r.access_token){ after(); }
        else { msg.textContent = 'الحساب اتعمل. لو الخدمة طلبت تأكيد إيميل، افتح الرسالة وبعدين ادخل.'; }
      }catch(e){ msg.textContent = 'مش عارف أعمل الحساب: ' + e.message; }
    };
  }

  async function chat(){
    const host = q('#page');
    host.innerHTML = `<h1 class="pgh">الشات</h1><div id="chatwrap"></div>`;
    const wrap = q('#chatwrap');
    if(!BK.configured()){ wrap.innerHTML = NOT_READY(window.__NOTREADY_SUBJECT || 'الشات'); return; }
    if(!BK.user()){ wrap.innerHTML = signInCard(); bindSignIn(chat); return; }
    const isDE = window.SITE_LANG === 'de';
    const CL = isDE ? ['A1','A2'] : LEVELS;   /* the German section has A1 and A2 only */
    let lang = isDE ? 'de' : 'en';
    let level = 'A1';
    wrap.innerHTML = `<div class="chips" id="chatlang"><button class="chip ${isDE ? '' : 'on'}" data-l="en">إنجليزي</button><button class="chip ${isDE ? 'on' : ''}" data-l="de">ألماني</button></div>
      <div class="chips" id="chatlevel">${CL.map((l, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-l="${l}">${l}</button>`).join('')}</div>
      <div class="chatbox"><div id="msgs" class="msgs">بيحمّل…</div>
      <textarea id="chattext" rows="2" placeholder="اكتب رسالتك…"></textarea>
      <button class="btn primary small" id="chatsend">ابعت</button></div>`;
    async function load(){
      const box = q('#msgs');
      try{
        const rows = await BK.chat(lang, level);
        box.innerHTML = (rows || []).map(m => `<div class="msg"><b>${esc((m.profiles && m.profiles.name) || 'مستخدم')}</b>
          <span class="muted small">${new Date(m.created_at).toLocaleString('ar-EG')}</span><p>${esc(m.body)}</p></div>`).join('') ||
          '<p class="muted small">مفيش رسايل هنا لسه. ابدأ إنت.</p>';
      }catch(e){ box.innerHTML = '<p class="muted small">مش عارف أجيب الرسايل: ' + esc(e.message) + '</p>'; }
    }
    qa('#chatlang .chip').forEach(b => b.onclick = () => { lang = b.dataset.l; qa('#chatlang .chip').forEach(x => x.classList.toggle('on', x === b)); load(); });
    qa('#chatlevel .chip').forEach(b => b.onclick = () => { level = b.dataset.l; qa('#chatlevel .chip').forEach(x => x.classList.toggle('on', x === b)); load(); });
    q('#chatsend').onclick = async () => {
      const t = (q('#chattext').value || '').trim(); if(!t) return;
      try{ await BK.post(lang, level, t); q('#chattext').value = ''; load(); }
      catch(e){ q('#msgs').innerHTML = '<p class="muted small">مش عارف أبعت: ' + esc(e.message) + '</p>'; }
    };
    load();
  }

  async function admin(){
    window.__NOTREADY_SUBJECT = 'الاشتراكات';
    const host = q('#page');
    host.innerHTML = `<h1 class="pgh">الإدارة</h1><div id="adwrap"></div>`;
    const wrap = q('#adwrap');
    if(!BK.configured()){ wrap.innerHTML = NOT_READY(window.__NOTREADY_SUBJECT || 'الشات'); return; }
    if(!BK.user()){ wrap.innerHTML = signInCard(); bindSignIn(admin); return; }
    let prof = null;
    try{ prof = await BK.profile(); }catch(e){}
    if(!prof || !prof.is_admin){
      wrap.innerHTML = `<div class="card"><p>الحساب ده مش أدمن. الدور بيتحدد في قاعدة البيانات، مش من الصفحة.</p></div>`;
      return;
    }
    wrap.innerHTML = `<div class="card"><h3 style="margin-top:0">إداه اشتراك</h3>
      <div class="pform">
        <input id="ad_email" type="email" placeholder="إيميل الشخص">
        <select id="ad_tier"><option value="gold">gold</option><option value="platinum">platinum</option><option value="diamond">diamond</option></select>
        <input id="ad_days" type="number" min="1" value="30" inputmode="numeric" placeholder="عدد الأيام">
        <input id="ad_note" placeholder="ملاحظة (اختياري)">
        <div class="pctl"><button class="btn primary small" id="ad_assign">إداه</button>
        <button class="btn ghost small" id="ad_extend">تمديد ٣٠ يوم</button>
        <button class="btn ghost small" id="ad_revoke">إلغاء</button></div>
        <p class="muted small" id="ad_msg"></p>
      </div></div>`;
    const msg = q('#ad_msg');
    const email = () => q('#ad_email').value.trim();
    q('#ad_assign').onclick = async () => {
      msg.textContent = 'بيتنفذ…';
      try{ await BK.assign(email(), q('#ad_tier').value, Number(q('#ad_days').value) || 30, q('#ad_note').value); msg.textContent = 'تم. الاشتراك اتسجل.'; }
      catch(e){ msg.textContent = 'مش عارف أنفذ: ' + e.message; }
    };
    q('#ad_extend').onclick = async () => {
      msg.textContent = 'بيتنفذ…';
      try{ await BK.extend(email(), 30); msg.textContent = 'اتمدد ٣٠ يوم.'; }
      catch(e){ msg.textContent = 'مش عارف أنفذ: ' + e.message; }
    };
    q('#ad_revoke').onclick = async () => {
      msg.textContent = 'بيتنفذ…';
      try{ await BK.revoke(email()); msg.textContent = 'اتلغى.'; }
      catch(e){ msg.textContent = 'مش عارف أنفذ: ' + e.message; }
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    const p = document.body.dataset.page;
    if(p === 'chat') chat();
    if(p === 'admin') admin();
  });
})();
