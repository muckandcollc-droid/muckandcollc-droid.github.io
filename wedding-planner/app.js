(() => {
  'use strict';

  const CFG = window.WEDDING_PLANNER_CONFIG || {};
  const STORAGE_KEY = 'wedding_planner_studio_v1';
  const PRO_KEY = 'wedding_planner_pro';
  const WIZARD_SEEN_KEY = 'wedding_planner_wizard_seen';
  const REVIEW_DONE_KEY = 'wedding_planner_review_prompt_done';

  /* Typical starting splits from The Knot's wedding budget breakdown:
     https://www.theknot.com/content/wedding-budget-ways-to-save-money
     The Knot publishes: Venue & rentals 29%, Catering/cake/drinks 24%,
     Photo & video 10%, Floral & decor 9%, Music 6%, Attire & beauty 6%,
     Wedding rings 5%, Wedding planner 5%, Guest entertainment 3%,
     Transportation 2%, Stationery 1%, Officiant 1% (which rounds to 101%).
     To keep Venue & rentals at 29% while summing cleanly to 100%, Wedding
     planner is adjusted from 5% to 4%. On-page copy calls these "typical
     starting splits" — not "industry standard." */
  const KNOT_SPLITS = [
    { id: 'venue', name: 'Venue & rentals', pct: 29 },
    { id: 'catering', name: 'Catering, cake & drinks', pct: 24 },
    { id: 'photo', name: 'Photo & video', pct: 10 },
    { id: 'floral', name: 'Floral & decor', pct: 9 },
    { id: 'music', name: 'Music', pct: 6 },
    { id: 'attire', name: 'Attire & beauty', pct: 6 },
    { id: 'rings', name: 'Wedding rings', pct: 5 },
    { id: 'planner', name: 'Wedding planner', pct: 4 },
    { id: 'entertainment', name: 'Guest entertainment', pct: 3 },
    { id: 'transport', name: 'Transportation', pct: 2 },
    { id: 'stationery', name: 'Stationery', pct: 1 },
    { id: 'officiant', name: 'Officiant', pct: 1 }
  ];

  const CHECKLIST_OFFSETS = [
    { days: -365, what: 'Set budget & guest estimate' },
    { days: -270, what: 'Book venue & photographer' },
    { days: -180, what: 'Send save-the-dates' },
    { days: -120, what: 'Book catering & entertainment' },
    { days: -90, what: 'Order invitations' },
    { days: -60, what: 'Finalize guest list' },
    { days: -30, what: 'Confirm seating chart' },
    { days: -14, what: 'Final headcount to caterer' },
    { days: -7, what: 'Confirm timeline with vendors' },
    { days: -1, what: 'Pack day-of essentials' }
  ];

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9);
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function fmtMoney(n) {
    const v = Number(n) || 0;
    return '$' + v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  }

  function daysFrom(dateStr, offsetDays) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T12:00:00');
    if (isNaN(d)) return '';
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function fmtDate(s) {
    if (!s) return '—';
    const d = new Date(s + 'T12:00:00');
    if (isNaN(d)) return s;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function initials(name) {
    return String(name || '?').trim().split(/\s+/).map(p => p[0] || '').join('').slice(0, 2).toUpperCase() || '?';
  }

  async function sha256Hex(str) {
    const data = new TextEncoder().encode(String(str).toLowerCase());
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function defaultState() {
    return {
      isSample: false,
      eventName: '',
      eventDate: '',
      guestTarget: 0,
      budgetTotal: 0,
      currency: 'USD',
      categories: KNOT_SPLITS.map(c => ({ id: c.id, name: c.name, planned: 0, actual: 0, pct: c.pct })),
      payments: [],
      checklist: [],
      guests: [],
      rules: [],
      tables: [],
      theme: 'ivory'
    };
  }

  function buildExampleState() {
    const total = 28000;
    const weddingDate = '2027-06-12';
    const guests = [
      { id: 'ex_g1', name: 'Nora Vance', meal: 'Herb Chicken', dietary: '', locked: false },
      { id: 'ex_g2', name: 'Owen Mercer', meal: 'Vegetarian', dietary: 'Nut allergy', locked: false },
      { id: 'ex_g3', name: 'Priya Nair', meal: 'Roast Salmon', dietary: 'Gluten-free', locked: false },
      { id: 'ex_g4', name: 'Mateo Silva', meal: 'Herb Chicken', dietary: '', locked: false },
      { id: 'ex_g5', name: 'Hannah Cho', meal: 'Vegetarian', dietary: '', locked: false },
      { id: 'ex_g6', name: 'Devon Brooks', meal: 'Roast Salmon', dietary: '', locked: false },
      { id: 'ex_g7', name: 'Tessa Lind', meal: 'Herb Chicken', dietary: '', locked: false },
      { id: 'ex_g8', name: 'Eli Navarro', meal: 'Vegetarian', dietary: 'Dairy-free', locked: false },
      { id: 'ex_g9', name: 'Rory Callahan', meal: 'Roast Salmon', dietary: '', locked: false },
      { id: 'ex_g10', name: 'Sonia Alverez', meal: 'Herb Chicken', dietary: '', locked: false },
      { id: 'ex_g11', name: 'Gideon Park', meal: 'Vegetarian', dietary: '', locked: false },
      { id: 'ex_g12', name: 'Mina Takahashi', meal: 'Roast Salmon', dietary: '', locked: false }
    ];
    const tables = [
      {
        id: 'ex_t1', name: 'Head Table', kind: 'long', seatCount: 6,
        seats: ['ex_g1', 'ex_g2', 'ex_g3', 'ex_g4', null, null],
        x: 185, y: 105
      },
      {
        id: 'ex_t2', name: 'Table 1', kind: 'round', seatCount: 8,
        seats: ['ex_g5', 'ex_g6', 'ex_g7', 'ex_g8', null, null, null, null],
        x: 185, y: 345
      },
      {
        id: 'ex_t3', name: 'Table 2', kind: 'round', seatCount: 8,
        seats: [null, null, null, null, null, null, null, null],
        x: 460, y: 220
      }
    ];
    const categories = KNOT_SPLITS.map(c => ({
      id: c.id, name: c.name, pct: c.pct,
      planned: Math.round(total * c.pct / 100),
      actual: c.id === 'venue' ? 4000 : c.id === 'photo' ? 1200 : 0
    }));
    return {
      isSample: true,
      eventName: 'Clara Vance & Leo Mercer',
      eventDate: weddingDate,
      guestTarget: 90,
      budgetTotal: total,
      currency: 'USD',
      categories,
      payments: [
        { id: 'ex_p1', label: 'Venue deposit (example)', amount: 4000, due: daysFrom(weddingDate, -180), paid: true },
        { id: 'ex_p2', label: 'Catering tasting & deposit', amount: 2500, due: daysFrom(weddingDate, -90), paid: false },
        { id: 'ex_p3', label: 'Final venue balance', amount: 4120, due: daysFrom(weddingDate, -30), paid: false }
      ],
      checklist: CHECKLIST_OFFSETS.map((c, i) => ({
        id: 'ex_ck' + i, due: daysFrom(weddingDate, c.days), what: c.what, done: i < 2
      })),
      guests,
      rules: [],
      tables,
      theme: 'ivory'
    };
  }

  let state = defaultState();
  let isPro = false;
  let drag = null;
  let toastTimer = null;
  let saveIndicatorTimer = null;
  let wizardStep = 1;
  const undoStack = [];

  function pushUndo() {
    undoStack.push(clone(state));
    if (undoStack.length > 15) undoStack.shift();
  }

  function performUndo() {
    if (!undoStack.length) return;
    state = undoStack.pop();
    save();
    renderAll();
    toast('Undone');
  }

  function isEmptyPlan() {
    return !state.eventName && !state.budgetTotal && !state.guests.length && !state.tables.length;
  }

  function wizardSeen() {
    try { return localStorage.getItem(WIZARD_SEEN_KEY) === '1'; } catch (e) { return false; }
  }
  function markWizardSeen() {
    try { localStorage.setItem(WIZARD_SEEN_KEY, '1'); } catch (e) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        delete parsed.pro;
        delete parsed.isPro;
        state = Object.assign(defaultState(), parsed);
      }
    } catch (e) {}
    try { isPro = localStorage.getItem(PRO_KEY) === '1'; } catch (e) { isPro = false; }
  }

  function flashSaved() {
    const txt = document.getElementById('save-text');
    const el = document.getElementById('save-indicator');
    if (!txt || !el) return;
    txt.textContent = 'Saving…';
    clearTimeout(saveIndicatorTimer);
    saveIndicatorTimer = setTimeout(() => { txt.textContent = 'Saved'; }, 220);
  }

  function save() {
    try {
      // Never store Pro status inside wedding state
      const clean = clone(state);
      delete clean.pro;
      delete clean.isPro;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      flashSaved();
    } catch (e) {}
  }

  function setPro(on) {
    isPro = !!on;
    try { localStorage.setItem(PRO_KEY, isPro ? '1' : '0'); } catch (e) {}
    updateProUI();
    if (isPro) scheduleReviewPrompt(2500);
  }

  function freeMaxGuests() { return Number(CFG.FREE_MAX_GUESTS) || 50; }
  function freeMaxTables() { return Number(CFG.FREE_MAX_TABLES) || 6; }

  function toast(msg, opts) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);
    if (opts && opts.undo && undoStack.length) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'toast-undo';
      btn.className = 'toast-undo';
      btn.textContent = 'Undo';
      btn.addEventListener('click', () => {
        el.classList.add('hidden');
        performUndo();
      });
      el.appendChild(btn);
    }
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), opts && opts.undo ? 6000 : 3000);
  }

  function switchPanel(name) {
    document.querySelectorAll('.app-nav button').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-panel') === name);
    });
    document.querySelectorAll('.panel').forEach(p => {
      p.classList.toggle('active', p.id === 'panel-' + name);
    });
    if (name === 'seating') renderSeating();
    if (name === 'export') renderExportPreview();
  }

  function openApp(opts) {
    document.body.classList.add('app-mode');
    renderAll();
    if (!(opts && opts.skipWizard) && isEmptyPlan() && !wizardSeen()) {
      openWizard(1);
    }
  }

  /* ---------- 3-step guided first-run wizard ---------- */
  function openWizard(step) {
    wizardStep = step || 1;
    document.getElementById('wiz-name').value = state.eventName || '';
    document.getElementById('wiz-date').value = state.eventDate || '';
    document.getElementById('wiz-budget').value = state.budgetTotal || '';
    document.getElementById('wiz-guests-count').value = state.guestTarget || '';
    document.getElementById('wiz-guests').value = '';
    document.getElementById('wiz-tables').value = String(Math.min(isPro ? 12 : freeMaxTables(), 3));
    document.getElementById('wiz-seats').value = '8';
    document.getElementById('wiz-head-table').checked = true;
    renderWizardStep();
    document.getElementById('first-run-wizard').classList.remove('hidden');
  }

  function closeWizard() {
    markWizardSeen();
    document.getElementById('first-run-wizard').classList.add('hidden');
  }

  function renderWizardStep() {
    document.getElementById('wizard-step-label').textContent = 'Step ' + wizardStep + ' of 3';
    [1, 2, 3].forEach(n => {
      document.getElementById('wizard-step-' + n).classList.toggle('hidden', n !== wizardStep);
      const bar = document.getElementById('wbar-' + n);
      bar.className = 'wizard-bar' + (n < wizardStep ? ' done' : n === wizardStep ? ' active' : '');
    });
    document.getElementById('wizard-back').classList.toggle('hidden', wizardStep === 1);
    const nextBtn = document.getElementById('wizard-next');
    nextBtn.textContent = wizardStep === 1 ? 'Next: Guests' : wizardStep === 2 ? 'Next: Tables' : 'Finish setup';
  }

  function finishWizard() {
    const name = document.getElementById('wiz-name').value.trim();
    const date = document.getElementById('wiz-date').value;
    const budget = Number(document.getElementById('wiz-budget').value) || 0;
    const target = Number(document.getElementById('wiz-guests-count').value) || 0;
    if (name) state.eventName = name;
    if (date) state.eventDate = date;
    if (target) state.guestTarget = target;
    if (budget) {
      state.budgetTotal = budget;
      applyTypicalSplits();
    }
    state.isSample = false;

    const rawGuests = (document.getElementById('wiz-guests').value || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
    const maxG = isPro ? Infinity : freeMaxGuests();
    rawGuests.forEach(line => {
      if (state.guests.length >= maxG) return;
      const gName = line.split(',')[0].trim();
      if (!gName || state.guests.some(g => g.name.toLowerCase() === gName.toLowerCase())) return;
      state.guests.push({ id: uid('g'), name: gName, meal: '', dietary: '', locked: false });
    });

    const roundCount = Math.max(0, Math.min(isPro ? 20 : freeMaxTables(), Number(document.getElementById('wiz-tables').value) || 0));
    const seatsPer = Math.max(2, Math.min(16, Number(document.getElementById('wiz-seats').value) || 8));
    const addHead = document.getElementById('wiz-head-table').checked;
    const maxT = isPro ? Infinity : freeMaxTables();
    if (addHead && state.tables.length < maxT) {
      state.tables.push({
        id: uid('t'), name: 'Head Table', kind: 'long', seatCount: 6,
        seats: Array(6).fill(null), x: 200, y: 110
      });
    }
    for (let i = 0; i < roundCount && state.tables.length < maxT; i++) {
      const idx = i + 1;
      state.tables.push({
        id: uid('t'), name: 'Table ' + idx, kind: 'round', seatCount: seatsPer,
        seats: Array(seatsPer).fill(null),
        x: 150 + (i % 2) * 200,
        y: 260 + Math.floor(i / 2) * 180
      });
    }

    save();
    closeWizard();
    renderAll();
    if (state.tables.length) switchPanel('seating');
    toast('Setup complete — ready to plan');
  }

  function loadExampleWedding() {
    pushUndo();
    state = buildExampleState();
    markWizardSeen();
    document.getElementById('first-run-wizard').classList.add('hidden');
    document.body.classList.add('app-mode');
    save();
    renderAll();
    toast('Example wedding loaded', { undo: true });
  }

  function clearSampleOrAll(msg) {
    pushUndo();
    state = defaultState();
    save();
    renderAll();
    toast(msg || 'Wedding data cleared', { undo: true });
  }

  /* ---------- Pro modal & unlock ---------- */
  function showProModal(reason) {
    const modal = document.getElementById('pro-modal');
    const body = document.getElementById('pro-modal-body');
    body.textContent = reason || 'Unlimited guests and tables, 3 export themes, seating rules, clean PDFs, share images, and CSV import/export. One-time $19 — no subscription.';
    modal.classList.remove('hidden');
    document.getElementById('modal-unlock-code').value = '';
    updateBuyButtons();
  }

  function hideProModal() {
    document.getElementById('pro-modal').classList.add('hidden');
  }

  function stripeReady() {
    const link = String(CFG.STRIPE_PAYMENT_LINK || '');
    return link && !/REPLACE_WITH_LIVE_PAYMENT_LINK/i.test(link);
  }

  function updateBuyButtons() {
    const ready = stripeReady();
    ['modal-buy', 'btn-buy-pro', 'btn-buy-pro-2'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (!ready) {
        el.textContent = id === 'modal-buy' ? 'Checkout coming online' : 'Get Pro for $19';
        if (id === 'modal-buy') el.disabled = true;
      } else {
        el.disabled = false;
        if (id === 'modal-buy') el.textContent = 'Continue to checkout';
        if (id === 'btn-buy-pro' || id === 'btn-buy-pro-2') el.textContent = 'Get Pro for $19';
      }
    });
  }

  function goCheckout() {
    if (!stripeReady()) {
      toast('Checkout is not live yet — enter an unlock code below.');
      return;
    }
    window.location.href = CFG.STRIPE_PAYMENT_LINK;
  }

  function showUnlockedCodeBanner(plainCode) {
    const banner = document.getElementById('unlock-code-banner');
    const display = document.getElementById('unlocked-code-display');
    if (!banner || !display || !plainCode) return;
    display.textContent = plainCode;
    banner.classList.remove('hidden');
  }

  async function tryUnlock(code, opts) {
    const c = String(code || '').trim();
    if (!c) { toast('Enter an unlock code'); return false; }
    const hash = await sha256Hex(c);
    const hashes = (CFG.PRO_UNLOCK_CODE_HASHES || []).map(h => String(h).toLowerCase());
    if (hashes.includes(hash)) {
      setPro(true);
      hideProModal();
      showUnlockedCodeBanner(c);
      const appShell = document.getElementById('app-shell');
      if (appShell && appShell.classList.contains('hidden')) openApp({ skipWizard: true });
      toast('Pro unlocked on this browser');
      renderAll();
      return true;
    }
    toast('That code did not match');
    return false;
  }

  /* ---------- Review prompt ---------- */
  let reviewTimer = null;
  function reviewDone() { try { return localStorage.getItem(REVIEW_DONE_KEY) === '1'; } catch (e) { return false; } }
  function markReviewDone() { try { localStorage.setItem(REVIEW_DONE_KEY, '1'); } catch (e) {} }
  function hideReviewPrompt() {
    const el = document.getElementById('review-prompt');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function showReviewPrompt() {
    const url = String(CFG.REVIEW_URL || '').trim();
    if (!url || !isPro || reviewDone() || document.getElementById('review-prompt')) return;
    if (!document.getElementById('review-prompt-style')) {
      const st = document.createElement('style');
      st.id = 'review-prompt-style';
      st.textContent = '#review-prompt{position:fixed;right:14px;bottom:18px;z-index:35;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 28px);padding:10px 10px 10px 14px;background:#fff;color:var(--ink);border:1px solid var(--line);border-left:4px solid var(--champagne);border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.16);font:inherit;font-size:.92rem}' +
        '#review-prompt span{font-weight:600}' +
        '#review-prompt .rp-link{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;background:var(--champagne);color:var(--ink);font-weight:700;text-decoration:none;white-space:nowrap}' +
        '#review-prompt .rp-close{background:none;border:0;color:inherit;font-size:1.35rem;line-height:1;min-width:44px;min-height:44px;cursor:pointer;opacity:.75}' +
        '@media print{#review-prompt{display:none!important}}';
      document.head.appendChild(st);
    }
    const box = document.createElement('div');
    box.id = 'review-prompt';
    box.setAttribute('role', 'status');
    const txt = document.createElement('span');
    txt.textContent = 'Enjoying it? Leave a review';
    const link = document.createElement('a');
    link.className = 'rp-link';
    link.href = url;
    link.textContent = 'Leave a review';
    if (/^https?:/i.test(url)) { link.target = '_blank'; link.rel = 'noopener'; }
    link.addEventListener('click', () => { markReviewDone(); setTimeout(hideReviewPrompt, 300); });
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'rp-close';
    close.setAttribute('aria-label', 'Dismiss review prompt');
    close.innerHTML = '&times;';
    close.addEventListener('click', () => { markReviewDone(); hideReviewPrompt(); });
    box.appendChild(txt); box.appendChild(link); box.appendChild(close);
    document.body.appendChild(box);
  }
  function scheduleReviewPrompt(delay) {
    if (!String(CFG.REVIEW_URL || '').trim() || !isPro || reviewDone()) return;
    clearTimeout(reviewTimer);
    reviewTimer = setTimeout(showReviewPrompt, delay || 3500);
  }

  /* ---------- Budget ---------- */
  function applyTypicalSplits() {
    const total = Number(state.budgetTotal) || 0;
    state.categories = KNOT_SPLITS.map(c => {
      const existing = state.categories.find(x => x.id === c.id);
      return {
        id: c.id,
        name: c.name,
        pct: c.pct,
        planned: Math.round(total * c.pct / 100),
        actual: existing ? Number(existing.actual) || 0 : 0
      };
    });
    save();
  }

  function plannedSum() {
    return state.categories.reduce((s, c) => s + (Number(c.planned) || 0), 0);
  }
  function actualSum() {
    return state.categories.reduce((s, c) => s + (Number(c.actual) || 0), 0);
  }
  function remaining() {
    const base = Number(state.budgetTotal) || 0;
    return base - (isPro ? actualSum() : plannedSum());
  }

  function ringSVG(pct, color) {
    const r = 28, c = 2 * Math.PI * r;
    const p = Math.max(0, Math.min(100, pct));
    const dash = (p / 100) * c;
    return '<svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">' +
      '<circle cx="36" cy="36" r="' + r + '" fill="none" stroke="#E4DDD2" stroke-width="7"/>' +
      '<circle cx="36" cy="36" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="7" stroke-linecap="round" ' +
      'stroke-dasharray="' + dash + ' ' + c + '" transform="rotate(-90 36 36)"/>' +
      '<text x="36" y="40" text-anchor="middle" font-size="11" font-family="Inter,system-ui,sans-serif" fill="#1F1D1B" font-weight="600">' + Math.round(p) + '%</text></svg>';
  }

  function renderBudget() {
    document.getElementById('event-name').value = state.eventName || '';
    document.getElementById('event-date').value = state.eventDate || '';
    document.getElementById('guest-target').value = state.guestTarget || '';
    document.getElementById('budget-total').value = state.budgetTotal || '';
    document.getElementById('budget-currency').value = state.currency || 'USD';

    const rem = remaining();
    const remEl = document.getElementById('budget-remaining');
    remEl.textContent = fmtMoney(rem);
    remEl.className = 'stat-big ' + (rem >= 0 ? 'positive' : 'negative');
    document.getElementById('budget-summary').textContent =
      'Planned ' + fmtMoney(plannedSum()) + ' · Spent ' + fmtMoney(actualSum()) +
      (isPro ? '' : ' (spent tracking in Pro)');

    const total = Number(state.budgetTotal) || 0;
    const rings = document.getElementById('budget-rings');
    rings.innerHTML = state.categories.slice(0, 6).map((c, i) => {
      const colors = ['#C6A664', '#8A9A7B', '#E8CFC8', '#1F1D1B', '#7A5C1D', '#47583B'];
      const pct = total ? (Number(c.planned) / total) * 100 : (c.pct || 0);
      return '<div class="ring-card">' + ringSVG(pct, colors[i % colors.length]) +
        '<div class="name">' + escapeHtml(c.name) + '</div>' +
        '<div class="amt">' + fmtMoney(c.planned) + '</div></div>';
    }).join('');

    const catBox = document.getElementById('budget-categories');
    catBox.innerHTML = state.categories.map(c => {
      return '<div class="form-row cols-3" style="margin-bottom:.6rem;align-items:end" data-cat="' + c.id + '">' +
        '<label class="field">Category<input type="text" data-field="name" value="' + escapeAttr(c.name) + '"></label>' +
        '<label class="field">Planned ($)<input type="number" data-field="planned" min="0" step="50" value="' + (Number(c.planned) || 0) + '"></label>' +
        '<label class="field">Spent ($)' + (isPro ? '' : ' · Pro') +
        '<input type="number" data-field="actual" min="0" step="50" value="' + (Number(c.actual) || 0) + '"' + (isPro ? '' : ' disabled') + '></label></div>';
    }).join('');

    catBox.querySelectorAll('[data-cat]').forEach(row => {
      row.querySelectorAll('input').forEach(inp => {
        inp.addEventListener('change', () => {
          const cat = state.categories.find(x => x.id === row.getAttribute('data-cat'));
          if (!cat) return;
          const field = inp.getAttribute('data-field');
          if (field === 'name') cat.name = inp.value;
          else if (field === 'planned') cat.planned = Number(inp.value) || 0;
          else if (field === 'actual') {
            if (!isPro) { showProModal('Budget vs. actual tracking is a Pro feature.'); return; }
            cat.actual = Number(inp.value) || 0;
          }
          save(); renderBudget();
        });
      });
    });

    renderPayments();
    renderChecklist();
  }

  function renderPayments() {
    const ul = document.getElementById('payment-timeline');
    const hint = document.getElementById('payments-pro-hint');
    hint.classList.toggle('hidden', isPro);
    if (!state.payments.length) {
      ul.innerHTML = '<li><div class="when">—</div><div class="what">No upcoming payments yet' + (isPro ? '. Add a deposit or vendor due date.' : '.') + '</div></li>';
      return;
    }
    const sorted = state.payments.slice().sort((a, b) => String(a.due).localeCompare(String(b.due)));
    ul.innerHTML = sorted.map(p =>
      '<li><div class="when">' + escapeHtml(fmtDate(p.due)) + '</div><div class="what">' +
      escapeHtml(p.label || 'Payment') + ' · ' + fmtMoney(p.amount) +
      (p.paid ? ' <small>Paid</small>' : ' <small>Due</small>') +
      (isPro ? ' <button type="button" class="btn btn-ghost btn-sm" data-del-pay="' + p.id + '" style="margin-top:.35rem">Remove</button>' : '') +
      '</div></li>'
    ).join('');
    ul.querySelectorAll('[data-del-pay]').forEach(btn => {
      btn.addEventListener('click', () => {
        pushUndo();
        state.payments = state.payments.filter(p => p.id !== btn.getAttribute('data-del-pay'));
        save(); renderPayments();
        toast('Payment removed', { undo: true });
      });
    });
  }

  function renderChecklist() {
    const ul = document.getElementById('checklist-timeline');
    if (!state.checklist.length) {
      ul.innerHTML = '<li><div class="when">—</div><div class="what">Add a wedding date above, then tap Build from date' + (isPro ? '.' : ' (checklist tracking in Pro).') + '</div></li>';
      return;
    }
    const sorted = state.checklist.slice().sort((a, b) => String(a.due).localeCompare(String(b.due)));
    ul.innerHTML = sorted.map(item =>
      '<li><div class="when">' + escapeHtml(fmtDate(item.due)) + '</div><div class="what">' +
      '<label style="display:flex;gap:.55rem;align-items:center;min-height:44px;cursor:pointer">' +
      '<input type="checkbox" style="width:20px;height:20px" data-check="' + item.id + '"' + (item.done ? ' checked' : '') + (isPro ? '' : ' disabled') + '>' +
      '<span>' + escapeHtml(item.what) + (item.done ? ' <small>Done</small>' : '') + '</span></label></div></li>'
    ).join('');
    ul.querySelectorAll('[data-check]').forEach(cb => {
      cb.addEventListener('change', () => {
        if (!isPro) { showProModal('Checklist tracking is a Pro feature.'); cb.checked = !cb.checked; return; }
        const item = state.checklist.find(x => x.id === cb.getAttribute('data-check'));
        if (item) { item.done = cb.checked; save(); renderChecklist(); }
      });
    });
  }

  /* ---------- Guests ---------- */
  function renderGuests() {
    const max = isPro ? '∞' : String(freeMaxGuests());
    document.getElementById('guest-count-label').textContent = state.guests.length + ' / ' + max;

    const list = document.getElementById('guest-list');
    if (!state.guests.length) {
      list.innerHTML = '<div class="empty-state"><h4>No guests yet</h4>' +
        '<p>Paste a few names above, or load our fictional example wedding to try the guest list and seating chart.</p>' +
        '<div class="empty-state-actions"><button type="button" class="btn btn-ghost btn-sm" id="btn-example-guests">Try with example wedding</button></div></div>';
      const exBtn = document.getElementById('btn-example-guests');
      if (exBtn) exBtn.addEventListener('click', loadExampleWedding);
    } else {
      list.innerHTML = state.guests.map(g => {
        const tags = [];
        if (g.meal) tags.push('<span class="tag-chip">' + escapeHtml(g.meal) + '</span>');
        if (g.dietary) tags.push('<span class="tag-chip ok">' + escapeHtml(g.dietary) + '</span>');
        if (g.locked) tags.push('<span class="tag-chip">Locked</span>');
        const table = findSeat(g.id);
        return '<div class="guest-row" data-gid="' + g.id + '"><div><strong>' + escapeHtml(g.name) + '</strong>' +
          '<div class="meta">' + (table ? escapeHtml(table.tableName) + ' · seat ' + (table.seatIndex + 1) : 'Unseated') + '</div>' +
          (tags.length ? '<div class="tags">' + tags.join('') + '</div>' : '') +
          '</div><div style="display:flex;gap:.35rem;flex-wrap:wrap">' +
          (isPro ? '<button type="button" class="btn btn-ghost btn-sm" data-edit-guest="' + g.id + '">Edit</button>' : '') +
          '<button type="button" class="btn btn-ghost btn-sm" data-del-guest="' + g.id + '">Remove</button></div></div>';
      }).join('');
    }

    list.querySelectorAll('[data-del-guest]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-guest');
        const g = state.guests.find(x => x.id === id);
        pushUndo();
        unseatGuest(id);
        state.guests = state.guests.filter(x => x.id !== id);
        state.rules = state.rules.filter(r => r.a !== id && r.b !== id);
        save(); renderGuests(); renderSeating();
        toast('Removed ' + (g ? g.name : 'guest'), { undo: true });
      });
    });
    list.querySelectorAll('[data-edit-guest]').forEach(btn => {
      btn.addEventListener('click', () => editGuest(btn.getAttribute('data-edit-guest')));
    });

    const opts = state.guests.map(g => '<option value="' + g.id + '">' + escapeHtml(g.name) + '</option>').join('');
    document.getElementById('rule-a').innerHTML = opts;
    document.getElementById('rule-b').innerHTML = opts;
    document.getElementById('rules-pro-pill').textContent = isPro ? 'Pro ✓' : 'Pro';

    const rl = document.getElementById('rules-list');
    if (!state.rules.length) {
      rl.innerHTML = '<li><div class="when">—</div><div class="what">No seating rules yet.</div></li>';
    } else {
      rl.innerHTML = state.rules.map(r => {
        const a = state.guests.find(g => g.id === r.a);
        const b = state.guests.find(g => g.id === r.b);
        return '<li><div class="when">' + (r.type === 'together' ? 'Together' : 'Apart') + '</div><div class="what">' +
          escapeHtml((a && a.name) || '?') + ' · ' + escapeHtml((b && b.name) || '?') +
          (isPro ? ' <button type="button" class="btn btn-ghost btn-sm" data-del-rule="' + r.id + '">Remove</button>' : '') +
          '</div></li>';
      }).join('');
      rl.querySelectorAll('[data-del-rule]').forEach(btn => {
        btn.addEventListener('click', () => {
          pushUndo();
          state.rules = state.rules.filter(r => r.id !== btn.getAttribute('data-del-rule'));
          save(); renderGuests(); renderSeating();
          toast('Rule removed', { undo: true });
        });
      });
    }
  }

  function editGuest(id) {
    if (!isPro) { showProModal('Meal and dietary tags are a Pro feature.'); return; }
    const g = state.guests.find(x => x.id === id);
    if (!g) return;
    const meal = prompt('Meal choice', g.meal || '');
    if (meal === null) return;
    const dietary = prompt('Dietary notes', g.dietary || '');
    if (dietary === null) return;
    const lock = confirm('Lock this guest\'s seat? (OK = lock, Cancel = unlock)');
    g.meal = meal.trim();
    g.dietary = dietary.trim();
    g.locked = !!lock;
    save(); renderGuests(); renderSeating();
  }

  function addGuestsFromPaste() {
    const raw = document.getElementById('guest-paste').value || '';
    const lines = raw.split(/\n+/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) { toast('Paste at least one name'); return; }
    const room = isPro ? Infinity : (freeMaxGuests() - state.guests.length);
    if (room <= 0) {
      showProModal('Free plan allows up to ' + freeMaxGuests() + ' guests. Unlock Pro for unlimited guests.');
      return;
    }
    let added = 0;
    for (const line of lines) {
      if (added >= room) {
        showProModal('Free plan allows up to ' + freeMaxGuests() + ' guests. Unlock Pro for unlimited guests.');
        break;
      }
      const parts = line.split(',').map(p => p.trim());
      const name = parts[0];
      if (!name) continue;
      if (state.guests.some(g => g.name.toLowerCase() === name.toLowerCase())) continue;
      const guest = { id: uid('g'), name, meal: '', dietary: '', locked: false };
      if (isPro) {
        if (parts[1]) guest.meal = parts[1];
        if (parts[2]) guest.dietary = parts[2];
      }
      state.guests.push(guest);
      added++;
    }
    document.getElementById('guest-paste').value = '';
    save(); renderGuests(); renderSeating();
    toast('Added ' + added + ' guest' + (added === 1 ? '' : 's'));
  }

  /* ---------- Seating ---------- */
  function findSeat(guestId) {
    for (const t of state.tables) {
      const idx = (t.seats || []).findIndex(s => s === guestId);
      if (idx >= 0) return { tableId: t.id, tableName: t.name, seatIndex: idx };
    }
    return null;
  }

  function unseatGuest(guestId) {
    state.tables.forEach(t => {
      t.seats = (t.seats || []).map(s => s === guestId ? null : s);
    });
  }

  function seatGuest(guestId, tableId, seatIndex) {
    const g = state.guests.find(x => x.id === guestId);
    if (!g) return false;
    if (g.locked && findSeat(guestId) && isPro) {
      toast('That guest\'s seat is locked');
      return false;
    }
    const table = state.tables.find(t => t.id === tableId);
    if (!table) return false;
    if (seatIndex < 0 || seatIndex >= table.seatCount) return false;
    const occ = table.seats[seatIndex];
    if (occ && occ !== guestId) {
      const og = state.guests.find(x => x.id === occ);
      if (og && og.locked && isPro) { toast('That seat is locked'); return false; }
    }
    unseatGuest(guestId);
    table.seats[seatIndex] = guestId;
    return true;
  }

  function conflictFlags() {
    const flags = new Set();
    if (!isPro) return flags;
    state.rules.forEach(r => {
      const sa = findSeat(r.a);
      const sb = findSeat(r.b);
      if (!sa || !sb) return;
      if (r.type === 'apart' && sa.tableId === sb.tableId) {
        flags.add(r.a); flags.add(r.b);
      }
      if (r.type === 'together' && sa.tableId !== sb.tableId) {
        flags.add(r.a); flags.add(r.b);
      }
    });
    return flags;
  }

  function addTable(kind) {
    const max = freeMaxTables();
    if (!isPro && state.tables.length >= max) {
      showProModal('Free plan allows up to ' + max + ' tables. Unlock Pro for unlimited tables.');
      return;
    }
    const seats = Math.max(2, Math.min(16, Number(document.getElementById('new-table-seats').value) || 8));
    const n = state.tables.length + 1;
    const floor = document.getElementById('floor');
    const w = floor.clientWidth || 340;
    const h = floor.clientHeight || 460;
    const padX = Math.min(115, Math.max(90, w * 0.35));
    const usableW = Math.max(20, w - padX * 2);
    state.tables.push({
      id: uid('t'),
      name: kind === 'long' ? 'Head Table' : ('Table ' + n),
      kind: kind === 'long' ? 'long' : 'round',
      seatCount: seats,
      seats: Array(seats).fill(null),
      x: Math.round(padX + ((n * 67) % usableW)),
      y: Math.round(130 + ((n * 83) % Math.max(60, h - 220)))
    });
    save(); renderSeating();
  }

  function seatPositions(table) {
    const n = table.seatCount;
    const positions = [];
    if (table.kind === 'long') {
      const w = Math.max(150, Math.min(240, n * 30));
      const h = 88;
      const top = Math.ceil(n / 2);
      const bottom = n - top;
      for (let i = 0; i < top; i++) {
        const x = ((i + 0.5) / top) * w - w / 2;
        positions.push({ x, y: -h / 2 - 26 });
      }
      for (let i = 0; i < bottom; i++) {
        const x = ((i + 0.5) / bottom) * w - w / 2;
        positions.push({ x, y: h / 2 + 26 });
      }
      return { positions, w, h };
    }
    const radius = 56 + Math.max(0, n - 6) * 4;
    const seatR = radius + 30;
    for (let i = 0; i < n; i++) {
      const a = (-Math.PI / 2) + (i / n) * Math.PI * 2;
      positions.push({ x: Math.cos(a) * seatR, y: Math.sin(a) * seatR });
    }
    return { positions, w: radius * 2, h: radius * 2 };
  }

  function renderSeating() {
    const max = isPro ? '∞' : String(freeMaxTables());
    document.getElementById('table-count-label').textContent = state.tables.length + ' / ' + max + ' tables';

    const conflicts = conflictFlags();
    const seated = new Set();
    state.tables.forEach(t => (t.seats || []).forEach(s => { if (s) seated.add(s); }));

    const tray = document.getElementById('unseated-chips');
    const unseated = state.guests.filter(g => !seated.has(g.id));
    if (!state.guests.length) {
      tray.innerHTML = '<p class="hint">Add guests on the Guests tab, or try an example wedding.</p>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="btn-example-tray">Try with example wedding</button>';
      const ex = document.getElementById('btn-example-tray');
      if (ex) ex.addEventListener('click', loadExampleWedding);
    } else if (!unseated.length) {
      tray.innerHTML = '<p class="hint">Everyone is seated.</p>';
    } else {
      tray.innerHTML = unseated.map(g => '<span class="guest-chip' + (conflicts.has(g.id) ? ' conflict' : '') + (g.locked ? ' locked' : '') +
        '" data-guest="' + g.id + '" tabindex="0">' + escapeHtml(g.name) + '</span>').join('');
    }

    const floor = document.getElementById('floor');
    floor.innerHTML = '';
    if (!state.tables.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.style.margin = '2rem 1rem';
      empty.innerHTML = '<h4>Your room is empty</h4><p>Add a round or long table above, or load our example wedding to see how dragging works.</p>' +
        '<div class="empty-state-actions"><button type="button" class="btn btn-champagne btn-sm" id="btn-empty-round">Add Table 1</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="btn-empty-example">Try with example wedding</button></div>';
      floor.appendChild(empty);
      const rBtn = document.getElementById('btn-empty-round');
      const eBtn = document.getElementById('btn-empty-example');
      if (rBtn) rBtn.addEventListener('click', () => addTable('round'));
      if (eBtn) eBtn.addEventListener('click', loadExampleWedding);
      return;
    }

    const fw = floor.clientWidth || 340;
    const isNarrow = fw < 440;
    const neededH = isNarrow ? Math.max(520, state.tables.length * 240 + 60) : Math.max(520, floor.clientHeight || 520);
    floor.style.minHeight = neededH + 'px';
    const fh = neededH;
    state.tables.forEach((table, idx) => {
      const geo = seatPositions(table);
      const marginX = Math.min(fw / 2, geo.w / 2 + 34);
      const clampedX = isNarrow ? Math.round(fw / 2) : Math.max(marginX, Math.min(fw - marginX, table.x));
      const clampedY = isNarrow
        ? (115 + idx * 240)
        : Math.max(geo.h / 2 + 44, Math.min(fh - geo.h / 2 - 44, table.y));

      const node = document.createElement('div');
      node.className = 'table-node ' + table.kind;
      node.dataset.table = table.id;
      node.style.left = clampedX + 'px';
      node.style.top = clampedY + 'px';

      const body = document.createElement('div');
      body.className = 'table-body';
      body.style.width = geo.w + 'px';
      body.style.height = geo.h + 'px';
      body.dataset.dragTable = table.id;

      const label = document.createElement('div');
      label.className = 'table-label';
      label.innerHTML = escapeHtml(table.name) + '<small>' + table.seatCount + ' seats</small>';
      body.appendChild(label);
      node.appendChild(body);

      geo.positions.forEach((pos, i) => {
        const seat = document.createElement('div');
        seat.className = 'seat';
        seat.style.left = (geo.w / 2 + pos.x) + 'px';
        seat.style.top = (geo.h / 2 + pos.y) + 'px';
        seat.dataset.table = table.id;
        seat.dataset.seat = String(i);
        const gid = table.seats[i];
        if (gid) {
          const g = state.guests.find(x => x.id === gid);
          seat.classList.add('filled');
          if (conflicts.has(gid)) seat.classList.add('conflict');
          seat.textContent = g ? initials(g.name) : '?';
          seat.title = g ? g.name : '';
          seat.dataset.guest = gid;
        } else {
          seat.textContent = String(i + 1);
        }
        node.appendChild(seat);
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'table-handle';
      del.textContent = 'Remove';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        pushUndo();
        state.tables = state.tables.filter(t => t.id !== table.id);
        save(); renderSeating(); renderGuests();
        toast('Removed ' + table.name, { undo: true });
      });
      body.appendChild(del);
      floor.appendChild(node);
    });

    bindPointerDnD();
  }

  function clearDropTargets() {
    document.querySelectorAll('.seat.drop-target').forEach(el => el.classList.remove('drop-target'));
  }

  function bindPointerDnD() {
    document.querySelectorAll('#unseated-chips .guest-chip').forEach(chip => {
      chip.addEventListener('pointerdown', onGuestPointerDown);
    });
    document.querySelectorAll('.seat.filled').forEach(seat => {
      seat.addEventListener('pointerdown', onGuestPointerDown);
    });
    document.querySelectorAll('[data-drag-table]').forEach(el => {
      el.addEventListener('pointerdown', onTablePointerDown);
    });
  }

  function onGuestPointerDown(e) {
    if (e.button != null && e.button !== 0) return;
    const guestId = e.currentTarget.getAttribute('data-guest');
    if (!guestId) return;
    const g = state.guests.find(x => x.id === guestId);
    if (g && g.locked && isPro) { toast('Seat locked — unlock in Guests'); return; }
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    const ghost = document.createElement('div');
    ghost.className = 'ghost-chip';
    ghost.textContent = g ? g.name : 'Guest';
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
    document.body.appendChild(ghost);
    drag = { type: 'guest', id: guestId, pointerId: e.pointerId, ghost, startEl: e.currentTarget, snapshot: clone(state) };
    e.currentTarget.classList.add('dragging');
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  function onTablePointerDown(e) {
    if (e.button != null && e.button !== 0) return;
    if (e.target.classList && e.target.classList.contains('seat')) return;
    const tableId = e.currentTarget.getAttribute('data-drag-table');
    if (!tableId) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    drag = { type: 'table', id: tableId, pointerId: e.pointerId, moved: false, snapshot: clone(state) };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  function onPointerMove(e) {
    if (!drag) return;
    if (drag.type === 'guest' && drag.ghost) {
      drag.ghost.style.left = (e.clientX + 8) + 'px';
      drag.ghost.style.top = (e.clientY + 8) + 'px';
      clearDropTargets();
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const seat = el && el.closest ? el.closest('.seat') : null;
      if (seat) seat.classList.add('drop-target');
    } else if (drag.type === 'table') {
      const table = state.tables.find(t => t.id === drag.id);
      const floor = document.getElementById('floor');
      if (!table || !floor) return;
      const rect = floor.getBoundingClientRect();
      table.x = Math.max(60, Math.min(rect.width - 60, e.clientX - rect.left));
      table.y = Math.max(60, Math.min(rect.height - 60, e.clientY - rect.top));
      drag.moved = true;
      const node = floor.querySelector('[data-table="' + table.id + '"]');
      if (node) { node.style.left = table.x + 'px'; node.style.top = table.y + 'px'; }
    }
  }

  function onPointerUp(e) {
    if (!drag) return;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    if (drag.type === 'guest') {
      if (drag.startEl) drag.startEl.classList.remove('dragging');
      if (drag.ghost && drag.ghost.parentNode) drag.ghost.parentNode.removeChild(drag.ghost);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const seat = el && el.closest ? el.closest('.seat') : null;
      const tray = el && el.closest ? el.closest('#unseated-tray') : null;
      if (seat) {
        undoStack.push(drag.snapshot);
        if (undoStack.length > 15) undoStack.shift();
        const ok = seatGuest(drag.id, seat.getAttribute('data-table'), Number(seat.getAttribute('data-seat')));
        if (ok) {
          save(); renderGuests(); renderSeating();
          toast('Guest seated', { undo: true });
        } else {
          undoStack.pop();
        }
      } else if (tray) {
        undoStack.push(drag.snapshot);
        if (undoStack.length > 15) undoStack.shift();
        unseatGuest(drag.id);
        save(); renderGuests(); renderSeating();
        toast('Moved to unseated', { undo: true });
      }
      clearDropTargets();
    } else if (drag.type === 'table' && drag.moved) {
      undoStack.push(drag.snapshot);
      if (undoStack.length > 15) undoStack.shift();
      save();
      toast('Table moved', { undo: true });
    }
    drag = null;
  }

  /* ---------- Export (Pro-only themes) ---------- */
  function syncThemeSelect() {
    const sel = document.getElementById('export-theme');
    if (!sel) return;
    const opts = sel.options;
    opts[0].textContent = 'Ivory Classic';
    opts[1].textContent = isPro ? 'Sage Garden' : 'Sage Garden (Pro)';
    opts[2].textContent = isPro ? 'Champagne Evening' : 'Champagne Evening (Pro)';
    if (!isPro && sel.value !== 'ivory') {
      sel.value = 'ivory';
      state.theme = 'ivory';
    }
  }

  function renderExportPreview() {
    syncThemeSelect();
    const sel = document.getElementById('export-theme');
    const theme = isPro ? (sel.value || 'ivory') : 'ivory';
    const doc = document.getElementById('export-doc').value || 'find';
    state.theme = theme;
    const frame = document.getElementById('export-preview');
    frame.className = 'preview-frame theme-' + theme;
    const title = state.eventName || 'Our Wedding';
    const date = fmtDate(state.eventDate);

    if (doc === 'budget') {
      frame.innerHTML = '<div class="preview-title">' + escapeHtml(title) + '</div>' +
        '<div class="preview-sub">Budget summary · ' + escapeHtml(date) + '</div>' +
        '<table class="preview-table"><thead><tr><th>Category</th><th>Planned</th><th>Spent</th></tr></thead><tbody>' +
        state.categories.map(c => '<tr><td>' + escapeHtml(c.name) + '</td><td>' + fmtMoney(c.planned) + '</td><td>' +
          (isPro ? fmtMoney(c.actual) : '—') + '</td></tr>').join('') +
        '<tr><td><strong>Total</strong></td><td><strong>' + fmtMoney(plannedSum()) + '</strong></td><td><strong>' +
        (isPro ? fmtMoney(actualSum()) : '—') + '</strong></td></tr></tbody></table>' +
        '<p style="margin-top:1rem;text-align:center">Remaining budget: <strong>' + fmtMoney(remaining()) + '</strong></p>';
    } else if (doc === 'cards') {
      frame.innerHTML = '<div class="preview-title">Table cards</div><div class="preview-sub">' + escapeHtml(title) + '</div>' +
        (state.tables.map(t => {
          const names = (t.seats || []).map(id => {
            const g = state.guests.find(x => x.id === id);
            return g ? g.name + (g.meal && isPro ? ' (' + g.meal + ')' : '') : null;
          }).filter(Boolean);
          const meals = {};
          if (isPro) {
            (t.seats || []).forEach(id => {
              const g = state.guests.find(x => x.id === id);
              if (g && g.meal) meals[g.meal] = (meals[g.meal] || 0) + 1;
            });
          }
          return '<div style="margin:1rem 0;padding:.75rem;border:1px solid #E4DDD2;border-radius:10px">' +
            '<strong>' + escapeHtml(t.name) + '</strong>' +
            '<div style="font-size:.88rem;margin-top:.35rem">' + (names.map(escapeHtml).join(', ') || 'Empty') + '</div>' +
            (Object.keys(meals).length ? '<div style="font-size:.8rem;margin-top:.35rem;opacity:.8">Meals: ' +
              Object.entries(meals).map(([k, v]) => escapeHtml(k) + ' ×' + v).join(', ') + '</div>' : '') +
            '</div>';
        }).join('') || '<p class="hint">Add tables and seat guests first.</p>');
    } else {
      const rows = state.guests.slice().sort((a, b) => a.name.localeCompare(b.name)).map(g => {
        const s = findSeat(g.id);
        return '<tr><td>' + escapeHtml(g.name) + '</td><td>' + (s ? escapeHtml(s.tableName) : '—') + '</td></tr>';
      }).join('');
      frame.innerHTML = '<div class="preview-title">Find your seat</div>' +
        '<div class="preview-sub">' + escapeHtml(title) + ' · ' + escapeHtml(date) + '</div>' +
        '<table class="preview-table"><thead><tr><th>Guest</th><th>Table</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="2">No guests yet</td></tr>') + '</tbody></table>';
    }

    if (!isPro) {
      const wm = document.createElement('div');
      wm.className = 'watermark-banner';
      wm.textContent = 'Free preview';
      frame.style.position = 'relative';
      frame.appendChild(wm);
    }
    document.getElementById('export-hint').textContent = isPro
      ? 'Pro unlocked: 3 themes, clean PDFs, share images, and CSV with no watermark.'
      : 'Free prints the “Find your seat” list in Ivory Classic with a small watermark. Pro unlocks all 3 themes and clean PDFs.';
  }

  function downloadExport() {
    const doc = document.getElementById('export-doc').value;
    if (doc !== 'find' && !isPro) {
      showProModal('Clean PDFs, 3 themes, and share images are Pro features. Free includes a watermarked “Find your seat” PDF in Ivory Classic.');
      return;
    }
    if (doc.startsWith('share')) {
      makeShareImage(doc === 'share-story' ? [1080, 1920] : [1080, 1080]);
      return;
    }
    makePdf(doc);
  }

  function makePdf(kind) {
    if (!window.jspdf || !window.jspdf.jsPDF) { toast('PDF library still loading — try again'); return; }
    const { jsPDF } = window.jspdf;
    const title = state.eventName || 'Our Wedding';
    const date = fmtDate(state.eventDate);
    const watermark = !isPro;

    if (kind === 'poster') {
      if (!isPro) { showProModal('The 18×24 seating poster is a Pro feature.'); return; }
      const pdf = new jsPDF({ unit: 'in', format: [18, 24], orientation: 'portrait' });
      pdf.setFont('times', 'normal');
      pdf.setFontSize(28);
      pdf.text('Find your seat', 9, 1.2, { align: 'center' });
      pdf.setFontSize(14);
      pdf.text(title + '  ·  ' + date, 9, 1.7, { align: 'center' });
      state.tables.forEach((t, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const cx = 3.5 + col * 5.5;
        const cy = 3.5 + row * 5.2;
        pdf.setDrawColor(198, 166, 100);
        if (t.kind === 'long') pdf.roundedRect(cx - 2, cy - 0.9, 4, 1.8, 0.3, 0.3);
        else pdf.circle(cx, cy, 1.4);
        pdf.setFontSize(12);
        pdf.text(t.name, cx, cy - 0.15, { align: 'center' });
        const names = (t.seats || []).map(id => {
          const g = state.guests.find(x => x.id === id);
          return g ? g.name : null;
        }).filter(Boolean);
        pdf.setFontSize(8);
        let y = cy + 0.2;
        names.forEach(n => { pdf.text(n, cx, y, { align: 'center' }); y += 0.18; });
      });
      pdf.save('wedding-seating-poster-18x24.pdf');
      toast('18×24 poster PDF downloaded');
      return;
    }

    const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
    let y = 54;
    pdf.setFont('times', 'bold');
    pdf.setFontSize(22);
    pdf.text(kind === 'budget' ? 'Budget summary' : kind === 'cards' ? 'Table cards' : 'Find your seat', 306, y, { align: 'center' });
    y += 22;
    pdf.setFont('times', 'normal');
    pdf.setFontSize(11);
    pdf.text(title + '  ·  ' + date, 306, y, { align: 'center' });
    y += 28;

    if (kind === 'budget') {
      if (!isPro) { showProModal('Budget summary PDF is a Pro feature.'); return; }
      pdf.setFont('helvetica', 'bold');
      pdf.text('Category', 48, y); pdf.text('Planned', 320, y); pdf.text('Spent', 420, y);
      y += 14; pdf.setFont('helvetica', 'normal');
      state.categories.forEach(c => {
        if (y > 720) { pdf.addPage(); y = 54; }
        pdf.text(c.name, 48, y);
        pdf.text(fmtMoney(c.planned), 320, y);
        pdf.text(fmtMoney(c.actual), 420, y);
        y += 14;
      });
      y += 8;
      pdf.setFont('helvetica', 'bold');
      pdf.text('Remaining: ' + fmtMoney(remaining()), 48, y);
    } else if (kind === 'cards') {
      if (!isPro) { showProModal('Per-table cards PDF is a Pro feature.'); return; }
      state.tables.forEach(t => {
        if (y > 680) { pdf.addPage(); y = 54; }
        pdf.setFont('times', 'bold'); pdf.setFontSize(14); pdf.text(t.name, 48, y); y += 16;
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10);
        (t.seats || []).forEach(id => {
          const g = state.guests.find(x => x.id === id);
          if (!g) return;
          pdf.text('• ' + g.name + (g.meal ? ' — ' + g.meal : '') + (g.dietary ? ' (' + g.dietary + ')' : ''), 56, y);
          y += 13;
        });
        y += 12;
      });
    } else {
      const sorted = state.guests.slice().sort((a, b) => a.name.localeCompare(b.name));
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10);
      pdf.text('Guest', 48, y); pdf.text('Table', 360, y); y += 12;
      pdf.setFont('helvetica', 'normal');
      sorted.forEach(g => {
        if (y > 740) { pdf.addPage(); y = 54; }
        const s = findSeat(g.id);
        pdf.text(g.name, 48, y);
        pdf.text(s ? s.tableName : '—', 360, y);
        y += 13;
      });
      if (watermark) {
        pdf.setTextColor(180);
        pdf.setFontSize(10);
        pdf.text(CFG.WATERMARK_TEXT || 'Wedding Planner Studio', 306, 770, { align: 'center' });
        pdf.setTextColor(0);
      }
    }
    pdf.save('wedding-' + kind + '.pdf');
    toast('PDF downloaded');
  }

  function makeShareImage(size) {
    const [w, h] = size;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const theme = isPro ? document.getElementById('export-theme').value : 'ivory';
    const bg = theme === 'champagne' ? '#1F1D1B' : theme === 'sage' ? '#f4f7f1' : '#FAF7F2';
    const fg = theme === 'champagne' ? '#FAF7F2' : '#1F1D1B';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#C6A664';
    ctx.lineWidth = 4;
    ctx.strokeRect(40, 40, w - 80, h - 80);
    ctx.fillStyle = fg;
    ctx.font = '600 48px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Find your seat', w / 2, h * 0.18);
    ctx.font = '28px Inter, system-ui, sans-serif';
    ctx.fillStyle = theme === 'champagne' ? '#C6A664' : '#47583B';
    ctx.fillText((state.eventName || 'Our Wedding') + '  ·  ' + fmtDate(state.eventDate), w / 2, h * 0.18 + 48);
    state.tables.slice(0, 6).forEach((t, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = w * (0.3 + col * 0.4);
      const cy = h * (0.38 + row * 0.18);
      ctx.beginPath();
      ctx.strokeStyle = '#C6A664';
      ctx.lineWidth = 3;
      if (t.kind === 'long') {
        if (ctx.roundRect) ctx.roundRect(cx - 120, cy - 40, 240, 80, 20);
        else ctx.rect(cx - 120, cy - 40, 240, 80);
      } else {
        ctx.arc(cx, cy, 70, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.font = '600 22px Georgia, serif';
      ctx.fillText(t.name, cx, cy + 6);
    });
    canvas.toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'wedding-share-' + w + 'x' + h + '.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Share image downloaded');
    });
  }

  /* ---------- CSV ---------- */
  function exportCsv() {
    if (!isPro) { showProModal('CSV export is a Pro feature.'); return; }
    const header = 'Name,Meal,Dietary,Table,Seat,Locked';
    const rows = state.guests.map(g => {
      const s = findSeat(g.id);
      return [g.name, g.meal || '', g.dietary || '', s ? s.tableName : '', s ? String(s.seatIndex + 1) : '', g.locked ? 'yes' : '']
        .map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',');
    });
    const blob = new Blob([[header].concat(rows).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'wedding-guests.csv';
    a.click();
  }

  function importCsv(file) {
    if (!isPro) { showProModal('CSV import is a Pro feature.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (!lines.length) return;
      let start = /name/i.test(lines[0]) ? 1 : 0;
      let added = 0;
      for (let i = start; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const name = (cols[0] || '').trim();
        if (!name || state.guests.some(g => g.name.toLowerCase() === name.toLowerCase())) continue;
        state.guests.push({
          id: uid('g'), name,
          meal: (cols[1] || '').trim(),
          dietary: (cols[2] || '').trim(),
          locked: false
        });
        added++;
      }
      save(); renderGuests(); renderSeating();
      toast('Imported ' + added + ' guests');
    };
    reader.readAsText(file);
  }

  function parseCsvLine(line) {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') { cur += '"'; i++; }
        else q = !q;
      } else if (ch === ',' && !q) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  /* ---------- Backup (Pro status is NEVER exported or imported) ---------- */
  function backup() {
    const exportState = clone(state);
    delete exportState.pro;
    delete exportState.isPro;
    const blob = new Blob([JSON.stringify({ version: 1, savedAt: new Date().toISOString(), state: exportState }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'wedding-planner-backup.json';
    a.click();
    toast('Backup downloaded');
  }

  function restore(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || ''));
        if (!data || !data.state) throw new Error('bad');
        pushUndo();
        const incoming = clone(data.state);
        delete incoming.pro;
        delete incoming.isPro;
        state = Object.assign(defaultState(), incoming);
        save(); renderAll();
        toast('Backup restored', { undo: true });
      } catch (e) { toast('Could not read that backup file'); }
    };
    reader.readAsText(file);
  }

  /* ---------- helpers ---------- */
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function escapeAttr(s) { return escapeHtml(s).replace(/\n/g, ' '); }

  function updateProUI() {
    const pill = document.getElementById('pro-pill');
    pill.textContent = isPro ? 'Pro unlocked' : 'Free plan';
    pill.classList.toggle('pro', isPro);
    document.getElementById('btn-unlock').classList.toggle('hidden', isPro);
    syncThemeSelect();
    updateBuyButtons();
  }

  function renderAll() {
    updateProUI();
    document.getElementById('sample-banner').classList.toggle('hidden', !state.isSample);
    renderBudget();
    renderGuests();
    renderSeating();
    renderExportPreview();
  }

  /* ---------- Wire events ---------- */
  function wire() {
    ['btn-start-free', 'btn-start-free-2', 'btn-open-app'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => openApp());
    });

    ['btn-try-example-hero', 'btn-try-example-budget', 'btn-try-example-settings', 'wizard-example'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', loadExampleWedding);
    });

    document.getElementById('btn-clear-sample').addEventListener('click', () => clearSampleOrAll('Example data cleared'));
    document.getElementById('btn-open-guide').addEventListener('click', () => openWizard(1));
    document.getElementById('btn-reopen-guide').addEventListener('click', () => openWizard(1));

    // Wizard controls
    document.getElementById('wizard-skip').addEventListener('click', closeWizard);
    document.getElementById('wizard-back').addEventListener('click', () => {
      if (wizardStep > 1) { wizardStep--; renderWizardStep(); }
    });
    document.getElementById('wizard-next').addEventListener('click', () => {
      if (wizardStep < 3) { wizardStep++; renderWizardStep(); }
      else finishWizard();
    });

    // Unlock banner controls
    document.getElementById('btn-copy-unlock-code').addEventListener('click', () => {
      const txt = document.getElementById('unlocked-code-display').textContent || '';
      if (navigator.clipboard && txt) navigator.clipboard.writeText(txt).then(() => toast('Unlock code copied')).catch(() => toast('Select and copy the code above'));
    });
    const copyLinkBtn = document.getElementById('btn-copy-restore-link');
    if (copyLinkBtn) copyLinkBtn.addEventListener('click', () => {
      const txt = (document.getElementById('unlocked-code-display').textContent || '').trim();
      if (navigator.clipboard && txt) {
        const url = location.origin + location.pathname + '?unlock=' + encodeURIComponent(txt);
        navigator.clipboard.writeText(url).then(() => toast('Restore link copied — bookmark it for another device')).catch(() => toast('Copy your unlock code above'));
      }
    });
    document.getElementById('btn-dismiss-unlock-banner').addEventListener('click', () => {
      document.getElementById('unlock-code-banner').classList.add('hidden');
    });

    document.querySelectorAll('.app-nav button').forEach(btn => {
      btn.addEventListener('click', () => switchPanel(btn.getAttribute('data-panel')));
    });

    ['event-name', 'event-date', 'guest-target', 'budget-total', 'budget-currency'].forEach(id => {
      document.getElementById(id).addEventListener('change', () => {
        state.eventName = document.getElementById('event-name').value;
        state.eventDate = document.getElementById('event-date').value;
        state.guestTarget = Number(document.getElementById('guest-target').value) || 0;
        const newTotal = Number(document.getElementById('budget-total').value) || 0;
        const totalChanged = newTotal !== state.budgetTotal;
        state.budgetTotal = newTotal;
        state.currency = document.getElementById('budget-currency').value || 'USD';
        if (totalChanged) applyTypicalSplits();
        save(); renderBudget();
      });
    });

    document.getElementById('btn-reset-splits').addEventListener('click', () => { applyTypicalSplits(); renderBudget(); toast('Reset to typical splits'); });
    document.getElementById('btn-add-category').addEventListener('click', () => {
      state.categories.push({ id: uid('cat'), name: 'New category', planned: 0, actual: 0, pct: 0 });
      save(); renderBudget();
    });

    document.getElementById('btn-add-payment').addEventListener('click', () => {
      if (!isPro) { showProModal('Payment schedule is a Pro feature.'); return; }
      const label = prompt('Payment label', 'Venue deposit');
      if (!label) return;
      const amount = Number(prompt('Amount ($)', '1000')) || 0;
      const due = prompt('Due date (YYYY-MM-DD)', state.eventDate || '') || '';
      state.payments.push({ id: uid('pay'), label, amount, due, paid: false });
      save(); renderPayments();
    });

    document.getElementById('btn-seed-checklist').addEventListener('click', () => {
      if (!state.eventDate) { toast('Set a wedding date first'); return; }
      if (!isPro) showProModal('Checklist tracking is a Pro feature.');
      state.checklist = CHECKLIST_OFFSETS.map(c => ({
        id: uid('ck'), due: daysFrom(state.eventDate, c.days), what: c.what, done: false
      }));
      save(); renderChecklist();
    });

    document.getElementById('btn-add-guests').addEventListener('click', addGuestsFromPaste);
    document.getElementById('btn-add-rule').addEventListener('click', () => {
      if (!isPro) { showProModal('Keep-together and keep-apart rules are Pro features.'); return; }
      const a = document.getElementById('rule-a').value;
      const b = document.getElementById('rule-b').value;
      const type = document.getElementById('rule-type').value;
      if (!a || !b || a === b) { toast('Pick two different guests'); return; }
      state.rules.push({ id: uid('rule'), a, b, type });
      save(); renderGuests(); renderSeating();
    });

    document.getElementById('btn-add-round').addEventListener('click', () => addTable('round'));
    document.getElementById('btn-add-long').addEventListener('click', () => addTable('long'));

    document.getElementById('export-theme').addEventListener('change', (e) => {
      const val = e.target.value;
      if (!isPro && val !== 'ivory') {
        e.target.value = 'ivory';
        showProModal('Sage Garden and Champagne Evening are Pro themes. Free includes Ivory Classic.');
        renderExportPreview();
        return;
      }
      renderExportPreview();
    });
    document.getElementById('export-doc').addEventListener('change', renderExportPreview);
    document.getElementById('btn-download-export').addEventListener('click', downloadExport);
    document.getElementById('btn-print-export').addEventListener('click', () => {
      renderExportPreview();
      window.print();
    });

    document.getElementById('btn-export-csv').addEventListener('click', exportCsv);
    document.getElementById('btn-import-csv').addEventListener('click', () => {
      if (!isPro) { showProModal('CSV import is a Pro feature.'); return; }
      document.getElementById('csv-file').click();
    });
    document.getElementById('csv-file').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (f) importCsv(f);
      e.target.value = '';
    });

    document.getElementById('btn-backup').addEventListener('click', backup);
    document.getElementById('btn-restore').addEventListener('click', () => document.getElementById('restore-file').click());
    document.getElementById('restore-file').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (f) restore(f);
      e.target.value = '';
    });

    document.getElementById('btn-reset-all').addEventListener('click', () => clearSampleOrAll('All wedding data cleared'));

    ['btn-unlock', 'btn-buy-pro', 'btn-buy-pro-2'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => {
        if (id === 'btn-unlock' || !stripeReady()) showProModal();
        else goCheckout();
      });
    });
    document.getElementById('modal-close').addEventListener('click', hideProModal);
    document.getElementById('modal-buy').addEventListener('click', goCheckout);
    document.getElementById('modal-apply').addEventListener('click', () => tryUnlock(document.getElementById('modal-unlock-code').value));
    document.getElementById('btn-apply-code').addEventListener('click', () => tryUnlock(document.getElementById('unlock-code').value));
    document.getElementById('pro-modal').addEventListener('click', e => {
      if (e.target.id === 'pro-modal') hideProModal();
    });
  }

  async function handleUnlockQuery() {
    const params = new URLSearchParams(location.search);
    const code = params.get('unlock');
    if (!code) return;
    const ok = await tryUnlock(code, { showCodeBanner: true });
    if (ok) {
      const url = new URL(location.href);
      url.searchParams.delete('unlock');
      history.replaceState({}, '', url.pathname + url.search + url.hash);
      openApp({ skipWizard: true });
    }
  }

  // boot
  load();
  wire();
  updateProUI();
  if (!state.categories.length || (state.categories.every(c => !c.planned) && state.budgetTotal)) applyTypicalSplits();
  handleUnlockQuery().then(() => {
    if (isPro) scheduleReviewPrompt(4000);
  });
})();
