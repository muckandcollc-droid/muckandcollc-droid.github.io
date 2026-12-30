(function () {
  'use strict';
  var CFG = window.SCOPESIGN_CONFIG || {};
  var PAY_LINK = CFG.STRIPE_PAYMENT_LINK || '';
  var HASHES = CFG.PRO_UNLOCK_CODE_HASHES || [];
  var FREE_FOOTER = CFG.FREE_FOOTER || 'Created with ScopeSign';
  var PRICE = 15;
  var STORE = 'scopeSign.v1';
  var PRO_KEY = 'scopeSign.pro';
  var SAVED_KEY = 'scopeSign.saved';
  var DEFAULTS_KEY = 'scopeSign.defaults';
  var CLIENTS_KEY = 'scopeSign.clients';
  var PRO_CODE_KEY = 'scopeSign.proCode';
  var DISCLAIMER = 'Plain-English agreement template tool — not legal advice. Have a local attorney review terms for high-value or regulated jobs.';
  var DEFAULT_ACCENT = '#1c3d36';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function money(n) { var neg = n < 0; return (neg ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtDate(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return ''; return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); }
  function lines(s) { return String(s || '').split(/\r?\n/).map(function (x) { return x.replace(/^\s*[-•*]\s*/, '').trim(); }).filter(Boolean); }
  function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  var PRESETS = {
    handyman: {
      label: 'Handyman / Home Repair',
      scope: 'Inspect and complete the listed repairs at the job site\nSupply standard repair materials unless noted otherwise\nProtect floors and work areas during the job\nClean up the work area and haul away job debris',
      exclusions: 'Permits, unless listed in the scope\nHidden damage found behind walls, floors, or fixtures\nPainting or finish touch-ups beyond the repaired area',
      milestones: [{ label: 'Deposit to schedule', pct: 50 }, { label: 'Balance due on completion', pct: 50 }],
      warranty: 'Provider warrants workmanship for 30 days after completion. Manufacturer warranties on materials apply as provided by the manufacturer.',
      cancellation: 'Either party may cancel or reschedule with at least 48 hours\' notice. If the client cancels after materials are purchased, the client pays for those materials.',
      changes: 'Any work beyond this scope is a change order. Changes will be described in writing with the price adjustment and approved by the client before the extra work begins.'
    },
    remodeling: {
      label: 'Remodeling / Carpentry',
      scope: 'Complete the remodeling and carpentry work described for this project\nProvide labor, tools, and materials listed in the estimate\nCoordinate the work in stages and keep the client updated on progress\nRemove construction debris and leave the site broom-clean',
      exclusions: 'Structural, electrical, plumbing, or HVAC changes unless listed\nUnforeseen conditions such as rot, mold, or code upgrades\nFinish selections or allowances not listed in the estimate',
      milestones: [{ label: 'Deposit to order materials', pct: 30 }, { label: 'Progress payment at midpoint', pct: 40 }, { label: 'Final payment on completion', pct: 30 }],
      warranty: 'Provider warrants workmanship for 1 year after completion. This does not cover normal wear, misuse, or damage caused by others.',
      cancellation: 'The client may cancel before work starts; the deposit covers design time and materials already ordered. Either party may reschedule with 7 days\' notice.',
      changes: 'Changes to the scope, materials, or selections must be written as a change order signed by both parties, including any price and schedule adjustment, before the changed work is done.'
    },
    cleaning: {
      label: 'Cleaning Service',
      scope: 'Clean the agreed rooms and surfaces at the service address\nDust, vacuum, mop, and wipe down kitchens and bathrooms\nBring standard cleaning supplies and equipment\nFollow any access and pet instructions provided by the client',
      exclusions: 'Biohazard, mold, or pest cleanup\nExterior windows, inside ovens or refrigerators, and laundry unless listed\nMoving heavy furniture',
      milestones: [{ label: 'Payment due on completion of each visit', pct: 100 }],
      warranty: 'If the client is not satisfied with an area, tell the provider within 24 hours and the provider will return to re-clean that area at no charge.',
      cancellation: 'Please give at least 24 hours\' notice to cancel or reschedule. Late cancellations or lockouts may be charged a fee of up to 50% of the visit price.',
      changes: 'Extra tasks or rooms added on the day of service will be confirmed with the client, including any added cost, before they are done.'
    },
    landscaping: {
      label: 'Landscaping / Snow Removal',
      scope: 'Perform the agreed lawn care, landscaping, or snow removal visits\nMow, trim, edge, and blow off hard surfaces, or clear driveways and walkways of snow as agreed\nApply salt or ice melt only where the client approves\nLeave the property tidy after each visit',
      exclusions: 'Tree removal, irrigation repair, and hauling away large debris unless listed\nDamage from hidden objects under snow or grass\nServices outside the agreed season or visit schedule',
      milestones: [{ label: 'Deposit at the start of the season', pct: 25 }, { label: 'Balance billed monthly or per visit', pct: 75 }],
      warranty: 'Provider will return to correct any missed area reported within 48 hours of a visit at no charge. Plant survival depends on weather and watering and is not guaranteed unless stated.',
      cancellation: 'Either party may end ongoing service with 14 days\' written notice. Visits delayed by severe weather will be rescheduled as soon as conditions allow.',
      changes: 'Additional services, such as extra visits, mulch, or salting, will be quoted and approved by the client before the work is done.'
    },
    freelance: {
      label: 'Freelance / Consulting',
      scope: 'Provide the freelance or consulting services described for this project\nDeliver the agreed files, documents, or sessions\nInclude up to two rounds of revisions on deliverables\nKeep the client updated on progress',
      exclusions: 'Work outside the described deliverables\nAdditional revision rounds beyond those included\nThird-party costs such as stock assets, software, or printing',
      milestones: [{ label: 'Deposit to begin work', pct: 50 }, { label: 'Balance due on delivery', pct: 50 }],
      warranty: 'Provider will fix errors in the deliverables reported within 14 days of delivery at no charge. Results that depend on the client\'s business or third parties are not guaranteed.',
      cancellation: 'Either party may end this agreement with 7 days\' written notice. The client pays for work completed up to the cancellation date, and the deposit is non-refundable once work has started.',
      changes: 'Requests outside the agreed scope will be quoted as a change order with any added fee and timeline change, and approved by the client before work continues.'
    }
  };

  function presetState(key) {
    var p = PRESETS[key] || PRESETS.handyman;
    return {
      scope: p.scope, exclusions: p.exclusions,
      milestones: p.milestones.map(function (m) { return { label: m.label, pct: m.pct }; }),
      warranty: p.warranty, cancellation: p.cancellation, changes: p.changes
    };
  }

  function sampleState() {
    var ps = presetState('handyman');
    var t = today();
    return {
      mode: 'agreement', preset: 'handyman', sample: true,
      number: 'SA-' + t.slice(0, 4) + '-001', date: t,
      provider: { business: 'Sample Home Repair LLC', name: 'Alex Morgan', phone: '(555) 010-2233', email: 'alex@example.com', address: '100 Workshop Rd, White Lake, MI' },
      client: { name: 'Jordan Lee', phone: '(555) 010-8899', email: 'jordan@example.com' },
      jobsite: '42 Maple St, White Lake, MI',
      scope: ps.scope, exclusions: ps.exclusions, total: 850, milestones: ps.milestones,
      start: '', end: '', warranty: ps.warranty, cancellation: ps.cancellation, changes: ps.changes, extra: '',
      co: { number: 'CO-001', date: t, original: 'SA-' + t.slice(0, 4) + '-001', originalTotal: 850, desc: 'Replace rotted subfloor section found under the bathroom vanity (about 12 sq ft)\nInstall new moisture barrier', reason: 'Hidden damage found during repair', adjust: 320, schedule: 'Adds 1 working day', terms: ps.changes },
      sig: { provider: '', client: '', providerDate: '', clientDate: '' },
      brand: { logo: '', color: DEFAULT_ACCENT }
    };
  }

  var state = load() || sampleState();

  function load() {
    try { var raw = localStorage.getItem(STORE); if (raw) { var s = JSON.parse(raw); if (s && s.provider && s.co && s.sig) return s; } } catch (e) {}
    return null;
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { status('Could not save on this device (storage full?).'); } }
  function isPro() { try { return localStorage.getItem(PRO_KEY) === '1'; } catch (e) { return false; } }
  function getProCode() { try { return localStorage.getItem(PRO_CODE_KEY) || ''; } catch (e) { return ''; } }
  function showUnlockBanner(code) {
    var b = $('unlock-banner'), el = $('saved-unlock-code');
    var c = (code || getProCode() || '').trim().toUpperCase();
    if (!b || !el || !c) return;
    el.textContent = c;
    b.hidden = false;
  }
  function renderSavedClients() {
    var sel = $('saved-client-select'), del = $('btn-delete-client');
    if (!sel) return;
    var list = getJSON(CLIENTS_KEY, []);
    sel.innerHTML = '<option value="">' + (list.length ? 'Pick saved client (' + list.length + ')…' : 'No saved clients yet') + '</option>' +
      list.map(function (c, i) { return '<option value="' + i + '">' + esc(c.name || 'Unnamed client') + (c.jobsite ? ' — ' + esc(c.jobsite.slice(0, 28)) : '') + '</option>'; }).join('');
    if (del) del.hidden = !list.length || !isPro();
  }
  function setPro(v) { try { localStorage.setItem(PRO_KEY, v ? '1' : '0'); } catch (e) {}
    if (isPro()) scheduleReviewPrompt(3500);
  }
  function status(msg) { var el = $('status'); if (el) el.textContent = msg || ''; }

  /* ---------- field binding ---------- */
  var FIELDS = {
    'f-number': ['number'], 'f-date': ['date'],
    'f-p-business': ['provider', 'business'], 'f-p-name': ['provider', 'name'], 'f-p-phone': ['provider', 'phone'], 'f-p-email': ['provider', 'email'], 'f-p-address': ['provider', 'address'],
    'f-c-name': ['client', 'name'], 'f-c-phone': ['client', 'phone'], 'f-c-email': ['client', 'email'], 'f-jobsite': ['jobsite'],
    'f-scope': ['scope'], 'f-exclusions': ['exclusions'], 'f-total': ['total'], 'f-start': ['start'], 'f-end': ['end'],
    'f-warranty': ['warranty'], 'f-cancel': ['cancellation'], 'f-changes': ['changes'], 'f-extra': ['extra'],
    'f-co-number': ['co', 'number'], 'f-co-date': ['co', 'date'], 'f-co-original': ['co', 'original'], 'f-co-original-total': ['co', 'originalTotal'],
    'f-co-desc': ['co', 'desc'], 'f-co-reason': ['co', 'reason'], 'f-co-adjust': ['co', 'adjust'], 'f-co-schedule': ['co', 'schedule'], 'f-co-terms': ['co', 'terms'],
    'sig-provider-date': ['sig', 'providerDate'], 'sig-client-date': ['sig', 'clientDate']
  };
  var NUMS = { 'f-total': 1, 'f-co-original-total': 1, 'f-co-adjust': 1 };
  function getPath(p) { return p.length === 1 ? state[p[0]] : state[p[0]][p[1]]; }
  function setPath(p, v) { if (p.length === 1) state[p[0]] = v; else state[p[0]][p[1]] = v; }
  function fillFields() {
    Object.keys(FIELDS).forEach(function (id) { var v = getPath(FIELDS[id]); $(id).value = v == null ? '' : v; });
  }

  /* ---------- milestones ---------- */
  function renderMilestones() {
    var box = $('milestones');
    box.innerHTML = state.milestones.map(function (m, i) {
      return '<div class="ms-row" data-i="' + i + '">' +
        '<input class="ms-label" type="text" maxlength="80" aria-label="Payment description" value="' + esc(m.label) + '">' +
        '<input class="ms-pct" type="number" inputmode="decimal" min="0" max="100" step="1" aria-label="Percent of total" value="' + esc(m.pct) + '"><span class="ms-sym">%</span>' +
        '<button type="button" class="icon-btn ms-del" aria-label="Remove payment">×</button></div>';
    }).join('');
    updateMilestoneNote();
  }
  function milestoneAmount(m) { return Math.round(num(state.total) * num(m.pct)) / 100; }
  function updateMilestoneNote() {
    var sum = state.milestones.reduce(function (a, m) { return a + num(m.pct); }, 0);
    var el = $('milestone-note');
    el.textContent = state.milestones.length ? ('Payments add up to ' + (Math.round(sum * 100) / 100) + '% of ' + money(num(state.total)) + '.' + (Math.abs(sum - 100) > 0.01 ? ' They should add up to 100%.' : '')) : 'No payment schedule yet.';
    el.className = 'small ' + (Math.abs(sum - 100) > 0.01 ? 'warn' : 'muted');
  }

  /* ---------- presets & mode ---------- */
  function renderPresets() {
    $('presets').innerHTML = Object.keys(PRESETS).map(function (k) {
      return '<button type="button" class="preset-btn' + (state.preset === k ? ' active' : '') + '" data-preset="' + k + '">' + esc(PRESETS[k].label) + '</button>';
    }).join('');
  }
  function applyPreset(k) {
    var ps = presetState(k);
    state.preset = k;
    state.scope = ps.scope; state.exclusions = ps.exclusions; state.milestones = ps.milestones;
    state.warranty = ps.warranty; state.cancellation = ps.cancellation; state.changes = ps.changes;
    state.co.terms = ps.changes;
    state.sample = false;
    save(); fillFields(); renderMilestones(); renderPresets(); renderPreview();
    status(PRESETS[k].label + ' preset applied. Edit anything to fit the job.');
  }
  function effectiveMode() { return state.mode === 'change' && isPro() ? 'change' : 'agreement'; }
  function renderMode() {
    var m = effectiveMode();
    $('mode-agreement').classList.toggle('active', m === 'agreement');
    $('mode-agreement').setAttribute('aria-selected', m === 'agreement');
    $('mode-change').classList.toggle('active', m === 'change');
    $('mode-change').setAttribute('aria-selected', m === 'change');
    $('agreement-fields').hidden = m !== 'agreement';
    $('change-fields').hidden = m !== 'change';
    $('co-pro-tag').hidden = isPro();
    updateCoTotal();
  }
  function updateCoTotal() {
    var nt = num(state.co.originalTotal) + num(state.co.adjust);
    $('co-newtotal').textContent = 'New contract total: ' + money(nt);
  }

  /* ---------- document HTML ---------- */
  function accent() { return isPro() && state.brand && state.brand.color ? state.brand.color : DEFAULT_ACCENT; }
  function logoHtml() { return isPro() && state.brand && state.brand.logo ? '<img class="doc-logo" src="' + state.brand.logo + '" alt="">' : ''; }
  function listHtml(s) { var l = lines(s); return l.length ? '<ul>' + l.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="doc-empty">—</p>'; }
  function para(s) { return s ? '<p>' + esc(s).replace(/\n/g, '<br>') + '</p>' : '<p class="doc-empty">—</p>'; }
  function partyLine(parts) { return parts.filter(Boolean).map(esc).join(' · '); }

  function sigHtml(who, label, name) {
    var img = state.sig[who];
    var d = fmtDate(state.sig[who + 'Date']);
    return '<div class="doc-sig"><div class="doc-sig-img">' + (img ? '<img src="' + img + '" alt="' + esc(label) + '">' : '') + '</div>' +
      '<div class="doc-sig-line">' + esc(label) + (name ? ': ' + esc(name) : '') + '</div>' +
      '<div class="doc-sig-date">Date: ' + (d ? esc(d) : '____________________') + '</div></div>';
  }

  function headerHtml(title, no, date) {
    var p = state.provider;
    return '<div class="doc-head">' + logoHtml() + '<div class="doc-head-text"><div class="doc-biz">' + esc(p.business || p.name || 'Your Business') + '</div>' +
      '<div class="doc-contact">' + partyLine([p.business ? p.name : '', p.phone, p.email, p.address]) + '</div></div></div>' +
      '<h1 class="doc-title">' + esc(title) + '</h1>' +
      '<div class="doc-meta"><span>' + esc(no || '') + '</span><span>' + esc(fmtDate(date)) + '</span></div>';
  }
  function partiesHtml() {
    var p = state.provider, c = state.client;
    return '<div class="doc-parties"><div><div class="doc-label">Provider</div><strong>' + esc(p.business || p.name || '—') + '</strong>' +
      (p.business && p.name ? '<br>' + esc(p.name) : '') + (p.phone ? '<br>' + esc(p.phone) : '') + (p.email ? '<br>' + esc(p.email) : '') + '</div>' +
      '<div><div class="doc-label">Client</div><strong>' + esc(c.name || '—') + '</strong>' + (c.phone ? '<br>' + esc(c.phone) : '') + (c.email ? '<br>' + esc(c.email) : '') + '</div>' +
      '<div><div class="doc-label">Job site</div>' + esc(state.jobsite || '—') + '</div></div>';
  }
  function footerHtml() {
    return '<div class="doc-disclaimer">' + esc(DISCLAIMER) + '</div>' + (isPro() ? '' : '<div class="doc-foot">' + esc(FREE_FOOTER) + '</div>');
  }

  function agreementHtml() {
    var total = num(state.total);
    var rows = state.milestones.map(function (m) {
      return '<tr><td>' + esc(m.label) + '</td><td class="num">' + (Math.round(num(m.pct) * 100) / 100) + '%</td><td class="num">' + money(milestoneAmount(m)) + '</td></tr>';
    }).join('');
    var h = '<div class="doc-page" style="--doc-accent:' + esc(accent()) + '">';
    h += headerHtml('Service Agreement', 'Agreement # ' + (state.number || ''), state.date);
    h += partiesHtml();
    h += '<p class="doc-intro">This Service Agreement is between the Provider and the Client named above for the work described below.</p>';
    h += '<h2>1. Scope of Work</h2>' + listHtml(state.scope);
    h += '<h2>2. Not Included</h2>' + listHtml(state.exclusions);
    h += '<h2>3. Price &amp; Payment Schedule</h2><p>Total price: <strong>' + money(total) + '</strong></p>';
    if (rows) h += '<table class="doc-table"><thead><tr><th>Payment</th><th class="num">Share</th><th class="num">Amount</th></tr></thead><tbody>' + rows + '</tbody></table>';
    h += '<h2>4. Schedule</h2><p>Start date: ' + esc(fmtDate(state.start) || 'To be scheduled') + '<br>Estimated completion: ' + esc(fmtDate(state.end) || 'To be confirmed') + '</p>';
    h += '<h2>5. Warranty &amp; Workmanship</h2>' + para(state.warranty);
    h += '<h2>6. Cancellation &amp; Rescheduling</h2>' + para(state.cancellation);
    h += '<h2>7. Change Orders</h2>' + para(state.changes);
    var n = 8;
    if (state.extra && state.extra.trim()) { h += '<h2>' + n + '. Additional Terms</h2>' + para(state.extra); n++; }
    h += '<h2>' + n + '. Signatures</h2><p>By signing, both parties agree to the scope, price, and terms above.</p>';
    h += '<div class="doc-sigs">' + sigHtml('provider', 'Provider', state.provider.name || state.provider.business) + sigHtml('client', 'Client', state.client.name) + '</div>';
    h += footerHtml() + '</div>';
    return h;
  }

  function changeHtml() {
    var co = state.co;
    var orig = num(co.originalTotal), adj = num(co.adjust), nt = orig + adj;
    var h = '<div class="doc-page" style="--doc-accent:' + esc(accent()) + '">';
    h += headerHtml('Change Order Addendum', 'Change Order # ' + (co.number || ''), co.date);
    h += partiesHtml();
    h += '<p class="doc-intro">This Change Order amends the Service Agreement <strong># ' + esc(co.original || '________') + '</strong> between the Provider and the Client. All other terms of the original agreement stay the same.</p>';
    h += '<h2>1. Added or Changed Work</h2>' + listHtml(co.desc);
    if (co.reason) h += '<p><strong>Reason:</strong> ' + esc(co.reason) + '</p>';
    h += '<h2>2. Price Adjustment</h2><table class="doc-table"><tbody>' +
      '<tr><td>Original agreement total</td><td class="num">' + money(orig) + '</td></tr>' +
      '<tr><td>Change order adjustment</td><td class="num">' + (adj > 0 ? '+' : '') + money(adj) + '</td></tr>' +
      '<tr class="doc-total"><td>New contract total</td><td class="num">' + money(nt) + '</td></tr></tbody></table>';
    h += '<h2>3. Schedule Impact</h2>' + para(co.schedule || 'No change to the schedule.');
    h += '<h2>4. Terms</h2>' + para(co.terms);
    h += '<h2>5. Approval</h2><p>By signing, the Client approves the changed work, price adjustment, and schedule impact above.</p>';
    h += '<div class="doc-sigs">' + sigHtml('provider', 'Provider', state.provider.name || state.provider.business) + sigHtml('client', 'Client', state.client.name) + '</div>';
    h += footerHtml() + '</div>';
    return h;
  }
  function docHtml() { return effectiveMode() === 'change' ? changeHtml() : agreementHtml(); }
  function renderPreview() { $('doc-preview').innerHTML = docHtml(); }

  /* ---------- signature pads ---------- */
  var pads = {};
  function setupPad(who) {
    var cv = $('sig-' + who);
    var ctx = cv.getContext('2d');
    var drawing = false, last = null, dirty = false;
    function resize() {
      var rect = cv.getBoundingClientRect();
      if (!rect.width) return;
      var ratio = Math.max(window.devicePixelRatio || 1, 1);
      var data = state.sig[who];
      cv.width = Math.round(rect.width * ratio); cv.height = Math.round(rect.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14213d';
      if (data) { var im = new Image(); im.onload = function () { ctx.drawImage(im, 0, 0, rect.width, rect.height); }; im.src = data; }
    }
    function pos(ev) { var r = cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
    cv.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); drawing = true; dirty = false; last = pos(ev);
      try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
      ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, Math.PI * 2); ctx.fillStyle = '#14213d'; ctx.fill(); dirty = true;
    });
    cv.addEventListener('pointermove', function (ev) {
      if (!drawing) return; ev.preventDefault();
      var p = pos(ev); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; dirty = true;
    });
    function end() {
      if (!drawing) return; drawing = false;
      if (dirty) {
        state.sig[who] = cv.toDataURL('image/png');
        if (!state.sig[who + 'Date']) { state.sig[who + 'Date'] = today(); $('sig-' + who + '-date').value = state.sig[who + 'Date']; }
        save(); renderPreview();
      }
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', function () { if (drawing) end(); });
    $('sig-' + who + '-clear').addEventListener('click', function () {
      state.sig[who] = ''; save(); resize(); renderPreview();
    });
    pads[who] = { resize: resize };
    resize();
  }
  function resizePads() { Object.keys(pads).forEach(function (k) { pads[k].resize(); }); }

  /* ---------- brand ---------- */
  function renderBrand() {
    var has = isPro() && !!state.brand.logo;
    $('logo-preview').hidden = !has; $('btn-logo-remove').hidden = !has;
    if (has) $('logo-preview').src = state.brand.logo;
    $('brand-color').value = state.brand.color || DEFAULT_ACCENT;
  }
  function handleLogo(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var im = new Image();
      im.onload = function () {
        var max = 400, sc = Math.min(1, max / Math.max(im.width, im.height));
        var c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        state.brand.logo = c.toDataURL('image/png'); save(); renderBrand(); renderPreview(); status('Logo added.');
      };
      im.onerror = function () { status('That image could not be read.'); };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------- saved docs, defaults, backup ---------- */
  function getJSON(k, fb) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? fb : v; } catch (e) { return fb; } }
  function setJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { status('Could not save (storage full?).'); } }
  function renderSaved() {
    var list = getJSON(SAVED_KEY, []);
    var box = $('saved-list');
    if (!isPro()) { box.innerHTML = '<p class="muted small">Saving agreements for later is a Pro feature.</p>'; return; }
    if (!list.length) { box.innerHTML = '<p class="muted small">No saved agreements yet.</p>'; return; }
    box.innerHTML = list.map(function (d) {
      return '<div class="sp" data-id="' + esc(d.id) + '"><span><strong>' + esc(d.name) + '</strong> <span class="muted small">' + esc(d.kind) + ' · ' + esc(new Date(d.savedAt).toLocaleDateString()) + '</span></span>' +
        '<span class="row-actions"><button type="button" class="btn btn-ghost btn-small sv-open">Open</button><button type="button" class="btn btn-ghost btn-small sv-del">Delete</button></span></div>';
    }).join('');
  }
  function download(name, blob) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  /* ---------- Pro modal & unlock ---------- */
  var purchaseTracked = false;
  function trackCheckout() {
    try { if (typeof gtag === 'function') gtag('event', 'begin_checkout', { currency: 'USD', value: PRICE, items: [{ item_id: 'scopesign_pro', item_name: 'ScopeSign Pro' }] }); } catch (e) {}
  }
  function trackPurchase() {
    try {
      var key = 'scopeSign.purchaseTracked';
      var seen = purchaseTracked;
      try { seen = seen || sessionStorage.getItem(key) === '1'; } catch (e) {}
      if (seen) return;
      if (typeof gtag === 'function') {
        gtag('event', 'purchase', { currency: 'USD', value: PRICE, transaction_id: 'scopesign_' + Date.now(), items: [{ item_id: 'scopesign_pro', item_name: 'ScopeSign Pro' }] });
        purchaseTracked = true;
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
      }
    } catch (e) {}
  }
  function openModal(id) { var m = $(id); m.hidden = false; m.classList.remove('hidden'); }
  function closeModal(id) { var m = $(id); m.hidden = true; m.classList.add('hidden'); }
  function openPro(reason) {
    if (isPro()) { showUnlockBanner(getProCode()); status('Pro is already unlocked on this device. Your restore code is shown above.'); return; }
    $('pro-reason').textContent = reason || 'Unlock clean client-ready PDFs, change order addendums, your logo and brand color, saved defaults, and unlimited saved agreements. No subscription.';
    $('unlock-msg').textContent = ''; $('unlock-msg').className = 'unlock-msg';
    var link = $('stripe-link');
    if (PAY_LINK.indexOf('https://buy.stripe.com/') === 0) link.href = PAY_LINK;
    openModal('pro-modal');
  }
  function afterUnlock() { renderAll(); }
  async function sha256(text) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  async function tryUnlock(code) {
    var normalized = String(code || '').trim().toUpperCase();
    if (!normalized) return false;
    var hash = await sha256(normalized);
    if (HASHES.indexOf(hash) === -1) return false;
    try { localStorage.setItem(PRO_CODE_KEY, String(code || '').trim().toUpperCase()); } catch (e) {}
    setPro(true);
    afterUnlock();
    showUnlockBanner(code);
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
    else status('That unlock link did not work. Enter your code under Pro.');
  }

  /* ---------- print / PDF ---------- */
  function doPrint() {
    $('print-root').innerHTML = docHtml();
    window.print();
  }
  function fileBase() {
    var c = state.client.name ? '-' + state.client.name.replace(/[^a-z0-9]+/gi, '-') : '';
    return (effectiveMode() === 'change' ? 'ScopeSign-Change-Order-' + (state.co.number || '') : 'ScopeSign-Agreement-' + (state.number || '')) + c;
  }
  function downloadPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) { doPrint(); return; }
    var jsPDF = window.jspdf.jsPDF;
    var doc = new jsPDF({ unit: 'pt', format: 'letter' });
    var W = 612, H = 792, M = 50, y = M, CW = W - 2 * M;
    var acc = accent();
    function hex(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join(''); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]; }
    var A = hex(acc);
    function need(h) { if (y + h > H - M - 10) { doc.addPage(); y = M; } }
    function text(str, size, style, opt) {
      opt = opt || {};
      doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size);
      var ls = doc.splitTextToSize(String(str), opt.w || CW);
      var lh = size * 1.35;
      ls.forEach(function (ln) { need(lh); doc.text(ln, opt.x || M, y + size); y += lh; });
    }
    function heading(t) { need(34); y += 8; doc.setTextColor(A[0], A[1], A[2]); text(t, 12, 'bold'); doc.setTextColor(20, 20, 20); y += 1; }
    function bullets(s) { var l = lines(s); if (!l.length) { text('—', 10.5); return; } l.forEach(function (x) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); var ls = doc.splitTextToSize(x, CW - 14); var lh = 14.2; ls.forEach(function (ln, i) { need(lh); if (i === 0) doc.text('•', M + 2, y + 10.5); doc.text(ln, M + 14, y + 10.5); y += lh; }); }); }
    function paraT(s) { text(s || '—', 10.5); }

    // header
    var logoW = 0;
    if (isPro() && state.brand.logo) {
      try { var props = doc.getImageProperties(state.brand.logo); var lh2 = 46; logoW = Math.min(120, props.width * lh2 / props.height); doc.addImage(state.brand.logo, 'PNG', M, y, logoW, lh2); logoW += 12; } catch (e) { logoW = 0; }
    }
    var p = state.provider;
    doc.setTextColor(A[0], A[1], A[2]); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
    doc.text(p.business || p.name || 'Your Business', M + logoW, y + 16);
    doc.setTextColor(80, 80, 80); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    var contact = [p.business ? p.name : '', p.phone, p.email, p.address].filter(Boolean).join('  |  ');
    doc.splitTextToSize(contact, CW - logoW).slice(0, 2).forEach(function (ln, i) { doc.text(ln, M + logoW, y + 30 + i * 11); });
    y += Math.max(logoW ? 50 : 0, 56);
    doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(1.5); doc.line(M, y, W - M, y); y += 10;
    doc.setTextColor(20, 20, 20);

    var isCO = effectiveMode() === 'change';
    text(isCO ? 'Change Order Addendum' : 'Service Agreement', 19, 'bold');
    doc.setTextColor(80, 80, 80);
    text((isCO ? 'Change Order # ' + (state.co.number || '') : 'Agreement # ' + (state.number || '')) + '      ' + fmtDate(isCO ? state.co.date : state.date), 10);
    doc.setTextColor(20, 20, 20);
    y += 6;
    // parties
    var c = state.client;
    var colW = CW / 3;
    var cols = [
      ['PROVIDER', [p.business || p.name, p.business ? p.name : '', p.phone, p.email]],
      ['CLIENT', [c.name, c.phone, c.email]],
      ['JOB SITE', [state.jobsite]]
    ];
    var startY = y, maxY = y;
    cols.forEach(function (col, i) {
      y = startY; var x = M + i * colW;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(110, 110, 110); doc.text(col[0], x, y + 8); y += 12;
      doc.setTextColor(20, 20, 20);
      col[1].filter(Boolean).forEach(function (v, j) { doc.setFont('helvetica', j === 0 ? 'bold' : 'normal'); doc.setFontSize(10); doc.splitTextToSize(String(v), colW - 8).forEach(function (ln) { doc.text(ln, x, y + 10); y += 13; }); });
      if (y > maxY) maxY = y;
    });
    y = maxY + 8; doc.setFont('helvetica', 'normal');

    function table(rows, cols2) {
      rows.forEach(function (r, ri) {
        need(18);
        if (r.head) { doc.setFillColor(240, 236, 228); doc.rect(M, y, CW, 18, 'F'); }
        doc.setFont('helvetica', r.head || r.bold ? 'bold' : 'normal'); doc.setFontSize(10);
        doc.text(String(r.cells[0]), M + 4, y + 12.5);
        for (var k = 1; k < r.cells.length; k++) doc.text(String(r.cells[k]), W - M - 4 - (r.cells.length - 1 - k) * 80, y + 12.5, { align: 'right' });
        y += 18; doc.setDrawColor(200, 200, 200); doc.setLineWidth(0.5); doc.line(M, y, W - M, y);
      });
      y += 4;
    }

    if (!isCO) {
      paraT('This Service Agreement is between the Provider and the Client named above for the work described below.');
      heading('1. Scope of Work'); bullets(state.scope);
      heading('2. Not Included'); bullets(state.exclusions);
      heading('3. Price & Payment Schedule'); text('Total price: ' + money(num(state.total)), 10.5, 'bold');
      if (state.milestones.length) table([{ head: true, cells: ['Payment', 'Share', 'Amount'] }].concat(state.milestones.map(function (m) { return { cells: [m.label, (Math.round(num(m.pct) * 100) / 100) + '%', money(milestoneAmount(m))] }; })));
      heading('4. Schedule'); paraT('Start date: ' + (fmtDate(state.start) || 'To be scheduled')); paraT('Estimated completion: ' + (fmtDate(state.end) || 'To be confirmed'));
      heading('5. Warranty & Workmanship'); paraT(state.warranty);
      heading('6. Cancellation & Rescheduling'); paraT(state.cancellation);
      heading('7. Change Orders'); paraT(state.changes);
      var n = 8;
      if (state.extra && state.extra.trim()) { heading(n + '. Additional Terms'); paraT(state.extra); n++; }
      heading(n + '. Signatures'); paraT('By signing, both parties agree to the scope, price, and terms above.');
    } else {
      var co = state.co, orig = num(co.originalTotal), adj = num(co.adjust);
      paraT('This Change Order amends the Service Agreement # ' + (co.original || '________') + ' between the Provider and the Client. All other terms of the original agreement stay the same.');
      heading('1. Added or Changed Work'); bullets(co.desc);
      if (co.reason) paraT('Reason: ' + co.reason);
      heading('2. Price Adjustment');
      table([{ cells: ['Original agreement total', money(orig)] }, { cells: ['Change order adjustment', (adj > 0 ? '+' : '') + money(adj)] }, { bold: true, cells: ['New contract total', money(orig + adj)] }]);
      heading('3. Schedule Impact'); paraT(co.schedule || 'No change to the schedule.');
      heading('4. Terms'); paraT(co.terms);
      heading('5. Approval'); paraT('By signing, the Client approves the changed work, price adjustment, and schedule impact above.');
    }

    // signatures
    need(120); y += 14;
    var sw = (CW - 30) / 2;
    [['provider', 'Provider', p.name || p.business], ['client', 'Client', c.name]].forEach(function (s, i) {
      var x = M + i * (sw + 30);
      if (state.sig[s[0]]) { try { doc.addImage(state.sig[s[0]], 'PNG', x, y, sw, 60); } catch (e) {} }
      doc.setDrawColor(60, 60, 60); doc.setLineWidth(0.7); doc.line(x, y + 64, x + sw, y + 64);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(20, 20, 20);
      doc.text(s[1] + (s[2] ? ': ' + s[2] : ''), x, y + 77);
      var d = fmtDate(state.sig[s[0] + 'Date']);
      doc.text('Date: ' + (d || '____________________'), x, y + 90);
    });
    y += 106;
    need(40);
    doc.setDrawColor(210, 210, 210); doc.line(M, y, W - M, y); y += 4;
    doc.setTextColor(110, 110, 110); text(DISCLAIMER, 8, 'italic');
    if (!isPro()) { doc.setTextColor(140, 140, 140); text(FREE_FOOTER, 8, 'normal'); }
    doc.save(fileBase() + '.pdf');
    status('PDF downloaded.');
  }

  /* ---------- render all ---------- */
  function renderAll() {
    fillFields(); renderMilestones(); renderPresets(); renderMode(); renderBrand(); renderSaved(); renderSavedClients(); renderPreview();
    $('btn-pro').textContent = isPro() ? 'Pro unlocked' : 'Pro · $15';
    setTimeout(resizePads, 0);
  }

  function bind() {
    Object.keys(FIELDS).forEach(function (id) {
      $(id).addEventListener('input', function () {
        setPath(FIELDS[id], NUMS[id] ? num(this.value) : this.value);
        state.sample = false; save(); updateMilestoneNote(); updateCoTotal(); renderPreview();
      });
    });
    $('milestones').addEventListener('input', function (ev) {
      var row = ev.target.closest('.ms-row'); if (!row) return;
      var i = +row.getAttribute('data-i');
      if (ev.target.classList.contains('ms-label')) state.milestones[i].label = ev.target.value;
      if (ev.target.classList.contains('ms-pct')) state.milestones[i].pct = num(ev.target.value);
      save(); updateMilestoneNote(); renderPreview();
    });
    $('milestones').addEventListener('click', function (ev) {
      var b = ev.target.closest('.ms-del'); if (!b) return;
      var i = +b.closest('.ms-row').getAttribute('data-i');
      state.milestones.splice(i, 1); save(); renderMilestones(); renderPreview();
    });
    $('btn-add-milestone').addEventListener('click', function () { state.milestones.push({ label: 'Payment', pct: 0 }); save(); renderMilestones(); renderPreview(); });
    $('presets').addEventListener('click', function (ev) { var b = ev.target.closest('[data-preset]'); if (b) applyPreset(b.getAttribute('data-preset')); });
    $('mode-agreement').addEventListener('click', function () { state.mode = 'agreement'; save(); renderMode(); renderPreview(); });
    $('mode-change').addEventListener('click', function () {
      if (!isPro()) { openPro('Change Order Addendums are a Pro feature. Pro is $15 once, no subscription.'); return; }
      state.mode = 'change';
      if (!state.co.original) state.co.original = state.number;
      if (!num(state.co.originalTotal)) state.co.originalTotal = num(state.total);
      save(); fillFields(); renderMode(); renderPreview();
    });

    // brand
    $('logo-file').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0]; ev.target.value = '';
      if (!isPro()) { openPro('Adding your company logo is a Pro feature. Pro is $15 once.'); return; }
      if (f) handleLogo(f);
    });
    $('btn-logo-remove').addEventListener('click', function () { state.brand.logo = ''; save(); renderBrand(); renderPreview(); });
    $('brand-color').addEventListener('input', function () {
      if (!isPro()) { this.value = DEFAULT_ACCENT; openPro('Brand accent color is a Pro feature. Pro is $15 once.'); return; }
      state.brand.color = this.value; save(); renderPreview();
    });

    // defaults
    $('btn-save-defaults').addEventListener('click', function () {
      if (!isPro()) { openPro('Saved business defaults are a Pro feature. Pro is $15 once.'); return; }
      setJSON(DEFAULTS_KEY, { provider: state.provider, brand: state.brand }); status('Business defaults saved on this device.');
    });
    $('btn-apply-defaults').addEventListener('click', function () {
      if (!isPro()) { openPro('Saved business defaults are a Pro feature. Pro is $15 once.'); return; }
      var d = getJSON(DEFAULTS_KEY, null);
      if (!d) { status('No saved defaults yet. Tap "Save my business as defaults" first.'); return; }
      state.provider = Object.assign({}, state.provider, d.provider || {});
      if (d.brand) state.brand = Object.assign({}, state.brand, d.brand);
      save(); fillFields(); renderBrand(); renderPreview(); status('Saved defaults applied.');
    });

    // saved clients (Pro)
    if ($('btn-save-client')) {
      $('btn-save-client').addEventListener('click', function () {
        if (!isPro()) { openPro('Saved client defaults are a Pro feature. Pro is $15 once.'); return; }
        var name = (state.client.name || '').trim();
        if (!name) { status('Enter a client name first, then tap Save client.'); return; }
        var list = getJSON(CLIENTS_KEY, []);
        var entry = { name: name, phone: state.client.phone || '', email: state.client.email || '', jobsite: state.jobsite || '' };
        var idx = list.findIndex(function (c) { return (c.name || '').toLowerCase() === name.toLowerCase(); });
        if (idx >= 0) list[idx] = entry; else list.unshift(entry);
        setJSON(CLIENTS_KEY, list);
        renderSavedClients();
        status('Client "' + name + '" saved on this device.');
      });
    }
    if ($('saved-client-select')) {
      $('saved-client-select').addEventListener('change', function () {
        if (!this.value) return;
        if (!isPro()) { this.value = ''; openPro('Saved client defaults are a Pro feature. Pro is $15 once.'); return; }
        var list = getJSON(CLIENTS_KEY, []);
        var c = list[Number(this.value)];
        if (!c) return;
        state.client = { name: c.name || '', phone: c.phone || '', email: c.email || '' };
        state.jobsite = c.jobsite || '';
        save(); fillFields(); renderPreview();
        status('Loaded saved client "' + (c.name || '') + '".');
      });
    }
    if ($('btn-delete-client')) {
      $('btn-delete-client').addEventListener('click', function () {
        if (!isPro()) return;
        var sel = $('saved-client-select');
        var idx = sel && sel.value !== '' ? Number(sel.value) : -1;
        if (idx < 0) { status('Pick a saved client from the dropdown first to remove it.'); return; }
        var list = getJSON(CLIENTS_KEY, []);
        list.splice(idx, 1);
        setJSON(CLIENTS_KEY, list);
        renderSavedClients();
        status('Saved client removed.');
      });
    }
    if ($('btn-copy-code')) {
      $('btn-copy-code').addEventListener('click', function () {
        var c = getProCode();
        if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { status('Unlock code copied.'); }).catch(function () {});
      });
    }
    if ($('btn-copy-restore')) {
      $('btn-copy-restore').addEventListener('click', function () {
        var c = getProCode();
        if (c && navigator.clipboard) {
          var url = location.origin + location.pathname + '?unlock=' + encodeURIComponent(c);
          navigator.clipboard.writeText(url).then(function () { status('Restore link copied — bookmark it for another device.'); }).catch(function () {});
        }
      });
    }
    if ($('btn-dismiss-unlock')) {
      $('btn-dismiss-unlock').addEventListener('click', function () { $('unlock-banner').hidden = true; });
    }

    // saved docs
    $('btn-save-doc').addEventListener('click', function () {
      if (!isPro()) { openPro('Unlimited saved agreements is a Pro feature. Pro is $15 once.'); return; }
      var list = getJSON(SAVED_KEY, []);
      var isCO = effectiveMode() === 'change';
      var name = (isCO ? 'Change Order ' + (state.co.number || '') : 'Agreement ' + (state.number || '')) + (state.client.name ? ' — ' + state.client.name : '');
      list.unshift({ id: uid(), name: name, kind: isCO ? 'Change order' : 'Service agreement', savedAt: Date.now(), state: JSON.parse(JSON.stringify(state)) });
      setJSON(SAVED_KEY, list); renderSaved(); status('Saved "' + name + '".');
    });
    $('saved-list').addEventListener('click', function (ev) {
      var row = ev.target.closest('.sp'); if (!row) return;
      var id = row.getAttribute('data-id');
      var list = getJSON(SAVED_KEY, []);
      if (ev.target.classList.contains('sv-open')) {
        var d = list.filter(function (x) { return x.id === id; })[0];
        if (d) { state = d.state; save(); renderAll(); status('Opened "' + d.name + '".'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      } else if (ev.target.classList.contains('sv-del')) {
        setJSON(SAVED_KEY, list.filter(function (x) { return x.id !== id; })); renderSaved(); status('Deleted.');
      }
    });
    $('btn-new-doc').addEventListener('click', function () {
      var s = sampleState();
      s.sample = false;
      s.provider = isPro() && getJSON(DEFAULTS_KEY, null) ? Object.assign({}, getJSON(DEFAULTS_KEY, null).provider) : { business: '', name: '', phone: '', email: '', address: '' };
      s.client = { name: '', phone: '', email: '' }; s.jobsite = ''; s.total = 0;
      if (isPro() && getJSON(DEFAULTS_KEY, null) && getJSON(DEFAULTS_KEY, null).brand) s.brand = getJSON(DEFAULTS_KEY, null).brand;
      s.number = 'SA-' + today().slice(0, 4) + '-' + String(getJSON(SAVED_KEY, []).length + 1).padStart(3, '0');
      state = s; save(); renderAll(); status('Started a new agreement.');
    });
    $('btn-backup').addEventListener('click', function () {
      if (!isPro()) { openPro('JSON backup is a Pro feature. Pro is $15 once.'); return; }
      download('scopesign-backup-' + today() + '.json', new Blob([JSON.stringify({ app: 'ScopeSign', version: 1, state: state, saved: getJSON(SAVED_KEY, []), defaults: getJSON(DEFAULTS_KEY, null), clients: getJSON(CLIENTS_KEY, []) }, null, 2)], { type: 'application/json' }));
      status('Backup downloaded.');
    });
    $('restore-file').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!isPro()) { openPro('Backup and restore is a Pro feature. Pro is $15 once.'); ev.target.value = ''; return; }
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          if (!data || !data.state || !data.state.provider || !data.state.co) throw new Error('bad');
          state = data.state;
          if (Array.isArray(data.saved)) setJSON(SAVED_KEY, data.saved);
          if (data.defaults) setJSON(DEFAULTS_KEY, data.defaults);
          if (Array.isArray(data.clients)) setJSON(CLIENTS_KEY, data.clients);
          save(); renderAll(); status('Backup restored.');
        } catch (e) { status('That file is not a ScopeSign backup.'); }
      };
      reader.readAsText(file);
      ev.target.value = '';
    });

    $('btn-print').addEventListener('click', doPrint);
    $('btn-pdf').addEventListener('click', downloadPdf);
    window.addEventListener('beforeprint', function () { $('print-root').innerHTML = docHtml(); });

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
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resizePads, 150); });
  }

  setupPad('provider');
  setupPad('client');
  renderAll();
  bind();
  handleUrlUnlock();
  scheduleReviewPrompt(4000);
  window.ScopeSign = { state: function () { return state; }, docHtml: docHtml };

  /* ---------------- Review prompt (Pro only) ----------------
     Small, dismissible "Enjoying it? Leave a review" card. Shown a few seconds after Pro is
     unlocked (code entry or ?unlock= redirect) and on later visits while Pro is active.
     The link comes from REVIEW_URL in config.js. Stores only one boolean dismiss/clicked flag. */
  var REVIEW_DONE_KEY = 'scopesign_review_prompt_done';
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
