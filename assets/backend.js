/* Backend bridge. Nothing here runs until assets/backend-config.js holds a
   Supabase URL and its public anon key. Without it every page says plainly that
   the service is not connected, and the rest of the site works as before. */
(function(){
  const cfg = window.ACCENT_BACKEND || null;
  const SKEY = 'accent_session';
  const B = {};

  B.configured = () => !!(cfg && cfg.url && cfg.anonKey);
  B.config = () => cfg;

  function headers(extra){
    const h = Object.assign({'apikey': cfg.anonKey, 'Content-Type': 'application/json'}, extra || {});
    const s = session();
    if(s && s.access_token) h['Authorization'] = 'Bearer ' + s.access_token;
    return h;
  }
  function session(){ try{ return JSON.parse(localStorage.getItem(SKEY) || 'null'); }catch(e){ return null; } }
  function setSession(s){ if(s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); }

  /* the access token lives an hour; swap it for a fresh one instead of failing */
  let refreshing = null;
  async function refresh(){
    const s = session();
    if(!s || !s.refresh_token) return false;
    if(refreshing) return refreshing;
    refreshing = (async () => {
      try{
        const r = await fetch(cfg.url.replace(/\/$/, '') + '/auth/v1/token?grant_type=refresh_token', {
          method:'POST', headers:{'apikey': cfg.anonKey, 'Content-Type':'application/json'},
          body: JSON.stringify({refresh_token: s.refresh_token})
        });
        if(!r.ok) return false;
        const j = await r.json();
        if(!j || !j.access_token) return false;
        setSession({access_token: j.access_token, refresh_token: j.refresh_token || s.refresh_token, user: j.user || s.user});
        return true;
      }catch(e){ return false; }
      finally{ refreshing = null; }
    })();
    return refreshing;
  }
  B.refresh = refresh;

  async function req(path, opts, retried){
    if(!B.configured()) throw new Error('not_configured');
    let r = await fetch(cfg.url.replace(/\/$/, '') + path, Object.assign({headers: headers()}, opts || {}));
    if(r.status === 401 && !retried && await refresh()){
      r = await fetch(cfg.url.replace(/\/$/, '') + path, Object.assign({headers: headers()}, opts || {}));
    }
    const text = await r.text();
    let body = null;
    try{ body = text ? JSON.parse(text) : null; }catch(e){ body = text; }
    if(!r.ok) throw new Error((body && (body.message || body.error_description || body.error)) || ('http_' + r.status));
    return body;
  }

  B.signUp = async (email, password, name) => {
    const r = await req('/auth/v1/signup', {method:'POST', body: JSON.stringify({email, password, data:{name: name || ''}})});
    if(r && r.access_token) setSession(r);
    return r;
  };
  /* email confirmation: signup hands back a user with no session, then the six-digit
     code from the mail turns into a session */
  B.verifyCode = async (email, code) => {
    const r = await req('/auth/v1/verify', {method:'POST', body: JSON.stringify({type:'signup', email, token: String(code || '').trim()})});
    if(r && r.access_token) setSession(r);
    return r;
  };
  B.resendCode = (email) => req('/auth/v1/resend', {method:'POST', body: JSON.stringify({type:'signup', email})});

  /* Confirmation mail carries a link, and the link comes back to this page with the
     session in the URL fragment. Pick it up, keep it, and clean the address bar. */
  B.pickUpHashSession = async () => {
    try{
      const h = String(location.hash || '');
      if(h.indexOf('access_token=') === -1) return false;
      const p = new URLSearchParams(h.replace(/^#/, ''));
      const at = p.get('access_token'), rt = p.get('refresh_token');
      if(!at) return false;
      setSession({access_token: at, refresh_token: rt});
      const me = await req('/auth/v1/user');
      if(me && me.id){ setSession({access_token: at, refresh_token: rt, user: me}); }
      try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){}
      return true;
    }catch(e){ return false; }
  };
  B.signIn = async (email, password) => {
    const r = await req('/auth/v1/token?grant_type=password', {method:'POST', body: JSON.stringify({email, password})});
    setSession(r); return r;
  };
  B.signOut = () => setSession(null);
  B.user = () => { const s = session(); return s && s.user ? s.user : null; };

  B.profile = () => B.user() ? req('/rest/v1/profiles?select=*&id=eq.' + B.user().id).then(r => (r || [])[0] || null) : Promise.resolve(null);
  B.subscription = () => B.user() ? req('/rest/v1/my_subscription').then(r => (r || [])[0] || null) : Promise.resolve(null);

  /* the plan belongs to the account, not to one browser: saved on the profile row */
  B.savePlan = (lang, plan) => {
    if(!B.user()) return Promise.resolve(null);
    const col = lang === 'de' ? 'plan_de' : 'plan_en';
    const body = {plan_saved_at: new Date().toISOString()};
    body[col] = plan;
    return req('/rest/v1/profiles?id=eq.' + B.user().id, {
      method: 'PATCH',
      headers: {'Prefer': 'return=representation'},
      body: JSON.stringify(body)
    });
  };
  B.getPlan = async (lang) => {
    if(!B.user()) return null;
    const rows = await req('/rest/v1/profiles?select=plan_en,plan_de&id=eq.' + B.user().id);
    const row = (rows || [])[0] || {};
    return (lang === 'de' ? row.plan_de : row.plan_en) || null;
  };

  B.chat = (lang, level, limit) => req('/rest/v1/chat_messages?select=id,body,created_at,level,user_id,profiles(name)&lang=eq.' + encodeURIComponent(lang) +
    (level ? '&level=eq.' + encodeURIComponent(level) : '') + '&order=created_at.desc&limit=' + (limit || 50));

  B.post = (lang, level, body) => {
    const u = B.user(); if(!u) return Promise.reject(new Error('not_signed_in'));
    return req('/rest/v1/chat_messages', {method:'POST', headers: headers({'Prefer':'return=representation'}),
      body: JSON.stringify({lang, level, user_id: u.id, body})});
  };

  B.assign = (email, tier, days, note) => req('/rest/v1/rpc/assign_subscription', {method:'POST',
    body: JSON.stringify({p_email: email, p_tier: tier, p_days: days, p_note: note || null})});
  B.extend = (email, days) => req('/rest/v1/rpc/extend_subscription', {method:'POST', body: JSON.stringify({p_email: email, p_days: days})});
  B.revoke = (email) => req('/rest/v1/rpc/revoke_subscription', {method:'POST', body: JSON.stringify({p_email: email})});

  window.BK = B;
})();
