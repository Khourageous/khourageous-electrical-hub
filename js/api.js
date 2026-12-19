/* Tiny Supabase client using plain fetch().
   We talk to Supabase's web API directly so this site loads no third-party scripts.
   Public visitors use only the publishable key. The admin page adds the signed-in
   user's token, and the database rules decide what that user may see or change. */
(function () {
  'use strict';

  var cfg = window.KHOURAGEOUS_CONFIG;
  var SESSION_KEY = 'keh.admin.session';

  function apiError(status, message, code) {
    var e = new Error(message);
    e.name = 'ApiError';
    e.status = status;
    e.code = code || null;
    return e;
  }

  async function parse(res) {
    var text = await res.text();
    var data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (_) { data = { message: text }; }
    }
    if (!res.ok) {
      var msg = (data && (data.message || data.msg || data.error_description || data.error)) ||
        ('Request failed (' + res.status + ')');
      throw apiError(res.status, msg, data && (data.code || data.error_code));
    }
    return data;
  }

  function headers(extra, token) {
    var h = { apikey: cfg.supabasePublishableKey };
    if (token) h.Authorization = 'Bearer ' + token;
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }

  /* ---- Admin session (kept only for this browser tab) ---- */
  function getSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (_) { return null; }
  }
  function setSession(s) {
    try {
      if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_) { /* storage unavailable: user will simply sign in again */ }
  }
  function saveFromAuth(d) {
    setSession({
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at || (Math.floor(Date.now() / 1000) + (d.expires_in || 3600)),
      user: { id: d.user.id, email: d.user.email }
    });
  }

  var refreshing = null;
  async function freshToken() {
    var s = getSession();
    if (!s) throw apiError(401, 'Please sign in.');
    if (s.expires_at - Math.floor(Date.now() / 1000) > 60) return s.access_token;
    if (!refreshing) {
      refreshing = (async function () {
        try {
          var res = await fetch(cfg.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST',
            headers: headers({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ refresh_token: s.refresh_token })
          });
          var d = await parse(res);
          saveFromAuth(d);
          return d.access_token;
        } catch (e) {
          setSession(null);
          throw apiError(401, 'Your session has ended. Please sign in again.');
        } finally {
          refreshing = null;
        }
      })();
    }
    return refreshing;
  }

  async function signIn(email, password) {
    var res = await fetch(cfg.supabaseUrl + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ email: email, password: password })
    });
    var d = await parse(res);
    saveFromAuth(d);
    return getSession();
  }

  async function signOut() {
    var s = getSession();
    setSession(null);
    if (!s) return;
    try {
      await fetch(cfg.supabaseUrl + '/auth/v1/logout', { method: 'POST', headers: headers({}, s.access_token) });
    } catch (_) { /* already signed out locally */ }
  }

  /* ---- Database (PostgREST) ---- */
  async function rest(path, opts) {
    opts = opts || {};
    var token = opts.auth ? await freshToken() : null;
    var h = headers(opts.headers, token);
    var init = { method: opts.method || 'GET', headers: h };
    if (opts.body !== undefined) {
      h['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return parse(await fetch(cfg.supabaseUrl + '/rest/v1/' + path, init));
  }

  /* ---- Storage (project photos) ---- */
  async function uploadImage(path, file) {
    var token = await freshToken();
    return parse(await fetch(cfg.supabaseUrl + '/storage/v1/object/project-images/' + path, {
      method: 'POST',
      headers: headers({ 'Content-Type': file.type, 'x-upsert': 'false', 'cache-control': 'max-age=3600' }, token),
      body: file
    }));
  }
  async function removeImage(path) {
    var token = await freshToken();
    return parse(await fetch(cfg.supabaseUrl + '/storage/v1/object/project-images/' + path, {
      method: 'DELETE',
      headers: headers({}, token)
    }));
  }
  function publicImageUrl(path) {
    return cfg.supabaseUrl + '/storage/v1/object/public/project-images/' + encodeURIComponent(path);
  }

  window.KehApi = {
    rest: rest, signIn: signIn, signOut: signOut, getSession: getSession,
    uploadImage: uploadImage, removeImage: removeImage, publicImageUrl: publicImageUrl
  };
})();
