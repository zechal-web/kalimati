/* Profiles — a name and a password per person, progress kept separate on this device.
   Honest by design: there is no server. The password keeps someone using the same
   phone out of another person's page; it is not an account and it is not encryption.
   Everything lives in this browser's localStorage. */
(function(){
  const PKEY = 'acc_profiles_v1';      // {name: {salt, hash, created}}
  const SKEY = 'acc_session_v1';       // name currently signed in
  const NOTE = 'الملفات محفوظة على الجهاز ده بس. كلمة السر بتمنع حد تاني يستخدم الجهاز من إنه يفتح صفحتك، لكنها مش حساب على سيرفر، ومفيش حاجة بتتبعت لأي مكان.';

  function enc(s){ return new TextEncoder().encode(s); }
  function hex(buf){ return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2,'0')).join(''); }
  async function hash(pw, salt){
    const data = enc(salt + '|' + pw);
    if(window.crypto && crypto.subtle) return hex(await crypto.subtle.digest('SHA-256', data));
    /* older browsers: a plain fallback, still only a local door */
    let h = 5381; for(const c of salt + '|' + pw) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
    return 'f' + h.toString(16);
  }
  function salt(){ return Math.random().toString(36).slice(2,10) + Date.now().toString(36); }
  function all(){ try{ return JSON.parse(localStorage.getItem(PKEY) || '{}'); }catch(e){ return {}; } }
  function save(o){ localStorage.setItem(PKEY, JSON.stringify(o)); }
  function current(){ return localStorage.getItem(SKEY) || ''; }

  /* every key the site writes is namespaced by the signed-in profile */
  function ns(key){
    const me = current();
    return me ? ('p:' + me + ':' + key) : ('guest:' + key);
  }
  function get(key, dflt){
    try{ const v = localStorage.getItem(ns(key)); return v == null ? dflt : JSON.parse(v); }
    catch(e){ return dflt; }
  }
  function set(key, val){ localStorage.setItem(ns(key), JSON.stringify(val)); }
  function bump(key, n){ const v = (get(key, 0) || 0) + (n || 1); set(key, v); return v; }
  function todayKey(){ return new Date().toISOString().slice(0,10); }
  function streak(){
    const st = get('streak', {day:null, n:0}) || {day:null, n:0};
    const today = todayKey();
    if(st.day === today) return st.n || 1;
    const y = new Date(Date.now() - 86400000).toISOString().slice(0,10);
    return st.day === y ? (st.n || 0) : 0;
  }
  function touch(){
    const today = todayKey();
    const st = get('streak', {day:null, n:0}) || {day:null, n:0};
    if(st.day === today) return;
    const y = new Date(Date.now() - 86400000).toISOString().slice(0,10);
    set('streak', {day: today, n: st.day === y ? (st.n || 0) + 1 : 1});
  }
  function addXp(n){ touch(); return bump('xp', n || 10); }

  async function create(name, pw){
    name = String(name || '').trim();
    if(name.length < 2) return {ok:false, msg:'الاسم قصير. اكتب اسم من حرفين على الأقل.'};
    if(String(pw || '').length < 4) return {ok:false, msg:'كلمة السر لازم ٤ حروف أو أرقام على الأقل.'};
    const db = all();
    if(db[name]) return {ok:false, msg:'فيه ملف بالاسم ده. اختار اسم تاني أو ادخل بكلمة السر.'};
    const s = salt();
    db[name] = {salt: s, hash: await hash(pw, s), created: new Date().toISOString()};
    save(db); localStorage.setItem(SKEY, name);
    return {ok:true};
  }
  async function login(name, pw){
    name = String(name || '').trim();
    const db = all(); const rec = db[name];
    if(!rec) return {ok:false, msg:'مفيش ملف بالاسم ده على الجهاز.'};
    const h = await hash(pw, rec.salt);
    if(h !== rec.hash) return {ok:false, msg:'كلمة السر غلط.'};
    localStorage.setItem(SKEY, name);
    return {ok:true};
  }
  function logout(){ localStorage.removeItem(SKEY); }

  async function changePassword(name, oldPw, newPw, again){
    const db = all(); const rec = db[name];
    if(!rec) return {ok:false, msg:'مفيش ملف بالاسم ده.'};
    const h = await hash(oldPw, rec.salt);
    if(h !== rec.hash) return {ok:false, msg:'كلمة السر الحالية غلط.'};
    if(String(newPw || '').length < 4) return {ok:false, msg:'كلمة السر الجديدة لازم ٤ حروف أو أرقام على الأقل.'};
    if(newPw !== again) return {ok:false, msg:'الجديدة والجديدة تاني مش زي بعض.'};
    const s = salt();
    db[name] = Object.assign({}, rec, {salt: s, hash: await hash(newPw, s), changed: new Date().toISOString()});
    save(db);
    return {ok:true, msg:'اتغيرت كلمة السر.'};
  }
  function remove(name){
    const db = all(); delete db[name]; save(db);
    if(current() === name) logout();
    const pre = 'p:' + name + ':';
    Object.keys(localStorage).filter(k => k.indexOf(pre) === 0).forEach(k => localStorage.removeItem(k));
  }

  window.ACC = {all, current, create, login, logout, changePassword, remove, get, set, bump, addXp, touch, streak, ns, NOTE};
})();
