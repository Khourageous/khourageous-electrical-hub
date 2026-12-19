/* Public website behaviour: main switch, menu, services and projects from the
   database, and the quote form. Everything that comes from the database or from
   visitors is written to the page with textContent, never innerHTML. */
(function () {
  'use strict';

  var cfg = window.KHOURAGEOUS_CONFIG;
  var api = window.KehApi;

  function $(sel, root) { return (root || document).querySelector(sel); }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }

  /* ---------- Main switch ---------- */
  var hero = $('.hero');
  var sw = $('#main-switch');
  var swState = $('#switch-state');

  function setPower(on) {
    hero.setAttribute('data-power', on ? 'on' : 'off');
    sw.setAttribute('aria-pressed', on ? 'true' : 'false');
    swState.textContent = on ? 'On. The lights are on.' : 'Off. Flip it to turn the lights on.';
  }
  if (hero && sw) {
    sw.addEventListener('click', function () { setPower(sw.getAttribute('aria-pressed') !== 'true'); });
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPower(true);
  }

  /* ---------- Mobile menu ---------- */
  var header = $('.site-header');
  var toggle = $('.nav-toggle');
  function closeNav() {
    header.classList.remove('nav-open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  if (header && toggle) {
    toggle.addEventListener('click', function () {
      var open = header.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    $('#site-nav').addEventListener('click', function (e) { if (e.target.tagName === 'A') closeNav(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeNav(); });
  }

  /* ---------- Services (from the database; the HTML list is the fallback) ---------- */
  var serviceSelect = $('#service_requested');

  function renderServices(rows) {
    var list = $('#services-list');
    list.textContent = '';
    rows.forEach(function (r) {
      var li = el('li', { 'class': 'circuit' }, [
        el('h3', { text: r.title }),
        el('p', { text: r.summary || '' }),
        el('a', { 'class': 'btn btn--outline btn--small', href: '#quote', 'data-service': r.title, text: 'Request a quote' })
      ]);
      list.appendChild(li);
    });
  }

  function fillServiceSelect(rows) {
    var current = serviceSelect.value;
    serviceSelect.textContent = '';
    serviceSelect.appendChild(el('option', { value: '', text: 'Choose one' }));
    rows.forEach(function (r) { serviceSelect.appendChild(el('option', { text: r.title })); });
    serviceSelect.appendChild(el('option', { text: 'Not sure yet' }));
    if (current) serviceSelect.value = current;
  }

  async function loadServices() {
    try {
      var rows = await api.rest('services?select=slug,title,summary&is_active=eq.true&order=display_order.asc');
      if (rows && rows.length) { renderServices(rows); fillServiceSelect(rows); }
    } catch (_) { /* keep the built-in list */ }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-service]');
    if (!a) return;
    var wanted = a.getAttribute('data-service');
    Array.prototype.forEach.call(serviceSelect.options, function (o) {
      if (o.text === wanted) serviceSelect.value = o.value || o.text;
    });
  });

  /* ---------- Projects (only published ones are visible to the public) ---------- */
  async function loadProjects() {
    try {
      var rows = await api.rest('projects?select=id,title,category,description,image_path,location_label,completed_on&is_published=eq.true&order=display_order.asc,completed_on.desc.nullslast');
      if (!rows || !rows.length) return;
      var list = $('#projects-list');
      list.textContent = '';
      rows.forEach(function (p) {
        var meta = [p.category, p.location_label, p.completed_on ? String(p.completed_on).slice(0, 4) : '']
          .filter(Boolean).join(', ');
        var kids = [];
        if (p.image_path) {
          kids.push(el('img', { 'class': 'project__img', src: api.publicImageUrl(p.image_path), alt: p.title, loading: 'lazy' }));
        }
        kids.push(el('h3', { text: p.title }));
        if (meta) kids.push(el('p', { 'class': 'project__meta', text: meta }));
        if (p.description) kids.push(el('p', { text: p.description }));
        list.appendChild(el('li', { 'class': 'project' }, kids));
      });
      list.hidden = false;
      $('#projects-empty').hidden = true;
    } catch (_) { /* leave the "being built" message in place */ }
  }

  /* ---------- Quote form ---------- */
  var form = $('#quote-form');
  var statusBox = $('#form-status');
  var submitBtn = $('#submit-btn');

  var LIMITS = {
    full_name: { min: 2, max: 120, msg: 'Enter your name (at least 2 characters).' },
    phone: { min: 7, max: 24, msg: 'Enter a phone number we can reach you on (7 to 24 characters).' },
    location: { min: 2, max: 180, msg: 'Tell us where the job is.' },
    description: { min: 5, max: 3000, msg: 'Describe the job in a few words (at least 5 characters).' }
  };
  var FIELDS = ['full_name', 'phone', 'email', 'customer_type', 'service_requested', 'location', 'description', 'service_consent'];

  function setError(name, msg) {
    var input = form.elements[name];
    var box = $('#err-' + name);
    if (box) box.textContent = msg || '';
    if (input && input.setAttribute) {
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
  }
  function val(name) { return (form.elements[name].value || '').trim(); }

  function validate() {
    var errors = {};
    FIELDS.forEach(function (f) { setError(f, ''); });

    Object.keys(LIMITS).forEach(function (f) {
      var v = val(f);
      if (v.length < LIMITS[f].min || v.length > LIMITS[f].max) errors[f] = LIMITS[f].msg;
    });
    if (!errors.phone && !/^[0-9+ ().-]+$/.test(val('phone'))) {
      errors.phone = 'Use digits only, with spaces, + or - if you need them. For example 025 660 1032.';
    }

    var contact = form.elements.preferred_contact.value;
    var email = val('email');
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      errors.email = 'Enter a valid email address, for example name@example.com.';
    } else if (contact === 'Email' && !email) {
      errors.email = 'Add your email address, because you chose to be contacted by email.';
    }
    if (!val('customer_type')) errors.customer_type = 'Choose the option that describes you.';
    if (!val('service_requested')) errors.service_requested = 'Choose a service, or "Not sure yet".';
    if (!form.elements.service_consent.checked) {
      errors.service_consent = 'Tick this box so we are allowed to contact you about your enquiry.';
    }

    var first = null;
    FIELDS.forEach(function (f) {
      if (errors[f]) { setError(f, errors[f]); if (!first) first = f; }
    });
    return first;
  }

  function showStatus(kind, text) {
    statusBox.setAttribute('data-kind', kind);
    statusBox.textContent = text;
  }

  function showThanks(fullName, contact) {
    var first = fullName.split(/\s+/)[0];
    var how = contact === 'Phone Call' ? 'a phone call' : contact === 'Email' ? 'email' : 'WhatsApp';
    var wrap = $('#quote-wrap');
    wrap.textContent = '';
    var box = el('div', { 'class': 'thanks', tabindex: '-1', role: 'status' }, [
      el('h3', { text: 'Enquiry sent' }),
      el('p', { text: 'Thank you, ' + first + '. We will contact you by ' + how + '.' }),
      el('p', { text: 'Need us sooner? Call or message us on WhatsApp.' }),
      el('div', { 'class': 'hero__cta' }, [
        el('a', { 'class': 'btn btn--primary', href: 'tel:+233256601032', text: 'Call 025 660 1032' }),
        el('a', { 'class': 'btn btn--outline', href: 'https://wa.me/' + cfg.whatsappNumber, rel: 'noopener', text: 'WhatsApp us' })
      ])
    ]);
    wrap.appendChild(box);
    box.focus();
  }

  if (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      showStatus('', '');

      var bad = validate();
      if (bad) {
        var target = form.elements[bad];
        if (target && target.focus) target.focus();
        showStatus('error', 'Please fix the highlighted fields and send again.');
        return;
      }

      var fullName = val('full_name');
      var contact = form.elements.preferred_contact.value;

      // Spam trap: real visitors never see or fill this hidden field.
      if (form.elements.fax_ref.value) { showThanks(fullName, contact); return; }

      var payload = {
        full_name: fullName,
        phone: val('phone'),
        email: val('email') || null,
        customer_type: val('customer_type'),
        service_requested: val('service_requested'),
        location: val('location'),
        description: val('description'),
        preferred_contact: contact,
        preferred_timing: val('preferred_timing') || null,
        service_consent: true,
        marketing_consent: form.elements.marketing_consent.checked,
        privacy_policy_version: cfg.privacyPolicyVersion,
        source: 'website'
      };

      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending…';
      try {
        await api.rest('enquiries', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: payload });
        showThanks(fullName, contact);
      } catch (err) {
        var tooMany = err && err.status === 429;
        showStatus('error', tooMany
          ? 'Too many requests from your connection. Please wait a few minutes and try again, or call or WhatsApp us.'
          : 'We could not send your enquiry. Check your internet connection and try again, or call or WhatsApp us on 025 660 1032.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send enquiry';
      }
    });
  }

  loadServices();
  loadProjects();
})();
