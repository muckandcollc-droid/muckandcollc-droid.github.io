(function () {
  'use strict';
  var CFG = window.ENVELOPE_CONFIG || {};
  var PAY_LINK = CFG.STRIPE_PAYMENT_LINK || '';
  var HASHES = CFG.PRO_UNLOCK_CODE_HASHES || [];
  var FREE_LIMIT = CFG.FREE_ENVELOPES || 6;
  var PRICE = 12;
  var STORE = 'envelopeStudio.v1';
  var PRO_KEY = 'envelopeStudio.pro';
  var SAVED_KEY = 'envelopeStudio.savedPeriods';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
  function money(n) { var neg = n < 0; return (neg ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function uid() { return 'e' + Math.random().toString(36).slice(2, 9); }

  function sampleState() {
    return {
      sample: true,
      pay: { amount: 2150, freq: 'biweekly', date: '2027-01-15', label: 'January paycheck 2' },
      envelopes: [
        { id: uid(), kind: 'bill', name: 'Rent', amount: 1400, dueDay: 1, method: 'billpay', fund: 'split' },
        { id: uid(), kind: 'bill', name: 'Electric', amount: 146, dueDay: 15, method: 'autopay', fund: 'split' },
        { id: uid(), kind: 'bill', name: 'Internet', amount: 69.99, dueDay: 18, method: 'autopay', fund: 'split' },
        { id: uid(), kind: 'bill', name: 'Car insurance', amount: 132, dueDay: 22, method: 'billpay', fund: 'split' },
        { id: uid(), kind: 'bill', name: 'Phone', amount: 85, dueDay: 20, method: 'autopay', fund: 'split' },
        { id: uid(), kind: 'cash', name: 'Groceries', amount: 280, dueDay: 0, method: 'cash', fund: 'split' },
        { id: uid(), kind: 'cash', name: 'Gas', amount: 90, dueDay: 0, method: 'cash', fund: 'split' },
        { id: uid(), kind: 'sinking', name: 'Emergency fund', amount: 1000, saved: 250, target: '2027-12-31', method: 'cash', fund: 'split' },
        { id: uid(), kind: 'sinking', name: 'Car repairs', amount: 600, saved: 80, target: '2027-06-30', method: 'cash', fund: 'split' }
      ],
      done: {}
    };
  }
  function blankState() {
    return { sample: false, pay: { amount: 0, freq: 'biweekly', date: new Date().toISOString().slice(0, 10), label: '' }, envelopes: [], done: {} };
  }

  var state = load() || sampleState();

  function load() {
    try { var raw = localStorage.getItem(STORE); if (raw) { var s = JSON.parse(raw); if (s && s.pay && Array.isArray(s.envelopes)) { s.done = s.done || {}; return s; } } } catch (e) {}
    return null;
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }
  function isPro() { try { return localStorage.getItem(PRO_KEY) === '1'; } catch (e) { return false; } }
  function setPro(v) { try { localStorage.setItem(PRO_KEY, v ? '1' : '0'); } catch (e) {}
    if (isPro()) scheduleReviewPrompt(3500);
  }

  /* ---------- date helpers (local dates, no timezone drift) ---------- */
  function parseDate(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function fmtDate(d) { return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  var INTERVAL = { weekly: 7, biweekly: 14, semimonthly: 15, monthly: 30 };
  function nextPayday(d, freq) {
    if (freq === 'semimonthly') return addDays(d, 15);
    if (freq === 'monthly') { var x = new Date(d.getTime()); x.setMonth(x.getMonth() + 1); return x; }
    return addDays(d, INTERVAL[freq] || 14);
  }
  function nextDueDate(payday, dueDay) {
    if (!dueDay) return null;
    var y = payday.getFullYear(), m = payday.getMonth();
    function mk(yy, mm) { var last = new Date(yy, mm + 1, 0).getDate(); return new Date(yy, mm, Math.min(dueDay, last)); }
    var d = mk(y, m);
    if (d < payday) d = mk(y, m + 1);
    return d;
  }
  /* Paychecks from this one up to (not including) the due date. Minimum 1. */
  function checksBeforeDue(payday, due, freq) {
    if (!due) return 1;
    var count = 0, p = new Date(payday.getTime()), guard = 0;
    while (p < due && guard < 400) { count++; p = nextPayday(p, freq); guard++; }
    return Math.max(1, count);
  }
  function checksUntil(payday, target, freq) {
    if (!target) return 1;
    var count = 0, p = new Date(payday.getTime()), guard = 0;
    while (p <= target && guard < 600) { count++; p = nextPayday(p, freq); guard++; }
    return Math.max(1, count);
  }
  function perMonth(freq) { return { weekly: 52 / 12, biweekly: 26 / 12, semimonthly: 2, monthly: 1 }[freq] || 2; }

  function round2(n) { return Math.round(n * 100) / 100; }

  function compute() {
    var payday = parseDate(state.pay.date) || new Date();
    var freq = state.pay.freq;
    var rows = state.envelopes.map(function (e) {
      var setAside = 0, due = null, note = '', checks = 1;
      if (e.kind === 'sinking') {
        var target = parseDate(e.target);
        var remaining = Math.max(0, num(e.amount) - num(e.saved));
        checks = checksUntil(payday, target, freq);
        setAside = e.fund === 'full' ? remaining : remaining / checks;
        note = target ? money(remaining) + ' left over ' + checks + ' paycheck' + (checks === 1 ? '' : 's') + ' by ' + fmtDate(target) : money(remaining) + ' left to save';
      } else if (e.kind === 'cash') {
        setAside = e.fund === 'full' ? num(e.amount) : num(e.amount) / perMonth(freq);
        note = e.fund === 'full' ? 'Full monthly amount from this check' : 'Monthly ' + money(num(e.amount)) + ' spread across your paychecks';
      } else {
        due = nextDueDate(payday, +e.dueDay || 0);
        checks = checksBeforeDue(payday, due, freq);
        setAside = e.fund === 'full' ? num(e.amount) : num(e.amount) / checks;
        note = due ? 'Due ' + fmtDate(due) + (e.fund === 'full' ? ' · full amount this check' : ' · ' + checks + ' paycheck' + (checks === 1 ? '' : 's') + ' before due') : 'Add a due day';
      }
      return { e: e, setAside: round2(setAside), due: due, note: note, checks: checks };
    });
    var total = round2(rows.reduce(function (a, r) { return a + r.setAside; }, 0));
    var pay = num(state.pay.amount);
    return { rows: rows, total: total, pay: pay, left: round2(pay - total), payday: payday, next: nextPayday(payday, freq) };
  }

  function denoms(amount) {
    var cents = Math.round(amount * 100);
    var out = [];
    [100, 50, 20, 10, 5, 1].forEach(function (d) { var c = Math.floor(cents / (d * 100)); if (c > 0) { out.push(c + ' × $' + d); cents -= c * d * 100; } });
    if (cents > 0) out.push('$' + (cents / 100).toFixed(2) + ' in coins');
    return out.length ? out.join(', ') : '—';
  }

  var METHOD = { cash: 'Cash envelope', billpay: 'Online bill-pay', check: 'Check', autopay: 'Autopay' };
  var KIND = { bill: 'Bill', cash: 'Cash', sinking: 'Sinking fund' };

  /* ---------- rendering ---------- */
  function renderPay() {
    $('pay-amount').value = state.pay.amount || '';
    $('pay-freq').value = state.pay.freq;
    $('pay-date').value = state.pay.date || '';
    $('pay-label').value = state.pay.label || '';
    $('sample-note').style.display = state.sample ? '' : 'none';
  }

  function renderEnvelopes() {
    var list = $('env-list');
    var c = compute();
    $('env-count').textContent = state.envelopes.length + ' envelope' + (state.envelopes.length === 1 ? '' : 's') + (isPro() ? '' : ' · free up to ' + FREE_LIMIT);
    if (!state.envelopes.length) { list.innerHTML = '<p class="muted">No envelopes yet. Add a bill, cash category, or sinking fund.</p>'; return; }
    list.innerHTML = state.envelopes.map(function (e, i) {
      var r = c.rows[i];
      var fields = '';
      if (e.kind === 'sinking') {
        fields = '<label>Goal amount<input data-f="amount" type="number" inputmode="decimal" min="0" step="0.01" value="' + (e.amount || '') + '"></label>' +
          '<label>Saved so far<input data-f="saved" type="number" inputmode="decimal" min="0" step="0.01" value="' + (e.saved || '') + '"></label>' +
          '<label>Target date<input data-f="target" type="date" value="' + esc(e.target || '') + '"></label>';
      } else {
        fields = '<label>' + (e.kind === 'cash' ? 'Monthly budget' : 'Amount due') + '<input data-f="amount" type="number" inputmode="decimal" min="0" step="0.01" value="' + (e.amount || '') + '"></label>';
        if (e.kind === 'bill') fields += '<label>Due day of month<input data-f="dueDay" type="number" inputmode="numeric" min="1" max="31" value="' + (e.dueDay || '') + '"></label>';
      }
      fields += '<label>Pay with<select data-f="method">' + Object.keys(METHOD).map(function (k) { return '<option value="' + k + '"' + (e.method === k ? ' selected' : '') + '>' + METHOD[k] + '</option>'; }).join('') + '</select></label>' +
        '<label>Funding<select data-f="fund"><option value="split"' + (e.fund !== 'full' ? ' selected' : '') + '>' + (e.kind === 'sinking' ? 'Spread to target date' : 'Split before due date') + '</option><option value="full"' + (e.fund === 'full' ? ' selected' : '') + '>Full amount this check</option></select></label>';
      return '<div class="env" data-id="' + e.id + '">' +
        '<div class="env-top"><span class="kind kind-' + e.kind + '">' + KIND[e.kind] + '</span>' +
        '<input class="name" data-f="name" type="text" maxlength="40" value="' + esc(e.name) + '" aria-label="Envelope name">' +
        '<button type="button" class="icon-btn" data-del="' + e.id + '" aria-label="Remove ' + esc(e.name) + '">×</button></div>' +
        '<div class="env-fields">' + fields + '</div>' +
        '<p class="env-note">Set aside this check: <strong>' + money(r.setAside) + '</strong> · ' + esc(r.note) + '</p></div>';
    }).join('');
  }

  function renderSummary() {
    var c = compute();
    var bills = c.rows.filter(function (r) { return r.e.kind === 'bill'; }).length;
    $('summary').innerHTML =
      '<div class="stat"><span>Take-home this check</span><strong>' + money(c.pay) + '</strong></div>' +
      '<div class="stat"><span>Set aside into envelopes</span><strong>' + money(c.total) + '</strong></div>' +
      '<div class="stat ' + (c.left < 0 ? 'bad' : 'good') + '"><span>' + (c.left < 0 ? 'Short by' : 'Left after envelopes') + '</span><strong>' + money(Math.abs(c.left)) + '</strong></div>' +
      '<div class="stat"><span>Next payday</span><strong style="font-size:1.05rem">' + fmtDate(c.next) + '</strong><span>' + bills + ' bill' + (bills === 1 ? '' : 's') + ' tracked</span></div>';
  }

  function renderSplit() {
    var c = compute();
    var pro = isPro();
    if (!c.rows.length) { $('split').innerHTML = '<p class="muted">Add envelopes above to see the split.</p>'; return; }
    $('split').innerHTML = c.rows.map(function (r) {
      var e = r.e;
      var done = !!state.done[e.id];
      var pct = e.kind === 'sinking' && num(e.amount) ? Math.min(100, Math.round(num(e.saved) / num(e.amount) * 100)) : null;
      var denomLine = e.method === 'cash' ? (pro ? '<div class="denoms">Pull: ' + esc(denoms(r.setAside)) + '</div>' : '<div class="denoms">Cash breakdown unlocks with Pro</div>') : '';
      return '<div class="envelope' + (done ? ' done' : '') + '">' +
        '<span class="kind kind-' + e.kind + '">' + KIND[e.kind] + ' · ' + esc(METHOD[e.method] || '') + '</span>' +
        '<h3>' + esc(e.name || 'Untitled') + '</h3>' +
        '<div class="amt">' + money(r.setAside) + '</div>' +
        '<div class="meta">' + esc(r.note) + '</div>' +
        (pct !== null ? '<div class="bar" aria-label="' + pct + '% saved"><i style="width:' + pct + '%"></i></div><div class="meta">' + pct + '% of ' + money(num(e.amount)) + ' saved</div>' : '') +
        denomLine +
        '<label class="check"><input type="checkbox" data-done="' + e.id + '"' + (done ? ' checked' : '') + '> ' + (e.method === 'cash' ? 'Stuffed' : 'Paid / scheduled') + '</label>' +
        '</div>';
    }).join('');
  }

  function renderSaved() {
    var saved = getSaved();
    var box = $('saved-periods');
    if (!saved.length) { box.innerHTML = ''; return; }
    box.innerHTML = saved.map(function (s, i) {
      return '<div class="sp"><span>' + esc(s.name) + '</span><span><button type="button" class="btn btn-ghost btn-small" data-load-period="' + i + '">Load</button> <button type="button" class="btn btn-ghost btn-small" data-del-period="' + i + '">Delete</button></span></div>';
    }).join('');
  }

  function renderAll() {
    renderPay(); renderEnvelopes(); renderSummary(); renderSplit(); renderSaved();
    $('btn-pro').textContent = isPro() ? 'Pro unlocked' : 'Pro · $12';
    document.body.classList.toggle('is-pro', isPro());
  }
  function refreshCalc() { renderSummary(); renderSplit(); updateNotes(); }
  function updateNotes() {
    var c = compute();
    state.envelopes.forEach(function (e, i) {
      var el = document.querySelector('.env[data-id="' + e.id + '"] .env-note');
      if (el) el.innerHTML = 'Set aside this check: <strong>' + money(c.rows[i].setAside) + '</strong> · ' + esc(c.rows[i].note);
    });
  }

  function status(msg) { $('status').textContent = msg || ''; }

  /* ---------- saved periods ---------- */
  function getSaved() { try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') || []; } catch (e) { return []; } }
  function setSaved(a) { try { localStorage.setItem(SAVED_KEY, JSON.stringify(a)); } catch (e) {} }

  /* ---------- Pro modal & unlock ---------- */
  var purchaseTracked = false;
  function trackCheckout() {
    try { if (typeof gtag === 'function') gtag('event', 'begin_checkout', { currency: 'USD', value: PRICE, items: [{ item_id: 'envelope_studio_pro', item_name: 'Envelope Studio Pro' }] }); } catch (e) {}
  }
  function trackPurchase() {
    try {
      var key = 'envelopeStudio.purchaseTracked';
      var seen = purchaseTracked;
      try { seen = seen || sessionStorage.getItem(key) === '1'; } catch (e) {}
      if (seen) return;
      if (typeof gtag === 'function') {
        gtag('event', 'purchase', { currency: 'USD', value: PRICE, transaction_id: 'envelope_studio_' + Date.now(), items: [{ item_id: 'envelope_studio_pro', item_name: 'Envelope Studio Pro' }] });
        purchaseTracked = true;
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
      }
    } catch (e) {}
  }
  function openModal(id) { var m = $(id); m.hidden = false; m.classList.remove('hidden'); }
  function closeModal(id) { var m = $(id); m.hidden = true; m.classList.add('hidden'); }
  function openPro(reason) {
    if (isPro()) { showUnlockBanner(getProCode()); status('Pro is already unlocked on this device. Your restore code is shown above.'); return; }
    $('pro-reason').textContent = reason || 'Unlock unlimited envelopes, clean printable envelopes, the bill-pay checklist PDF, cash breakdowns, and saved pay periods. No subscription.';
    $('unlock-msg').textContent = ''; $('unlock-msg').className = 'unlock-msg';
    var link = $('stripe-link');
    if (PAY_LINK.indexOf('https://buy.stripe.com/') === 0) link.href = PAY_LINK;
    openModal('pro-modal');
  }
  async function sha256(text) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  var PRO_CODE_KEY = 'envStudio.proCode';
  function getProCode() { try { return localStorage.getItem(PRO_CODE_KEY) || ''; } catch (e) { return ''; } }
  function showUnlockBanner(code) {
    var b = $('unlock-banner'), el = $('saved-unlock-code');
    var c = String(code || getProCode() || '').trim().toUpperCase();
    if (!b || !el || !c) return;
    el.textContent = c;
    b.hidden = false;
  }
  async function tryUnlock(code) {
    var normalized = String(code || '').trim().toUpperCase();
    if (!normalized) return false;
    var hash = await sha256(normalized);
    if (HASHES.indexOf(hash) === -1) return false;
    try { localStorage.setItem(PRO_CODE_KEY, normalized); } catch (e) {}
    setPro(true);
    renderAll();
    showUnlockBanner(normalized);
    return true;
  }
  async function handleUrlUnlock() {
    var params = new URLSearchParams(location.search);
    var code = window.__MC_PENDING_UNLOCK || params.get('unlock'); window.__MC_PENDING_UNLOCK = null;
    if (!code) return;
    var ok = await tryUnlock(code);
    params.delete('unlock');
    var qs = params.toString();
    history.replaceState({}, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    if (ok) { status('Pro unlocked. Thank you!'); trackPurchase(); }
  }

  /* ---------- print / PDF ---------- */
  function periodLabel() {
    var c = compute();
    return (state.pay.label ? state.pay.label + ' · ' : '') + 'Payday ' + fmtDate(c.payday);
  }
  function envelopePagesHtml() {
    var c = compute();
    var pro = isPro();
    var rows = c.rows;
    var pages = [];
    for (var i = 0; i < rows.length; i += 3) {
      var chunk = rows.slice(i, i + 3);
      pages.push('<div class="p-page">' + chunk.map(function (r) {
        var e = r.e;
        var tag = e.kind === 'sinking' ? 'Sinking fund envelope' : (e.method === 'cash' ? 'Cash envelope' : 'Bill-pay envelope');
        var dueLine = r.due ? 'Due ' + fmtDate(r.due) + ' · bill amount ' + money(num(e.amount)) : (e.kind === 'sinking' ? 'Goal ' + money(num(e.amount)) + ' · saved ' + money(num(e.saved)) : 'Monthly budget ' + money(num(e.amount)));
        var ledger = '<table class="ledger"><tr><td>Date</td><td>+/−</td><td>Balance</td></tr><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></table>';
        return '<div class="p-env"><div class="flap"></div>' + ledger +
          '<div class="tag">' + tag + (e.method === 'cash' ? '' : ' · ' + esc(METHOD[e.method] || '')) + '</div>' +
          '<h2>' + esc(e.name || 'Untitled') + '</h2>' +
          '<div class="big">' + money(r.setAside) + '</div>' +
          '<div class="line">Set aside this paycheck · ' + esc(periodLabel()) + '</div>' +
          '<div class="line">' + esc(dueLine) + '</div>' +
          (e.method === 'cash' && pro ? '<div class="line">Pull: ' + esc(denoms(r.setAside)) + '</div>' : '') +
          '</div>';
      }).join('') + (pro ? '' : '<div class="p-foot">' + esc(CFG.FREE_FOOTER || '') + '</div>') + '</div>');
    }
    return pages.join('') || '<p>No envelopes.</p>';
  }
  function checklistHtml() {
    var c = compute();
    var pro = isPro();
    var rows = c.rows.slice().sort(function (a, b) {
      var ad = a.due ? a.due.getTime() : Infinity, bd = b.due ? b.due.getTime() : Infinity;
      return ad - bd;
    });
    return '<div class="p-page p-check"><h1>Bill-Pay Checklist</h1><div>' + esc(periodLabel()) + ' · Take-home ' + money(c.pay) + '</div>' +
      '<table><thead><tr><th>Paid</th><th>Envelope</th><th>Due</th><th>Pay with</th><th class="num">Bill amount</th><th class="num">Set aside this check</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td><span class="box"></span></td><td>' + esc(r.e.name) + '</td><td>' + (r.due ? esc(fmtDate(r.due)) : (r.e.kind === 'sinking' && r.e.target ? 'Target ' + esc(fmtDate(parseDate(r.e.target))) : '—')) + '</td><td>' + esc(METHOD[r.e.method] || '') + '</td><td class="num">' + money(num(r.e.amount)) + '</td><td class="num">' + money(r.setAside) + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><th colspan="5">Total set aside</th><th class="num">' + money(c.total) + '</th></tr><tr><th colspan="5">' + (c.left < 0 ? 'Short by' : 'Left after envelopes') + '</th><th class="num">' + money(Math.abs(c.left)) + '</th></tr></tfoot></table>' +
      (pro ? '' : '<p class="p-foot">' + esc(CFG.FREE_FOOTER || '') + '</p>') + '</div>';
  }
  function printHtml(html) {
    $('print-root').innerHTML = html;
    setTimeout(function () { window.print(); }, 50);
  }

  function pdfEnvelopes() {
    if (!window.jspdf) { printHtml(envelopePagesHtml()); return; }
    var doc = new window.jspdf.jsPDF({ unit: 'in', format: 'letter' });
    var c = compute(), pro = isPro();
    c.rows.forEach(function (r, i) {
      var slot = i % 3;
      if (i > 0 && slot === 0) doc.addPage();
      var top = 0.4 + slot * 3.32;
      var e = r.e;
      doc.setLineWidth(0.01); doc.setDrawColor(140); doc.setLineDashPattern([0.06, 0.04], 0);
      doc.rect(0.4, top, 7.7, 3.2);
      doc.setLineDashPattern([0.02, 0.03], 0);
      doc.line(0.4, top + 0.75, 8.1, top + 0.75);
      doc.setLineDashPattern([], 0);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90);
      var tag = e.kind === 'sinking' ? 'SINKING FUND ENVELOPE' : (e.method === 'cash' ? 'CASH ENVELOPE' : 'BILL-PAY ENVELOPE');
      doc.text(tag + (e.method === 'cash' ? '' : '  ·  ' + (METHOD[e.method] || '').toUpperCase()), 0.75, top + 1.02);
      doc.setFont('times', 'bold'); doc.setFontSize(24); doc.setTextColor(20);
      doc.text(String(e.name || 'Untitled').slice(0, 28), 0.75, top + 1.45);
      doc.setFontSize(30);
      doc.text(money(r.setAside), 0.75, top + 1.98);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(40);
      doc.text('Set aside this paycheck  ·  ' + periodLabel(), 0.75, top + 2.3);
      var dueLine = r.due ? 'Due ' + fmtDate(r.due) + '  ·  bill amount ' + money(num(e.amount)) : (e.kind === 'sinking' ? 'Goal ' + money(num(e.amount)) + '  ·  saved ' + money(num(e.saved)) : 'Monthly budget ' + money(num(e.amount)));
      doc.text(dueLine, 0.75, top + 2.52);
      if (e.method === 'cash' && pro) doc.text('Pull: ' + denoms(r.setAside), 0.75, top + 2.74);
      doc.setFontSize(8); doc.setTextColor(110);
      doc.text('Cut on dashed lines. Fold and glue side flaps to fit a #10 envelope.', 0.75, top + 3.05);
      var lx = 5.3, ly = top + 0.95;
      doc.setDrawColor(180); doc.setFillColor(255, 255, 255);
      doc.rect(lx, ly, 2.5, 1.5);
      ['Date', '+ / -', 'Balance'].forEach(function (h, k) { doc.text(h, lx + 0.08 + k * 0.83, ly + 0.18); });
      for (var k2 = 1; k2 <= 4; k2++) doc.line(lx, ly + k2 * 0.3, lx + 2.5, ly + k2 * 0.3);
      doc.line(lx + 0.8, ly, lx + 0.8, ly + 1.5); doc.line(lx + 1.65, ly, lx + 1.65, ly + 1.5);
      if (!pro && (slot === c.rows.slice(i - slot).length - 1 || slot === 2 || i === c.rows.length - 1)) {
        doc.setFontSize(8); doc.setTextColor(130);
        doc.text(CFG.FREE_FOOTER || '', 4.25, 10.62, { align: 'center' });
      }
    });
    doc.save('envelope-studio-envelopes.pdf');
    status('Envelopes PDF downloaded.');
  }

  function pdfChecklist() {
    if (!window.jspdf) { printHtml(checklistHtml()); return; }
    var doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
    var c = compute(), pro = isPro();
    var rows = c.rows.slice().sort(function (a, b) { return (a.due ? a.due.getTime() : Infinity) - (b.due ? b.due.getTime() : Infinity); });
    doc.setFont('times', 'bold'); doc.setFontSize(20); doc.text('Bill-Pay Checklist', 40, 54);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text(periodLabel() + '   ·   Take-home ' + money(c.pay), 40, 72);
    var y = 100;
    var cols = [40, 70, 230, 310, 400, 480];
    doc.setFont('helvetica', 'bold');
    ['Paid', 'Envelope', 'Due', 'Pay with', 'Bill amount', 'Set aside'].forEach(function (h, k) { doc.text(h, cols[k], y); });
    doc.setLineWidth(0.6); doc.line(40, y + 5, 572, y + 5);
    doc.setFont('helvetica', 'normal');
    rows.forEach(function (r) {
      y += 22;
      if (y > 720) { doc.addPage(); y = 60; }
      doc.rect(42, y - 9, 10, 10);
      doc.text(String(r.e.name || '').slice(0, 26), cols[1], y);
      if (r.due) { doc.text(fmtDate(r.due), cols[2], y); } else if (r.e.kind === 'sinking' && r.e.target) { doc.setFontSize(8); doc.text('Target', cols[2], y - 5); doc.text(fmtDate(parseDate(r.e.target)), cols[2], y + 5); doc.setFontSize(10); } else { doc.text('-', cols[2], y); }
      doc.text(METHOD[r.e.method] || '', cols[3], y);
      doc.text(money(num(r.e.amount)), cols[4] + 60, y, { align: 'right' });
      doc.text(money(r.setAside), cols[5] + 70, y, { align: 'right' });
      doc.setDrawColor(200); doc.line(40, y + 6, 572, y + 6);
    });
    y += 26;
    doc.setFont('helvetica', 'bold');
    doc.text('Total set aside', cols[1], y); doc.text(money(c.total), cols[5] + 70, y, { align: 'right' });
    y += 18;
    doc.text(c.left < 0 ? 'Short by' : 'Left after envelopes', cols[1], y); doc.text(money(Math.abs(c.left)), cols[5] + 70, y, { align: 'right' });
    if (!pro) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(130); doc.text(CFG.FREE_FOOTER || '', 306, 770, { align: 'center' }); }
    doc.save('envelope-studio-bill-pay-checklist.pdf');
    status('Checklist PDF downloaded.');
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- events ---------- */
  function bind() {
    ['pay-amount', 'pay-freq', 'pay-date', 'pay-label'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        state.pay.amount = num($('pay-amount').value);
        state.pay.freq = $('pay-freq').value;
        state.pay.date = $('pay-date').value;
        state.pay.label = $('pay-label').value;
        state.sample = false; $('sample-note').style.display = 'none';
        save(); refreshCalc();
        if (id === 'pay-freq' || id === 'pay-date') renderEnvelopes();
      });
    });

    $('env-list').addEventListener('input', function (ev) {
      var f = ev.target.getAttribute('data-f'); if (!f) return;
      var id = ev.target.closest('.env').getAttribute('data-id');
      var e = state.envelopes.filter(function (x) { return x.id === id; })[0]; if (!e) return;
      var v = ev.target.value;
      if (f === 'name' || f === 'method' || f === 'fund' || f === 'target') e[f] = v;
      else if (f === 'dueDay') e.dueDay = Math.max(0, Math.min(31, parseInt(v, 10) || 0));
      else e[f] = num(v);
      state.sample = false; $('sample-note').style.display = 'none';
      save(); refreshCalc();
    });
    $('env-list').addEventListener('change', function (ev) {
      if (ev.target.tagName === 'SELECT') { renderEnvelopes(); renderSplit(); }
    });
    $('env-list').addEventListener('click', function (ev) {
      var id = ev.target.getAttribute('data-del'); if (!id) return;
      state.envelopes = state.envelopes.filter(function (x) { return x.id !== id; });
      delete state.done[id];
      save(); renderEnvelopes(); renderSummary(); renderSplit();
    });
    $('split').addEventListener('change', function (ev) {
      var id = ev.target.getAttribute('data-done'); if (!id) return;
      if (ev.target.checked) state.done[id] = true; else delete state.done[id];
      save(); renderSplit();
    });

    function addEnv(kind) {
      if (!isPro() && state.envelopes.length >= FREE_LIMIT) {
        openPro('The free version plans up to ' + FREE_LIMIT + ' envelopes. Pro unlocks unlimited envelopes for $12 once.');
        return;
      }
      var base = { id: uid(), kind: kind, name: kind === 'bill' ? 'New bill' : kind === 'cash' ? 'New cash category' : 'New sinking fund', amount: 0, method: kind === 'bill' ? 'billpay' : 'cash', fund: 'split' };
      if (kind === 'bill') base.dueDay = 1;
      if (kind === 'sinking') { base.saved = 0; base.target = ''; }
      state.envelopes.push(base);
      state.sample = false;
      save(); renderEnvelopes(); renderSummary(); renderSplit();
      var inputs = document.querySelectorAll('.env[data-id="' + base.id + '"] input.name');
      if (inputs[0]) { inputs[0].focus(); inputs[0].select(); }
    }
    $('btn-add-bill').addEventListener('click', function () { addEnv('bill'); });
    $('btn-add-cash').addEventListener('click', function () { addEnv('cash'); });
    $('btn-add-sinking').addEventListener('click', function () { addEnv('sinking'); });

    $('btn-sample').addEventListener('click', function () { state = sampleState(); save(); renderAll(); status('Sample January paycheck loaded.'); });
    $('btn-clear').addEventListener('click', function () { if (confirm('Clear all envelopes and start blank?')) { state = blankState(); save(); renderAll(); status('Started blank.'); } });

    $('btn-print-env').addEventListener('click', function () { printHtml(envelopePagesHtml()); });
    $('btn-print-check').addEventListener('click', function () { printHtml(checklistHtml()); });
    $('btn-pdf-env').addEventListener('click', pdfEnvelopes);
    $('btn-pdf-check').addEventListener('click', function () {
      if (!isPro()) { openPro('The bill-pay checklist PDF is a Pro feature. You can still print the checklist on the free version. Pro is $12 once.'); return; }
      pdfChecklist();
    });

    $('btn-save-period').addEventListener('click', function () {
      if (!isPro()) { openPro('Saving multiple pay periods is a Pro feature. Pro is $12 once.'); return; }
      var name = prompt('Name this pay period', state.pay.label || periodLabel());
      if (!name) return;
      var saved = getSaved();
      saved.push({ name: name.slice(0, 60), state: JSON.parse(JSON.stringify(state)) });
      setSaved(saved); renderSaved(); status('Saved "' + name + '".');
    });
    $('saved-periods').addEventListener('click', function (ev) {
      var l = ev.target.getAttribute('data-load-period'), d = ev.target.getAttribute('data-del-period');
      var saved = getSaved();
      if (l !== null) { state = saved[+l].state; state.done = state.done || {}; save(); renderAll(); status('Loaded saved pay period.'); }
      if (d !== null) { saved.splice(+d, 1); setSaved(saved); renderSaved(); }
    });
    $('btn-backup').addEventListener('click', function () {
      if (!isPro()) { openPro('Backup and restore is a Pro feature. Pro is $12 once.'); return; }
      download('envelope-studio-backup.json', JSON.stringify({ app: 'envelope-studio', state: state, savedPeriods: getSaved() }, null, 2));
    });
    $('restore-file').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0]; if (!file) return;
      if (!isPro()) { openPro('Backup and restore is a Pro feature. Pro is $12 once.'); ev.target.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          if (!data || !data.state || !Array.isArray(data.state.envelopes)) throw new Error('bad');
          state = data.state; state.done = state.done || {};
          if (Array.isArray(data.savedPeriods)) setSaved(data.savedPeriods);
          save(); renderAll(); status('Backup restored.');
        } catch (e) { status('That file is not an Envelope Studio backup.'); }
      };
      reader.readAsText(file);
      ev.target.value = '';
    });

    if ($('btn-copy-code')) $('btn-copy-code').addEventListener('click', function () {
      var c = getProCode();
      if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { status('Unlock code copied.'); }).catch(function () {});
    });
    if ($('btn-copy-restore')) $('btn-copy-restore').addEventListener('click', function () {
      var c = getProCode();
      if (c && navigator.clipboard) {
        var url = location.origin + location.pathname + '?unlock=' + encodeURIComponent(c);
        navigator.clipboard.writeText(url).then(function () { status('Restore link copied — bookmark it for another device.'); }).catch(function () {});
      }
    });
    if ($('btn-dismiss-unlock')) $('btn-dismiss-unlock').addEventListener('click', function () { $('unlock-banner').hidden = true; });
    $('btn-pro').addEventListener('click', function () { openPro(); });
    $('pro-close').addEventListener('click', function () { closeModal('pro-modal'); });
    $('pro-modal').addEventListener('click', function (ev) { if (ev.target === $('pro-modal')) closeModal('pro-modal'); });
    $('stripe-link').addEventListener('click', trackCheckout);
    $('unlock-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var ok = await tryUnlock($('unlock-code').value);
      $('unlock-msg').textContent = ok ? 'Pro unlocked on this device.' : 'That code did not unlock Pro.';
      $('unlock-msg').className = 'unlock-msg' + (ok ? ' ok' : '');
      if (ok) setTimeout(function () { closeModal('pro-modal'); status('Pro unlocked. Thank you!'); }, 900);
    });

    $('btn-help').addEventListener('click', function () { openModal('help-panel'); $('btn-help').setAttribute('aria-expanded', 'true'); });
    $('help-close').addEventListener('click', function () { closeModal('help-panel'); $('btn-help').setAttribute('aria-expanded', 'false'); });
    $('help-panel').addEventListener('click', function (ev) { if (ev.target === $('help-panel')) { closeModal('help-panel'); $('btn-help').setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { closeModal('pro-modal'); closeModal('help-panel'); } });
  }

  renderAll();
  bind();
  handleUrlUnlock();
  scheduleReviewPrompt(4000);
  window.EnvelopeStudio = { compute: compute, denoms: denoms };

  /* ---------------- Review prompt (Pro only) ----------------
     Small, dismissible "Enjoying it? Leave a review" card. Shown a few seconds after Pro is
     unlocked (code entry or ?unlock= redirect) and on later visits while Pro is active.
     The link comes from REVIEW_URL in config.js. Stores only one boolean dismiss/clicked flag. */
  var REVIEW_DONE_KEY = 'envelope_studio_review_prompt_done';
  var reviewTimer = null;
  function reviewDone() { try { return localStorage.getItem(REVIEW_DONE_KEY) === '1'; } catch (e) { return false; } }
  function markReviewDone() { try { localStorage.setItem(REVIEW_DONE_KEY, '1'); } catch (e) {} }
  function hideReviewPrompt() { var el = document.getElementById('review-prompt'); if (el && el.parentNode) el.parentNode.removeChild(el); }
  function showReviewPrompt() {
    var url = String(CFG.REVIEW_URL || '').trim();
    if (!url || !(isPro()) || reviewDone() || document.getElementById('review-prompt')) return;
    if (!document.getElementById('review-prompt-style')) {
      var st = document.createElement('style');
      st.id = 'review-prompt-style';
      st.textContent = '#review-prompt{position:fixed;right:14px;bottom:18px;z-index:35;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 28px);padding:10px 10px 10px 14px;background:var(--card, #fffdf8);color:var(--ink, #1b2421);border:1px solid var(--line, #e2d9cb);border-left:4px solid var(--green-2, #2f6b5a);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.16);font:inherit;font-size:.92rem}' +
        '#review-prompt span{font-weight:600}' +
        '#review-prompt .rp-link{display:inline-block;padding:7px 12px;border-radius:8px;background:var(--green-2, #2f6b5a);color:#fff;font-weight:700;text-decoration:none;white-space:nowrap}' +
        '#review-prompt .rp-close{background:none;border:0;color:inherit;font-size:1.3rem;line-height:1;padding:4px 6px;cursor:pointer;opacity:.7}' +
        '' +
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
    if (!String(CFG.REVIEW_URL || '').trim() || !(isPro()) || reviewDone()) return;
    clearTimeout(reviewTimer);
    reviewTimer = setTimeout(showReviewPrompt, delay || 3500);
  }
})();
