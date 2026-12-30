/* FieldQuote — client-side estimate & invoice builder. No server, data stays in localStorage. */
(function () {
  'use strict';

  var CFG = window.FIELDQUOTE_CONFIG || {};
  var KEY = 'fieldquote.v1';
  var FREE_LIMIT = CFG.FREE_SAVED_JOBS || 3;
  var DEFAULT_ACCENT = '#D97706';
  var $ = function (id) { return document.getElementById(id); };
  var CATS = ['Labor', 'Materials', 'Flat Rate'];
  var STATUSES = ['Draft', 'Sent', 'Deposit Paid', 'Paid'];

  /* ---------------- state ---------------- */
  var state = load();
  var doc = null; // document currently open in the builder

  function defaults() {
    return {
      pro: false,
      business: { name: '', phone: '', email: '', address: '', license: '', logo: '', color: DEFAULT_ACCENT },
      clients: [], priceBook: [], jobs: [],
      seq: { estimate: 1001, invoice: 1001 },
      currentId: null, draft: null
    };
  }
  function load() {
    var d = defaults();
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        d = Object.assign(d, s);
        d.business = Object.assign(defaults().business, s.business || {});
        d.seq = Object.assign(defaults().seq, s.seq || {});
        ['clients', 'priceBook', 'jobs'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
      }
    } catch (e) { /* corrupt storage: start fresh */ }
    return d;
  }
  function save() {
    state.draft = doc;
    state.currentId = doc && doc.saved ? doc.id : null;
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('Could not save on this device (storage full or blocked).'); }
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function todayISO(offsetDays) {
    var d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function addDays(iso, n) {
    var p = (iso || todayISO()).split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var p = iso.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function money(n) { return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pctLabel(p) { return p ? '(' + (+p.toFixed(2)) + '%)' : ''; }

  function newItem() { return { id: uid(), category: 'Labor', description: '', qty: 1, price: '' }; }
  function newDoc(type) {
    type = type || 'estimate';
    var n = state.seq[type]++;
    return {
      id: uid(), saved: false, type: type,
      number: (type === 'invoice' ? 'INV-' : 'EST-') + n,
      date: todayISO(), due: addDays(todayISO(), 30), status: 'Draft',
      client: { name: '', phone: '', email: '' }, jobTitle: '', jobAddress: '',
      items: [newItem()], markup: '', tax: '', deposit: '',
      terms: 'Due on Receipt', termsCustom: '', notes: ''
    };
  }

  /* ---------------- calculations ---------------- */
  function lineTotal(it) { return round2(num(it.qty) * num(it.price)); }
  function calc(d) {
    var subtotal = round2(d.items.reduce(function (s, it) { return s + lineTotal(it); }, 0));
    var markupPct = Math.max(0, num(d.markup)), taxPct = Math.max(0, num(d.tax));
    var depPct = Math.min(100, Math.max(0, num(d.deposit)));
    var markup = round2(subtotal * markupPct / 100);
    var tax = round2((subtotal + markup) * taxPct / 100);
    var total = round2(subtotal + markup + tax);
    var deposit = round2(total * depPct / 100);
    var balance;
    if (d.status === 'Paid') balance = 0;
    else if (d.status === 'Deposit Paid') balance = round2(total - deposit);
    else balance = total;
    return { subtotal: subtotal, markupPct: markupPct, markup: markup, taxPct: taxPct, tax: tax, total: total, depPct: depPct, deposit: deposit, balance: balance };
  }
  function isOverdue(d) {
    return d.type === 'invoice' && d.status !== 'Paid' && !!d.due && d.due < todayISO();
  }
  function amountOwed(d) {
    if (d.status === 'Paid') return 0;
    var c = calc(d);
    return d.status === 'Deposit Paid' ? c.balance : c.total;
  }
  function termsText(d) { return d.terms === 'custom' ? (d.termsCustom || '') : d.terms; }

  /* ---------------- toast ---------------- */
  var toastTimer;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2800);
  }

  /* ---------------- builder rendering ---------------- */
  var BIZ = { 'biz-name': 'name', 'biz-phone': 'phone', 'biz-email': 'email', 'biz-address': 'address', 'biz-license': 'license' };

  function fillBusiness() {
    Object.keys(BIZ).forEach(function (id) { $(id).value = state.business[BIZ[id]] || ''; });
    $('brand-color').value = state.business.color || DEFAULT_ACCENT;
    renderLogo();
  }
  function renderLogo() {
    var img = $('logo-preview'), has = state.pro && !!state.business.logo;
    img.hidden = !has; $('btn-logo-remove').hidden = !has;
    if (has) img.src = state.business.logo;
  }

  function renderDoc() {
    $('type-estimate').classList.toggle('active', doc.type === 'estimate');
    $('type-invoice').classList.toggle('active', doc.type === 'invoice');
    $('doc-number-label').textContent = doc.number;
    $('doc-number').value = doc.number;
    $('doc-date').value = doc.date;
    $('doc-due').value = doc.due;
    $('due-label').textContent = doc.type === 'invoice' ? 'Due date' : 'Valid until';
    $('doc-status').value = doc.status;
    $('btn-convert').hidden = doc.type !== 'estimate';
    $('cl-name').value = doc.client.name; $('cl-phone').value = doc.client.phone; $('cl-email').value = doc.client.email;
    $('job-title').value = doc.jobTitle; $('job-address').value = doc.jobAddress;
    $('markup').value = doc.markup; $('tax').value = doc.tax; $('deposit').value = doc.deposit;
    $('terms').value = doc.terms; $('terms-custom').value = doc.termsCustom;
    $('terms-custom-wrap').hidden = doc.terms !== 'custom';
    $('notes').value = doc.notes;
    $('saved-note').textContent = doc.saved ? 'Saved' : 'Not saved yet';
    renderItems();
    renderTotals();
    renderStatusBadge();
  }
  function renderStatusBadge() {
    var b = $('doc-status-badge');
    var od = isOverdue(doc);
    b.textContent = od ? 'Overdue' : doc.status;
    b.className = 'badge ' + (od ? 'overdue' : ({ 'Sent': 'sent', 'Deposit Paid': 'deposit', 'Paid': 'paid' }[doc.status] || ''));
  }

  function renderItems() {
    var box = $('items');
    box.innerHTML = doc.items.map(function (it, i) {
      return '<div class="item" data-id="' + it.id + '">' +
        '<label class="f-cat">Category<select data-f="category">' + CATS.map(function (c) { return '<option' + (c === it.category ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
        '<label class="f-desc">Description<input data-f="description" type="text" value="' + esc(it.description) + '" placeholder="Work or material"></label>' +
        '<label class="f-qty">Qty<input data-f="qty" type="number" inputmode="decimal" min="0" step="any" value="' + esc(it.qty) + '"></label>' +
        '<label class="f-price">Unit price<input data-f="price" type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(it.price) + '" placeholder="0.00"></label>' +
        '<div class="f-total"><label>Line total<span class="lt" data-lt>' + money(lineTotal(it)) + '</span></label></div>' +
        '<button type="button" class="rm" data-rm aria-label="Remove line item ' + (i + 1) + '">×</button>' +
        '</div>';
    }).join('');
  }

  function renderTotals() {
    var c = calc(doc);
    $('t-subtotal').textContent = money(c.subtotal);
    $('t-markup').textContent = money(c.markup);
    $('t-markup-pct').textContent = pctLabel(c.markupPct);
    $('t-tax').textContent = money(c.tax);
    $('t-tax-pct').textContent = pctLabel(c.taxPct);
    $('t-total').textContent = money(c.total);
    $('t-deposit').textContent = money(c.deposit);
    $('t-deposit-pct').textContent = pctLabel(c.depPct);
    $('t-balance').textContent = money(c.balance);
    $('row-markup').hidden = !c.markupPct;
    $('row-tax').hidden = !c.taxPct;
    $('balance-hint').textContent = doc.status === 'Paid' ? 'Marked Paid — nothing left to collect.'
      : doc.status === 'Deposit Paid' ? 'Deposit received. Balance Due = Total minus the deposit.'
      : 'Balance Due is the full total until the deposit is marked received.';
    doc.items.forEach(function (it) {
      var row = document.querySelector('.item[data-id="' + it.id + '"] [data-lt]');
      if (row) row.textContent = money(lineTotal(it));
    });
  }

  /* ---------------- saving jobs ---------------- */
  function snapshot() { return JSON.parse(JSON.stringify(doc)); }
  function findJob(id) { for (var i = 0; i < state.jobs.length; i++) if (state.jobs[i].id === id) return state.jobs[i]; return null; }

  function saveJob(silent) {
    var idx = -1;
    state.jobs.forEach(function (j, i) { if (j.id === doc.id) idx = i; });
    if (idx === -1 && !state.pro && state.jobs.length >= FREE_LIMIT) {
      openPro('Free saves up to ' + FREE_LIMIT + ' jobs. Pro unlocks unlimited saved jobs.');
      return false;
    }
    doc.saved = true;
    var snap = snapshot();
    snap.updated = Date.now();
    if (idx === -1) state.jobs.unshift(snap); else state.jobs[idx] = snap;
    save();
    $('saved-note').textContent = 'Saved';
    if (!silent) toast(doc.number + ' saved');
    return true;
  }
  function syncSaved() { if (doc.saved && findJob(doc.id)) saveJob(true); else save(); }

  function loadJob(id) {
    var j = findJob(id);
    if (!j) return;
    doc = JSON.parse(JSON.stringify(j));
    doc.saved = true;
    save(); renderDoc(); showView('builder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function convertToInvoice() {
    if (doc.type !== 'estimate') return;
    var oldId = doc.id, wasSaved = doc.saved;
    doc.type = 'invoice';
    doc.number = 'INV-' + state.seq.invoice++;
    doc.due = addDays(todayISO(), doc.terms === 'Net 15' ? 15 : 30);
    if (doc.terms === 'Due on Receipt') doc.due = todayISO();
    if (doc.status === 'Draft') doc.status = 'Sent';
    if (wasSaved) {
      // keep the estimate on file, save the invoice as a new job
      doc.id = uid(); doc.saved = false;
      if (!state.pro && state.jobs.length >= FREE_LIMIT) {
        save(); renderDoc();
        toast('Converted to ' + doc.number + '. Free limit reached, so the invoice was not saved.');
        return;
      }
      saveJob(true);
    } else {
      save();
    }
    renderDoc();
    toast('Converted to invoice ' + doc.number);
  }

  /* ---------------- tracker ---------------- */
  function renderTracker() {
    var owed = 0, odCount = 0, odAmt = 0, paid = 0;
    state.jobs.forEach(function (j) {
      if (j.type !== 'invoice') return;
      if (j.status === 'Paid') { paid += calc(j).total; return; }
      var a = amountOwed(j);
      owed += a;
      if (isOverdue(j)) { odCount++; odAmt += a; }
    });
    $('s-owed').textContent = money(round2(owed));
    $('s-overdue').textContent = odCount + ' · ' + money(round2(odAmt));
    $('s-paid').textContent = money(round2(paid));
    $('jobs-count').textContent = '(' + state.jobs.length + (state.pro ? '' : ' of ' + FREE_LIMIT + ' free') + ')';
    $('free-limit-note').textContent = state.pro ? 'Tap a job to open it. Totals count invoices only.' : 'Free saves up to ' + FREE_LIMIT + ' jobs. Pro unlocks unlimited jobs and backups.';

    var list = $('jobs-list');
    if (!state.jobs.length) { list.innerHTML = '<div class="empty">No saved jobs yet. Build an estimate or invoice and tap Save Job.</div>'; return; }
    list.innerHTML = state.jobs.map(function (j) {
      var c = calc(j), od = isOverdue(j);
      var badge = od ? '<span class="badge overdue">Overdue</span>' : '<span class="badge ' + ({ 'Sent': 'sent', 'Deposit Paid': 'deposit', 'Paid': 'paid' }[j.status] || '') + '">' + esc(j.status) + '</span>';
      var showBal = j.status === 'Deposit Paid';
      return '<div class="job' + (od ? ' overdue' : '') + '" data-id="' + j.id + '">' +
        '<div class="job-main" data-open><div class="job-title">' + esc(j.number) + ' ' + badge + ' <span class="badge">' + (j.type === 'invoice' ? 'Invoice' : 'Estimate') + '</span></div>' +
        '<div class="job-sub">' + esc(j.client.name || 'No client name') + (j.jobTitle ? ' · ' + esc(j.jobTitle) : '') + '</div>' +
        '<div class="job-sub">' + (j.type === 'invoice' ? 'Due ' : 'Valid until ') + esc(fmtDate(j.due)) + '</div></div>' +
        '<div class="job-amt">' + money(c.total) + (showBal ? '<small>Balance ' + money(c.balance) + '</small>' : '') + '</div>' +
        '<div class="job-actions"><select data-status aria-label="Status for ' + esc(j.number) + '">' + STATUSES.map(function (s) { return '<option' + (s === j.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
        '<span class="spacer"></span><button type="button" class="btn btn-ghost" data-open>Open</button>' +
        '<button type="button" class="btn btn-danger" data-del>Delete</button></div></div>';
    }).join('');
  }

  /* ---------------- views ---------------- */
  var currentView = 'builder';
  function showView(v) {
    currentView = v;
    $('view-builder').hidden = v !== 'builder';
    $('view-tracker').hidden = v !== 'tracker';
    $('tab-builder').classList.toggle('active', v === 'builder');
    $('tab-tracker').classList.toggle('active', v === 'tracker');
    $('actionbar').style.display = v === 'builder' ? '' : 'none';
    if (v === 'tracker') renderTracker();
  }

  /* ---------------- Pro ---------------- */
  function setPro(on) {
    state.pro = !!on;
    if (state.pro) scheduleReviewPrompt(3500);
    document.body.classList.toggle('is-pro', state.pro);
    $('btn-pro').textContent = state.pro ? 'Pro ✓' : 'Pro · ' + (CFG.PRICE_DISPLAY || '$19');
    renderLogo();
    save();
  }
  function requirePro(reason) { if (state.pro) return true; openPro(reason); return false; }

  var purchaseTracked = false;
  function trackCheckout() {
    try {
      if (typeof gtag === 'function') {
        gtag('event', 'begin_checkout', { currency: 'USD', value: 19, items: [{ item_id: 'fieldquote_pro', item_name: 'FieldQuote Pro' }] });
      }
    } catch (e) { /* Analytics must not interrupt checkout. */ }
  }
  function trackPurchase() {
    try {
      var key = 'fieldquote.purchaseTracked';
      var seen = purchaseTracked;
      try { seen = seen || sessionStorage.getItem(key) === '1'; } catch (e) {}
      if (seen) return;
      if (typeof gtag === 'function') {
        gtag('event', 'purchase', { currency: 'USD', value: 19, transaction_id: 'fieldquote_' + Date.now(), items: [{ item_id: 'fieldquote_pro', item_name: 'FieldQuote Pro' }] });
        purchaseTracked = true;
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
      }
    } catch (e) { /* Analytics must not interrupt unlocking. */ }
  }

  function stripeReady() {
    var u = CFG.STRIPE_PAYMENT_LINK || '';
    return /^https:\/\//.test(u) && u.indexOf('REPLACE_WITH') === -1;
  }
  function syncCheckout() {
    var ready = stripeReady();
    var note = $('pro-checkout-note');
    $('pro-buy').hidden = !ready;
    note.hidden = ready;
    if (ready) {
      $('pro-buy').href = CFG.STRIPE_PAYMENT_LINK;
      note.textContent = '';
    } else {
      note.textContent = 'Checkout coming online — enter your unlock code below.';
    }
    return ready;
  }
  function openModal(id) { $(id).hidden = false; document.body.style.overflow = 'hidden'; }
  function closeModals() { $('pro-modal').hidden = true; $('list-modal').hidden = true; document.body.style.overflow = ''; }
  var PRO_CODE_KEY = 'fieldquote_pro_code';
  function getProCode() { try { return localStorage.getItem(PRO_CODE_KEY) || ''; } catch (e) { return ''; } }
  function showUnlockBanner(code) {
    var b = $('unlock-banner'), el = $('saved-unlock-code');
    var c = String(code || getProCode() || '').trim().toUpperCase();
    if (!b || !el || !c) return;
    el.textContent = c;
    b.hidden = false;
  }
  function openPro(reason) {
    if (state.pro) { showUnlockBanner(getProCode()); toast('Pro is unlocked on this device.'); return; }
    var r = $('pro-reason'); r.hidden = !reason; r.textContent = reason || '';
    var ready = syncCheckout();
    $('unlock-msg').textContent = ''; $('unlock-msg').className = 'unlock-msg';
    openModal('pro-modal');
  }

  function sha256Hex(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.reject(new Error('no crypto'));
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function checkCode(code) {
    var c = String(code || '').trim().toUpperCase();
    if (!c) return Promise.resolve(false);
    var hashes = (CFG.PRO_UNLOCK_CODE_HASHES || []).map(function (h) { return String(h).toLowerCase(); });
    return sha256Hex(c).then(function (h) { return hashes.indexOf(h) !== -1; });
  }
  function tryUnlock(code) {
    return checkCode(code).then(function (ok) {
      if (ok) {
        try { localStorage.setItem(PRO_CODE_KEY, String(code || '').trim().toUpperCase()); } catch (e) {}
        setPro(true);
        renderTracker();
        showUnlockBanner(code);
      }
      return ok;
    });
  }
  function handleRedirectUnlock() {
    var params = new URLSearchParams(location.search);
    var code = window.__MC_PENDING_UNLOCK || params.get('unlock'); window.__MC_PENDING_UNLOCK = null;
    if (!code) return;
    tryUnlock(code).then(function (ok) {
      if (ok) { toast('Pro unlocked. Thanks for your purchase!'); trackPurchase(); }
      params.delete('unlock');
      var q = params.toString();
      history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
    }).catch(function () {});
  }

  /* ---------------- logo ---------------- */
  function handleLogo(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 400, scale = Math.min(1, max / Math.max(img.width, img.height));
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * scale));
        cv.height = Math.max(1, Math.round(img.height * scale));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        var isPng = /png|webp/i.test(file.type);
        state.business.logo = isPng ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.88);
        state.business.logoW = cv.width; state.business.logoH = cv.height;
        save(); renderLogo(); toast('Logo saved');
      };
      img.onerror = function () { toast('That image could not be read.'); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- saved clients & price book ---------------- */
  function openList(kind) {
    var body = $('list-body'), form = $('pb-form');
    form.hidden = kind !== 'pricebook';
    if (kind === 'clients') {
      $('list-title').textContent = 'Saved Clients';
      body.innerHTML = state.clients.length ? '<div class="pick-list">' + state.clients.map(function (c) {
        return '<div class="pick" data-id="' + esc(c.id) + '"><div class="info"><strong>' + esc(c.name || 'Unnamed') + '</strong><span>' + esc([c.phone, c.email].filter(Boolean).join(' · ')) + '</span></div>' +
          '<button type="button" class="btn btn-dark" data-use-client>Use</button><button type="button" class="btn btn-danger" data-del-client aria-label="Delete client">×</button></div>';
      }).join('') + '</div>' : '<div class="empty">No saved clients yet. Fill in a client and tap Save Client.</div>';
    } else {
      $('list-title').textContent = 'Price Book';
      body.innerHTML = state.priceBook.length ? '<div class="pick-list">' + state.priceBook.map(function (p) {
        return '<div class="pick" data-id="' + esc(p.id) + '"><div class="info"><strong>' + esc(p.description) + '</strong><span>' + esc(p.category) + ' · ' + money(num(p.price)) + '</span></div>' +
          '<button type="button" class="btn btn-dark" data-use-pb>Add</button><button type="button" class="btn btn-danger" data-del-pb aria-label="Delete price book item">×</button></div>';
      }).join('') + '</div>' : '<div class="empty">Your price book is empty. Add your common services and materials below.</div>';
    }
    openModal('list-modal');
  }

  /* ---------------- document output ---------------- */
  function bizLines() {
    var b = state.business, out = [];
    if (b.address) out.push(b.address);
    var contact = [b.phone, b.email].filter(Boolean).join(' · ');
    if (contact) out.push(contact);
    if (b.license) out.push('License #' + b.license);
    return out;
  }
  function accent() { return state.pro && state.business.color ? state.business.color : DEFAULT_ACCENT; }
  function useLogo() { return state.pro && !!state.business.logo; }

  function buildPrintSheet() {
    var c = calc(doc), b = state.business;
    var rows = doc.items.filter(function (it) { return it.description || num(it.price); }).map(function (it) {
      return '<tr><td>' + esc(it.category) + '</td><td>' + esc(it.description) + '</td><td class="num">' + esc(it.qty) + '</td><td class="num">' + money(num(it.price)) + '</td><td class="num">' + money(lineTotal(it)) + '</td></tr>';
    }).join('');
    var client = [doc.client.name, doc.jobAddress, [doc.client.phone, doc.client.email].filter(Boolean).join(' · ')].filter(Boolean);
    var html = '<div class="ps" style="--ps-accent:' + esc(accent()) + '">' +
      '<div class="ps-head"><div>' + (useLogo() ? '<img class="ps-logo" src="' + b.logo + '" alt="">' : '') +
      '<div class="ps-biz"><strong>' + esc(b.name || 'Your Business') + '</strong>\n' + esc(bizLines().join('\n')) + '</div></div>' +
      '<div class="ps-type"><h1>' + (doc.type === 'invoice' ? 'INVOICE' : 'ESTIMATE') + '</h1>' +
      '<div><strong>' + esc(doc.number) + '</strong></div><div>Date: ' + esc(fmtDate(doc.date)) + '</div>' +
      '<div>' + (doc.type === 'invoice' ? 'Due: ' : 'Valid until: ') + esc(fmtDate(doc.due)) + '</div></div></div>' +
      '<div class="ps-meta"><div><h3>' + (doc.type === 'invoice' ? 'Bill to' : 'Prepared for') + '</h3>' + esc(client.join('\n')).replace(/\n/g, '<br>') + '</div>' +
      (doc.jobTitle ? '<div style="text-align:right"><h3>Job</h3>' + esc(doc.jobTitle) + '</div>' : '') + '</div>' +
      '<table><thead><tr><th>Type</th><th>Description</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="ps-totals"><div><span>Subtotal</span><span>' + money(c.subtotal) + '</span></div>' +
      (c.markupPct ? '<div><span>Markup ' + pctLabel(c.markupPct) + '</span><span>' + money(c.markup) + '</span></div>' : '') +
      (c.taxPct ? '<div><span>Tax ' + pctLabel(c.taxPct) + '</span><span>' + money(c.tax) + '</span></div>' : '') +
      '<div class="g"><span>Total</span><span>' + money(c.total) + '</span></div>' +
      (c.depPct ? '<div><span>Deposit Due ' + pctLabel(c.depPct) + '</span><span>' + money(c.deposit) + '</span></div>' : '') +
      '<div class="b"><span>Balance Due</span><span>' + money(c.balance) + '</span></div></div>' +
      (termsText(doc) ? '<div class="ps-notes"><h3>Payment terms</h3>' + esc(termsText(doc)) + '</div>' : '') +
      (doc.notes ? '<div class="ps-notes"><h3>Notes / Scope of work</h3>' + esc(doc.notes) + '</div>' : '') +
      (state.pro ? '' : '<div class="ps-foot">' + esc(CFG.WATERMARK_TEXT || 'Made with FieldQuote') + '</div>') +
      '</div>';
    $('print-sheet').innerHTML = html;
  }
  function printDoc() { buildPrintSheet(); window.print(); }

  function hexRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return [217, 119, 6];
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function downloadPDF() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      toast('PDF library unavailable (offline?). Opening Print / Save PDF instead.');
      printDoc();
      return;
    }
    try {
      var pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
      var W = 612, H = 792, M = 40, y = 46;
      var acc = hexRgb(accent()), b = state.business, c = calc(doc);
      var ink = [17, 24, 39], gray = [75, 85, 99];

      if (useLogo()) {
        try {
          var lw = state.business.logoW || 400, lh = state.business.logoH || 200;
          var s = Math.min(150 / lw, 60 / lh);
          pdf.addImage(b.logo, b.logo.indexOf('image/png') !== -1 ? 'PNG' : 'JPEG', M, y - 8, lw * s, lh * s);
          y += lh * s + 6;
        } catch (e) { /* skip bad logo */ }
      }
      var topY = y;
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor.apply(pdf, ink);
      pdf.text(b.name || 'Your Business', M, y + 6);
      y += 22;
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9.5); pdf.setTextColor.apply(pdf, gray);
      bizLines().forEach(function (l) {
        pdf.splitTextToSize(l, 320).forEach(function (part) { pdf.text(part, M, y); y += 13; });
      });

      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(26); pdf.setTextColor.apply(pdf, acc);
      pdf.text(doc.type === 'invoice' ? 'INVOICE' : 'ESTIMATE', W - M, topY + 14, { align: 'right' });
      pdf.setFontSize(10); pdf.setTextColor.apply(pdf, ink);
      pdf.text(doc.number, W - M, topY + 32, { align: 'right' });
      pdf.setFont('helvetica', 'normal');
      pdf.text('Date: ' + fmtDate(doc.date), W - M, topY + 46, { align: 'right' });
      pdf.text((doc.type === 'invoice' ? 'Due: ' : 'Valid until: ') + fmtDate(doc.due), W - M, topY + 60, { align: 'right' });

      y = Math.max(y, topY + 70) + 6;
      pdf.setDrawColor.apply(pdf, acc); pdf.setLineWidth(2.5); pdf.line(M, y, W - M, y);
      y += 22;

      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(107, 114, 128);
      pdf.text(doc.type === 'invoice' ? 'BILL TO' : 'PREPARED FOR', M, y);
      if (doc.jobTitle) pdf.text('JOB', W - M, y, { align: 'right' });
      y += 14;
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10.5); pdf.setTextColor.apply(pdf, ink);
      var cy = y;
      [doc.client.name, doc.jobAddress, [doc.client.phone, doc.client.email].filter(Boolean).join('  ·  ')].filter(Boolean).forEach(function (l, i) {
        pdf.setFont('helvetica', i === 0 ? 'bold' : 'normal');
        pdf.splitTextToSize(l, 320).forEach(function (part) { pdf.text(part, M, cy); cy += 14; });
      });
      if (doc.jobTitle) { pdf.setFont('helvetica', 'normal'); pdf.splitTextToSize(doc.jobTitle, 200).forEach(function (part, i) { pdf.text(part, W - M, y + i * 14, { align: 'right' }); }); }
      y = Math.max(cy, y + 14) + 12;

      // table
      var cols = [M + 6, M + 70, 370, 440, W - M - 6];
      function tableHead() {
        pdf.setFillColor.apply(pdf, ink); pdf.rect(M, y, W - 2 * M, 20, 'F');
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(255, 255, 255);
        pdf.text('Type', cols[0], y + 13.5); pdf.text('Description', cols[1], y + 13.5);
        pdf.text('Qty', cols[2], y + 13.5, { align: 'right' }); pdf.text('Unit price', cols[3] + 30, y + 13.5, { align: 'right' });
        pdf.text('Amount', cols[4], y + 13.5, { align: 'right' });
        y += 20;
      }
      function pageBreak(need) { if (y + need > H - 60) { pdf.addPage(); y = 46; return true; } return false; }
      tableHead();
      pdf.setFontSize(9.5);
      doc.items.filter(function (it) { return it.description || num(it.price); }).forEach(function (it) {
        var lines = pdf.splitTextToSize(it.description || '', 290);
        var rh = Math.max(20, lines.length * 12 + 8);
        if (pageBreak(rh)) tableHead();
        pdf.setFont('helvetica', 'normal'); pdf.setTextColor.apply(pdf, ink);
        pdf.text(it.category, cols[0], y + 13.5);
        lines.forEach(function (l, i) { pdf.text(l, cols[1], y + 13.5 + i * 12); });
        pdf.text(String(it.qty), cols[2], y + 13.5, { align: 'right' });
        pdf.text(money(num(it.price)), cols[3] + 30, y + 13.5, { align: 'right' });
        pdf.text(money(lineTotal(it)), cols[4], y + 13.5, { align: 'right' });
        y += rh;
        pdf.setDrawColor(229, 231, 235); pdf.setLineWidth(0.6); pdf.line(M, y, W - M, y);
      });

      y += 14;
      pageBreak(130);
      var lx = 360, rx = W - M - 4;
      function trow(label, val, bold, size, color) {
        pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size || 10);
        pdf.setTextColor.apply(pdf, color || ink);
        pdf.text(label, lx, y); pdf.text(val, rx, y, { align: 'right' });
        y += (size || 10) + 7;
      }
      trow('Subtotal', money(c.subtotal));
      if (c.markupPct) trow('Markup ' + pctLabel(c.markupPct), money(c.markup));
      if (c.taxPct) trow('Tax ' + pctLabel(c.taxPct), money(c.tax));
      pdf.setDrawColor.apply(pdf, ink); pdf.setLineWidth(1.2); pdf.line(lx, y - 8, rx, y - 8);
      y += 4;
      trow('Total', money(c.total), true, 12.5);
      if (c.depPct) trow('Deposit Due ' + pctLabel(c.depPct), money(c.deposit));
      trow('Balance Due', money(c.balance), true, 12, acc);

      function block(title, text) {
        if (!text) return;
        y += 8; pageBreak(50);
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(107, 114, 128);
        pdf.text(title, M, y); y += 13;
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor.apply(pdf, ink);
        String(text).split('\n').forEach(function (para) {
          pdf.splitTextToSize(para, W - 2 * M).forEach(function (l) { pageBreak(14); pdf.text(l, M, y); y += 13; });
        });
      }
      block('PAYMENT TERMS', termsText(doc));
      block('NOTES / SCOPE OF WORK', doc.notes);

      if (!state.pro) {
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(156, 163, 175);
        pdf.text(CFG.WATERMARK_TEXT || 'Made with FieldQuote', W / 2, H - 28, { align: 'center' });
      }

      var fname = (doc.number || 'document').replace(/[^\w-]+/g, '_') + (doc.client.name ? '-' + doc.client.name.replace(/[^\w]+/g, '_') : '') + '.pdf';
      pdf.save(fname);
      window.__fqLastPdf = { name: fname, pages: pdf.getNumberOfPages() };
      toast('PDF downloaded: ' + fname);
    } catch (err) {
      console.error(err);
      toast('PDF download failed. Opening Print / Save PDF instead.');
      printDoc();
    }
  }

  /* ---------------- backup ---------------- */
  function exportBackup() {
    if (!requirePro('JSON backup export & import is a Pro feature.')) return;
    var data = { app: 'FieldQuote', version: 1, exported: new Date().toISOString(), business: state.business, clients: state.clients, priceBook: state.priceBook, jobs: state.jobs, seq: state.seq };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'fieldquote-backup-' + todayISO() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('Backup exported');
  }
  function importBackup(file) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = JSON.parse(r.result);
        if (!d || d.app !== 'FieldQuote') throw new Error('bad');
        if (!confirm('Import this backup? It replaces the jobs, clients and price book saved on this device.')) return;
        if (d.business) state.business = Object.assign(defaults().business, d.business);
        ['clients', 'priceBook', 'jobs'].forEach(function (k) { if (Array.isArray(d[k])) state[k] = d[k]; });
        if (d.seq) state.seq = Object.assign(state.seq, d.seq);
        doc = newDoc('estimate');
        save(); fillBusiness(); renderDoc(); renderTracker();
        toast('Backup imported: ' + state.jobs.length + ' jobs');
      } catch (e) { toast('That file is not a FieldQuote backup.'); }
    };
    r.readAsText(file);
  }

  /* ---------------- events ---------------- */
  function bind() {
    // business
    Object.keys(BIZ).forEach(function (id) {
      $(id).addEventListener('input', function () { state.business[BIZ[id]] = this.value; save(); });
    });
    $('brand-color').addEventListener('input', function () {
      if (!state.pro) { this.value = state.business.color || DEFAULT_ACCENT; openPro('Brand color is a Pro feature.'); return; }
      state.business.color = this.value; save();
    });
    $('brand-color').addEventListener('click', function (e) { if (!state.pro) { e.preventDefault(); openPro('Brand color is a Pro feature.'); } });
    $('btn-logo').addEventListener('click', function () { if (requirePro('Adding your logo is a Pro feature.')) $('logo-input').click(); });
    $('logo-input').addEventListener('change', function () { handleLogo(this.files[0]); this.value = ''; });
    $('btn-logo-remove').addEventListener('click', function () { state.business.logo = ''; save(); renderLogo(); });

    // doc type
    ['estimate', 'invoice'].forEach(function (t) {
      $('type-' + t).addEventListener('click', function () {
        if (doc.type === t) return;
        if (!doc.saved && !doc.client.name && !doc.items.some(function (it) { return it.description; })) {
          doc = newDoc(t);
        } else {
          doc.type = t;
          if (/^(EST|INV)-\d+$/.test(doc.number)) doc.number = (t === 'invoice' ? 'INV-' : 'EST-') + doc.number.split('-')[1];
        }
        syncSaved(); renderDoc();
      });
    });

    var map = {
      'doc-number': function (v) { doc.number = v; $('doc-number-label').textContent = v; },
      'doc-date': function (v) { doc.date = v; },
      'doc-due': function (v) { doc.due = v; },
      'doc-status': function (v) { doc.status = v; },
      'cl-name': function (v) { doc.client.name = v; },
      'cl-phone': function (v) { doc.client.phone = v; },
      'cl-email': function (v) { doc.client.email = v; },
      'job-title': function (v) { doc.jobTitle = v; },
      'job-address': function (v) { doc.jobAddress = v; },
      'markup': function (v) { doc.markup = v; },
      'tax': function (v) { doc.tax = v; },
      'deposit': function (v) { doc.deposit = v; },
      'terms': function (v) { doc.terms = v; $('terms-custom-wrap').hidden = v !== 'custom'; },
      'terms-custom': function (v) { doc.termsCustom = v; },
      'notes': function (v) { doc.notes = v; }
    };
    Object.keys(map).forEach(function (id) {
      var ev = $(id).tagName === 'SELECT' ? 'change' : 'input';
      $(id).addEventListener(ev, function () { map[id](this.value); renderTotals(); renderStatusBadge(); syncSaved(); });
    });

    // line items
    $('items').addEventListener('input', function (e) {
      var f = e.target.getAttribute('data-f'); if (!f) return;
      var id = e.target.closest('.item').getAttribute('data-id');
      doc.items.forEach(function (it) { if (it.id === id) it[f] = e.target.value; });
      renderTotals(); syncSaved();
    });
    $('items').addEventListener('change', function (e) {
      if (e.target.getAttribute('data-f') !== 'category') return;
      var id = e.target.closest('.item').getAttribute('data-id');
      doc.items.forEach(function (it) { if (it.id === id) it.category = e.target.value; });
      syncSaved();
    });
    $('items').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-rm]'); if (!btn) return;
      var id = btn.closest('.item').getAttribute('data-id');
      doc.items = doc.items.filter(function (it) { return it.id !== id; });
      if (!doc.items.length) doc.items.push(newItem());
      renderItems(); renderTotals(); syncSaved();
    });
    $('btn-add-item').addEventListener('click', function () {
      doc.items.push(newItem()); renderItems(); syncSaved();
      var last = $('items').lastElementChild.querySelector('[data-f="description"]'); if (last) last.focus();
    });

    // actions
    $('btn-new').addEventListener('click', function () {
      if (!doc.saved && (doc.client.name || doc.items.some(function (it) { return it.description; })) && !confirm('Start a new document? Unsaved changes on this one will be lost.')) return;
      doc = newDoc('estimate'); save(); renderDoc();
    });
    $('btn-save').addEventListener('click', function () { saveJob(false); });
    $('ab-save').addEventListener('click', function () { saveJob(false); });
    $('btn-convert').addEventListener('click', convertToInvoice);
    $('btn-pdf').addEventListener('click', downloadPDF);
    $('ab-pdf').addEventListener('click', downloadPDF);
    $('btn-print').addEventListener('click', printDoc);
    $('ab-print').addEventListener('click', printDoc);
    window.addEventListener('beforeprint', buildPrintSheet);

    // tabs
    $('tab-builder').addEventListener('click', function () { showView('builder'); });
    $('tab-tracker').addEventListener('click', function () { showView('tracker'); });

    // tracker
    $('jobs-list').addEventListener('click', function (e) {
      var row = e.target.closest('.job'); if (!row) return;
      var id = row.getAttribute('data-id');
      if (e.target.closest('[data-del]')) {
        var j = findJob(id);
        if (confirm('Delete ' + (j ? j.number : 'this job') + '?')) {
          state.jobs = state.jobs.filter(function (x) { return x.id !== id; });
          if (doc.id === id) doc.saved = false;
          save(); renderTracker(); renderDoc();
        }
        return;
      }
      if (e.target.closest('[data-open]')) loadJob(id);
    });
    $('jobs-list').addEventListener('change', function (e) {
      if (!e.target.matches('[data-status]')) return;
      var id = e.target.closest('.job').getAttribute('data-id');
      var j = findJob(id); if (!j) return;
      j.status = e.target.value;
      if (doc.id === id) { doc.status = j.status; renderDoc(); }
      save(); renderTracker();
    });
    $('btn-export').addEventListener('click', exportBackup);
    $('btn-import').addEventListener('click', function () { if (requirePro('JSON backup export & import is a Pro feature.')) $('import-input').click(); });
    $('import-input').addEventListener('change', function () { importBackup(this.files[0]); this.value = ''; });

    // clients & price book
    $('btn-pick-client').addEventListener('click', function () { if (requirePro('Saved clients are a Pro feature.')) openList('clients'); });
    $('btn-save-client').addEventListener('click', function () {
      if (!requirePro('Saved clients are a Pro feature.')) return;
      var name = doc.client.name.trim();
      if (!name) { toast('Enter a client name first.'); return; }
      var existing = null;
      state.clients.forEach(function (c) { if (c.name.toLowerCase() === name.toLowerCase()) existing = c; });
      var data = { name: name, phone: doc.client.phone, email: doc.client.email, address: doc.jobAddress };
      if (existing) Object.assign(existing, data); else state.clients.push(Object.assign({ id: uid() }, data));
      save(); toast(existing ? 'Client updated' : 'Client saved');
    });
    $('btn-pricebook').addEventListener('click', function () { if (requirePro('The price book is a Pro feature.')) openList('pricebook'); });
    $('pb-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var desc = $('pb-desc').value.trim();
      if (!desc) { toast('Enter a description.'); return; }
      state.priceBook.push({ id: uid(), category: $('pb-cat').value, description: desc, price: num($('pb-price').value) });
      save(); $('pb-desc').value = ''; $('pb-price').value = '';
      openList('pricebook');
    });
    $('list-body').addEventListener('click', function (e) {
      var row = e.target.closest('.pick'); if (!row) return;
      var id = row.getAttribute('data-id');
      if (e.target.closest('[data-use-client]')) {
        state.clients.forEach(function (c) {
          if (c.id !== id) return;
          doc.client = { name: c.name, phone: c.phone || '', email: c.email || '' };
          if (c.address && !doc.jobAddress) doc.jobAddress = c.address;
        });
        syncSaved(); renderDoc(); closeModals();
      } else if (e.target.closest('[data-del-client]')) {
        state.clients = state.clients.filter(function (c) { return c.id !== id; }); save(); openList('clients');
      } else if (e.target.closest('[data-use-pb]')) {
        state.priceBook.forEach(function (p) {
          if (p.id !== id) return;
          var blank = doc.items.length === 1 && !doc.items[0].description && !num(doc.items[0].price);
          var it = { id: uid(), category: p.category, description: p.description, qty: 1, price: p.price };
          if (blank) doc.items = [it]; else doc.items.push(it);
        });
        syncSaved(); renderItems(); renderTotals(); closeModals(); toast('Added from price book');
      } else if (e.target.closest('[data-del-pb]')) {
        state.priceBook = state.priceBook.filter(function (p) { return p.id !== id; }); save(); openList('pricebook');
      }
    });

    // pro modal
    $('btn-pro').addEventListener('click', function () { openPro(''); });
  if ($('btn-help')) $('btn-help').addEventListener('click', function () { openModal('help-modal'); });
  if ($('btn-copy-code')) $('btn-copy-code').addEventListener('click', function () {
    var c = getProCode();
    if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { toast('Unlock code copied.'); }).catch(function () {});
  });
  if ($('btn-copy-restore')) $('btn-copy-restore').addEventListener('click', function () {
    var c = getProCode();
    if (c && navigator.clipboard) {
      var url = location.origin + location.pathname + '?unlock=' + encodeURIComponent(c);
      navigator.clipboard.writeText(url).then(function () { toast('Restore link copied — bookmark it for another device.'); }).catch(function () {});
    }
  });
  if ($('btn-dismiss-unlock')) $('btn-dismiss-unlock').addEventListener('click', function () { $('unlock-banner').hidden = true; });
    $('btn-pro-landing').addEventListener('click', function () { openPro(''); });
    document.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', closeModals); });
    document.querySelectorAll('.modal').forEach(function (m) { m.addEventListener('click', function (e) { if (e.target === m) closeModals(); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModals(); });
    function submitCode() {
      var msg = $('unlock-msg');
      tryUnlock($('unlock-code').value).then(function (ok) {
        if (ok) { msg.textContent = 'Pro unlocked.'; msg.className = 'unlock-msg ok'; $('unlock-code').value = ''; setTimeout(closeModals, 900); }
        else { msg.textContent = 'That code did not work. Check it and try again.'; msg.className = 'unlock-msg err'; }
      }).catch(function () { msg.textContent = 'Unlock needs a secure (https) connection.'; msg.className = 'unlock-msg err'; });
    }
    $('pro-buy').addEventListener('click', function () { if (stripeReady()) trackCheckout(); });
    $('pro-buy').addEventListener('auxclick', function (ev) { if (ev.button === 1 && stripeReady()) trackCheckout(); });
    $('btn-unlock').addEventListener('click', submitCode);
    $('unlock-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitCode(); } });
  }

  /* ---------------- init ---------------- */
  function init() {
    doc = state.draft && state.draft.items ? state.draft : newDoc('estimate');
    if (!doc.items || !doc.items.length) doc.items = [newItem()];
    if (!doc.client) doc.client = { name: '', phone: '', email: '' };
    document.body.classList.toggle('is-pro', !!state.pro);
    $('btn-pro').textContent = state.pro ? 'Pro ✓' : 'Pro · ' + (CFG.PRICE_DISPLAY || '$19');
    syncCheckout();
    bind();
    fillBusiness();
    renderDoc();
    showView('builder');
    handleRedirectUnlock();
    scheduleReviewPrompt(4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  /* ---------------- Review prompt (Pro only) ----------------
     Small, dismissible "Enjoying it? Leave a review" card. Shown a few seconds after Pro is
     unlocked (code entry or ?unlock= redirect) and on later visits while Pro is active.
     The link comes from REVIEW_URL in config.js. Stores only one boolean dismiss/clicked flag. */
  var REVIEW_DONE_KEY = 'fieldquote_review_prompt_done';
  var reviewTimer = null;
  function reviewDone() { try { return localStorage.getItem(REVIEW_DONE_KEY) === '1'; } catch (e) { return false; } }
  function markReviewDone() { try { localStorage.setItem(REVIEW_DONE_KEY, '1'); } catch (e) {} }
  function hideReviewPrompt() { var el = document.getElementById('review-prompt'); if (el && el.parentNode) el.parentNode.removeChild(el); }
  function showReviewPrompt() {
    var url = String(CFG.REVIEW_URL || '').trim();
    if (!url || !(!!state.pro) || reviewDone() || document.getElementById('review-prompt')) return;
    if (!document.getElementById('review-prompt-style')) {
      var st = document.createElement('style');
      st.id = 'review-prompt-style';
      st.textContent = '#review-prompt{position:fixed;right:14px;bottom:18px;z-index:35;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 28px);padding:10px 10px 10px 14px;background:#fff;color:var(--ink, #111827);border:1px solid var(--line, #E5E7EB);border-left:4px solid var(--accent, #D97706);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.16);font:inherit;font-size:.92rem}' +
        '#review-prompt span{font-weight:600}' +
        '#review-prompt .rp-link{display:inline-block;padding:7px 12px;border-radius:8px;background:var(--accent, #D97706);color:#fff;font-weight:700;text-decoration:none;white-space:nowrap}' +
        '#review-prompt .rp-close{background:none;border:0;color:inherit;font-size:1.3rem;line-height:1;padding:4px 6px;cursor:pointer;opacity:.7}' +
        '@media (max-width:819px){#review-prompt{bottom:calc(78px + env(safe-area-inset-bottom))}}' +
        '@media print{#review-prompt{display:none!important}}';
      document.head.appendChild(st);
    }
    var box = document.createElement('div');
    box.id = 'review-prompt';
    box.className = 'review-prompt';
    box.setAttribute('role', 'status');
    var txt = document.createElement('span');
    txt.textContent = 'Enjoying it? Leave a review';
    var link = document.createElement('a');
    link.className = 'rp-link';
    link.href = url;
    link.textContent = 'Leave a review';
    if (/^https?:/i.test(url)) { link.target = '_blank'; link.rel = 'noopener'; }
    link.addEventListener('click', function () { markReviewDone(); setTimeout(hideReviewPrompt, 300); });
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'rp-close';
    close.setAttribute('aria-label', 'Dismiss review prompt');
    close.innerHTML = '&times;';
    close.addEventListener('click', function () { markReviewDone(); hideReviewPrompt(); });
    box.appendChild(txt); box.appendChild(link); box.appendChild(close);
    document.body.appendChild(box);
  }
  function scheduleReviewPrompt(delay) {
    if (!String(CFG.REVIEW_URL || '').trim() || !(!!state.pro) || reviewDone()) return;
    clearTimeout(reviewTimer);
    reviewTimer = setTimeout(showReviewPrompt, delay || 3500);
  }
})();
