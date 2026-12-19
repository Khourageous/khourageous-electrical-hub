/* Admin page: sign in, work through enquiries, manage projects.
   Security note: the page itself holds no secrets. Every read and write goes to
   Supabase with your signed-in token, and the database rules (row level security)
   only allow registered admins. Anything typed by the public is shown with textContent. */
(function () {
  'use strict';

  var api = window.KehApi;
  var cfg = window.KHOURAGEOUS_CONFIG;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var STATUSES = ['new', 'contacted', 'quoted', 'scheduled', 'in_progress', 'completed', 'closed', 'spam'];
  function statusLabel(s) { return s.replace('_', ' ').replace(/^./, function (c) { return c.toUpperCase(); }); }
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; }
  }

  var statusBox = $('#admin-status');
  function say(kind, text) { statusBox.setAttribute('data-kind', kind); statusBox.textContent = text; }

  /* ---------- Views ---------- */
  var loginView = $('#login-view');
  var appView = $('#app-view');
  var who = $('#who');
  var signoutBtn = $('#signout-btn');

  function showApp(session) {
    loginView.hidden = true;
    appView.hidden = false;
    who.hidden = false;
    who.textContent = session.user.email;
    signoutBtn.hidden = false;
    loadEnquiries();
  }
  function showLogin() {
    loginView.hidden = false;
    appView.hidden = true;
    who.hidden = true;
    signoutBtn.hidden = true;
    $('#login-password').value = '';
  }

  function handle(err, fallback) {
    if (err && err.status === 401) { api.signOut(); showLogin(); say('error', 'Your session has ended. Please sign in again.'); return; }
    say('error', (fallback || 'Something went wrong.') + (err && err.message ? ' (' + err.message + ')' : ''));
  }

  /* ---------- Sign in / out ---------- */
  $('#login-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    say('', '');
    var email = $('#login-email').value.trim();
    var pw = $('#login-password').value;
    if (!email || !pw) { say('error', 'Enter your email and password.'); return; }
    var btn = $('#login-btn');
    btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      var s = await api.signIn(email, pw);
      showApp(s);
    } catch (err) {
      say('error', err.status === 429
        ? 'Too many attempts. Wait a few minutes and try again.'
        : 'Email or password is not correct.');
    } finally {
      btn.disabled = false; btn.textContent = 'Sign in';
    }
  });

  signoutBtn.addEventListener('click', async function () {
    await api.signOut();
    showLogin();
    say('ok', 'You have signed out.');
  });

  /* ---------- Tabs ---------- */
  var tabs = [
    { tab: $('#tab-enq'), panel: $('#panel-enq'), onShow: loadEnquiries },
    { tab: $('#tab-proj'), panel: $('#panel-proj'), onShow: loadProjects }
  ];
  function selectTab(i) {
    tabs.forEach(function (t, j) {
      var on = i === j;
      t.tab.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tab.tabIndex = on ? 0 : -1;
      t.panel.hidden = !on;
    });
    tabs[i].onShow();
  }
  tabs.forEach(function (t, i) {
    t.tab.addEventListener('click', function () { selectTab(i); });
    t.tab.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var n = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
        selectTab(n); tabs[n].tab.focus();
      }
    });
  });

  /* ---------- Enquiries ---------- */
  var enquiries = [];
  var selectedId = null;

  async function loadEnquiries() {
    say('', '');
    var f = $('#enq-filter').value;
    var q = 'enquiries?select=*&order=created_at.desc&limit=200';
    if (f !== 'all' && STATUSES.indexOf(f) !== -1) q += '&status=eq.' + f;
    try {
      enquiries = await api.rest(q, { auth: true });
      renderEnquiryList();
      var found = enquiries.filter(function (x) { return x.id === selectedId; })[0];
      if (found) renderDetail(found); else { selectedId = null; renderDetail(null); }
    } catch (err) { handle(err, 'Could not load enquiries.'); }
  }

  function renderEnquiryList() {
    var list = $('#enq-list');
    list.textContent = '';
    $('#enq-count').textContent = enquiries.length === 0 ? '' :
      enquiries.length + (enquiries.length === 1 ? ' enquiry' : ' enquiries');
    if (!enquiries.length) {
      list.appendChild(el('li', { 'class': 'muted', text: 'No enquiries to show. If you expected some, check that this account is a registered admin.' }));
      return;
    }
    enquiries.forEach(function (x) {
      var b = el('button', { 'class': 'enq-item', type: 'button', 'aria-current': x.id === selectedId ? 'true' : 'false' }, [
        el('span', { 'class': 'badge', 'data-status': x.status, text: statusLabel(x.status) }),
        el('strong', { text: x.full_name }),
        el('span', { text: x.service_requested }),
        el('span', { text: fmtDate(x.created_at) })
      ]);
      b.addEventListener('click', function () { selectedId = x.id; renderEnquiryList(); renderDetail(x); $('#enq-detail').focus(); });
      list.appendChild(el('li', {}, [b]));
    });
  }

  function waNumber(phone) {
    var d = String(phone).replace(/\D/g, '');
    if (d.indexOf('233') === 0) return d;
    if (d.indexOf('0') === 0) return '233' + d.slice(1);
    return d;
  }
  function row(label, value) {
    return [el('dt', { text: label }), el('dd', { text: value || 'Not given' })];
  }

  function renderDetail(x) {
    var box = $('#enq-detail');
    box.textContent = '';
    if (!x) { box.appendChild(el('p', { 'class': 'muted', text: 'Choose an enquiry to see the details.' })); return; }

    box.appendChild(el('h2', { text: x.full_name }));
    box.appendChild(el('p', { 'class': 'muted', text: 'Received ' + fmtDate(x.created_at) }));

    var actions = el('div', { 'class': 'actions' }, [
      el('a', { 'class': 'btn btn--primary btn--small', href: 'tel:' + String(x.phone).replace(/[^\d+]/g, ''), text: 'Call ' + x.phone }),
      el('a', {
        'class': 'btn btn--outline btn--small', rel: 'noopener',
        href: 'https://wa.me/' + waNumber(x.phone) + '?text=' + encodeURIComponent('Hello ' + x.full_name.split(/\s+/)[0] + ', this is Khourageous Electrical Engineering Hub about your enquiry.'),
        text: 'WhatsApp'
      })
    ]);
    // Only build a mail link for a plain address, so odd text from the public form cannot add extra mail fields.
    if (x.email && /^[^\s@,;?&#<>]+@[^\s@,;?&#<>]+\.[^\s@,;?&#<>]+$/.test(x.email)) {
      actions.appendChild(el('a', { 'class': 'btn btn--outline btn--small', href: 'mailto:' + encodeURI(x.email), text: 'Email' }));
    }
    box.appendChild(actions);

    var dl = el('dl');
    [].concat(
      row('Phone', x.phone), row('Email', x.email), row('Customer type', x.customer_type),
      row('Service', x.service_requested), row('Location', x.location), row('Job description', x.description),
      row('Contact by', x.preferred_contact), row('Best time', x.preferred_timing),
      row('Agreed to be contacted', x.service_consent ? 'Yes' : 'No'),
      row('Agreed to offers', x.marketing_consent ? 'Yes' : 'No'),
      row('Privacy policy version', x.privacy_policy_version), row('Source', x.source)
    ).forEach(function (n) { dl.appendChild(n); });
    box.appendChild(dl);

    var form = el('form', { 'class': 'form', novalidate: 'novalidate' });
    var sel = el('select', { id: 'd-status' });
    STATUSES.forEach(function (s) {
      var o = el('option', { value: s, text: statusLabel(s) });
      if (s === x.status) o.selected = true;
      sel.appendChild(o);
    });
    var notes = el('textarea', { id: 'd-notes', maxlength: '4000' });
    notes.value = x.internal_notes || '';
    var save = el('button', { 'class': 'btn btn--primary', type: 'submit', text: 'Save changes' });
    form.appendChild(el('div', { 'class': 'field' }, [el('label', { 'for': 'd-status', text: 'Status' }), sel]));
    form.appendChild(el('div', { 'class': 'field' }, [el('label', { 'for': 'd-notes', text: 'Internal notes (never shown to the customer)' }), notes]));
    form.appendChild(save);

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!UUID.test(x.id)) return;
      save.disabled = true; save.textContent = 'Saving…';
      try {
        var out = await api.rest('enquiries?id=eq.' + x.id, {
          method: 'PATCH', auth: true, headers: { Prefer: 'return=representation' },
          body: { status: sel.value, internal_notes: notes.value.trim() || null }
        });
        if (!out || !out.length) throw new Error('Nothing was saved. Check that this account is a registered admin.');
        var i = enquiries.findIndex(function (r) { return r.id === x.id; });
        if (i !== -1) enquiries[i] = out[0];
        renderEnquiryList();
        say('ok', 'Saved.');
      } catch (err) { handle(err, 'Could not save.'); }
      finally { save.disabled = false; save.textContent = 'Save changes'; }
    });
    box.appendChild(form);
  }

  $('#enq-filter').addEventListener('change', loadEnquiries);
  $('#enq-refresh').addEventListener('click', loadEnquiries);

  /* ---------- Projects ---------- */
  var TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

  async function loadProjects() {
    say('', '');
    try {
      var rows = await api.rest('projects?select=*&order=created_at.desc', { auth: true });
      var list = $('#proj-list');
      list.textContent = '';
      if (!rows.length) { list.appendChild(el('li', { 'class': 'muted', text: 'No projects yet.' })); return; }
      rows.forEach(function (p) {
        var kids = [];
        kids.push(p.image_path
          ? el('img', { src: api.publicImageUrl(p.image_path), alt: '' })
          : el('div', { 'aria-hidden': 'true' }));
        kids.push(el('div', {}, [
          el('h3', { text: p.title }),
          el('p', { text: p.category + (p.location_label ? ', ' + p.location_label : '') + ' · ' + (p.is_published ? 'Shown on the website' : 'Hidden (draft)') })
        ]));
        var toggle = el('button', { 'class': 'btn btn--outline btn--small', type: 'button', text: p.is_published ? 'Hide from website' : 'Show on website' });
        var del = el('button', { 'class': 'btn btn--danger btn--small', type: 'button', text: 'Delete' });
        toggle.addEventListener('click', async function () {
          if (!UUID.test(p.id)) return;
          try {
            await api.rest('projects?id=eq.' + p.id, { method: 'PATCH', auth: true, headers: { Prefer: 'return=minimal' }, body: { is_published: !p.is_published } });
            say('ok', p.is_published ? 'Project hidden from the website.' : 'Project is now shown on the website.');
            loadProjects();
          } catch (err) { handle(err, 'Could not update the project.'); }
        });
        del.addEventListener('click', async function () {
          if (!UUID.test(p.id)) return;
          if (!window.confirm('Delete "' + p.title + '"? This cannot be undone.')) return;
          try {
            await api.rest('projects?id=eq.' + p.id, { method: 'DELETE', auth: true, headers: { Prefer: 'return=minimal' } });
            if (p.image_path) { try { await api.removeImage(p.image_path); } catch (_) { /* image can be removed later */ } }
            say('ok', 'Project deleted.');
            loadProjects();
          } catch (err) { handle(err, 'Could not delete the project.'); }
        });
        kids.push(el('div', { 'class': 'proj-actions' }, [toggle, del]));
        list.appendChild(el('li', { 'class': 'proj-item' }, kids));
      });
    } catch (err) { handle(err, 'Could not load projects.'); }
  }

  $('#proj-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    say('', '');
    var title = $('#p-title').value.trim();
    var category = $('#p-category').value.trim();
    if (title.length < 2 || title.length > 140) { say('error', 'Enter a project title (2 to 140 characters).'); return; }
    if (category.length < 2 || category.length > 100) { say('error', 'Enter a category (2 to 100 characters).'); return; }

    var file = $('#p-image').files[0];
    var path = null;
    if (file) {
      if (!TYPES[file.type]) { say('error', 'The photo must be a JPG, PNG or WebP image.'); return; }
      if (file.size > 5 * 1024 * 1024) { say('error', 'The photo is larger than 5 MB. Choose a smaller one.'); return; }
      var id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
      path = id + '.' + TYPES[file.type];
    }

    var btn = $('#p-save');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (path) await api.uploadImage(path, file);
      try {
        await api.rest('projects', {
          method: 'POST', auth: true, headers: { Prefer: 'return=minimal' },
          body: {
            title: title, category: category,
            description: $('#p-desc').value.trim(),
            location_label: $('#p-location').value.trim() || null,
            completed_on: $('#p-date').value || null,
            display_order: parseInt($('#p-order').value, 10) || 0,
            is_published: $('#p-publish').checked,
            image_path: path
          }
        });
      } catch (err) {
        if (path) { try { await api.removeImage(path); } catch (_) { /* nothing more to do */ } }
        throw err;
      }
      $('#proj-form').reset();
      say('ok', 'Project saved.');
      loadProjects();
    } catch (err) { handle(err, 'Could not save the project.'); }
    finally { btn.disabled = false; btn.textContent = 'Save project'; }
  });

  /* ---------- Start ---------- */
  var existing = api.getSession();
  if (existing) showApp(existing); else showLogin();
})();
