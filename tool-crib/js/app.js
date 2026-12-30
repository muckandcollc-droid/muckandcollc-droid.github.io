/* ============================================================
   CribDesk — Full Application UI Controller
   ============================================================ */
(function () {
  var CD = window.CRIBDESK;
  var CFG = CD.CFG;
  var activeTab = 'dashboard';
  var filters = { q: '', cat: '', type: '', crit: '', status: '', coView: 'active', txType: '', txQ: '', ccZone: '', labelZone: '' };
  var reorderQtyMap = {};
  var cycleInputs = {};
  var scannerStream = null;
  var scannerRaf = null;

  var CATEGORIES = [
    'Cutting Tools', 'Bearings & Belts', 'Sensors & Electrical',
    'Pneumatics & Hydraulics', 'Fasteners', 'Hand & Power Tools',
    'Gages & Metrology', 'Consumables', 'Safety / PPE'
  ];

  function openApp(tab) {
    var lv = document.getElementById('landing-view');
    var av = document.getElementById('app-view');
    if (lv) lv.classList.add('hidden');
    if (av) av.classList.remove('hidden');
    if (tab) activeTab = tab;
    renderAll();
    window.scrollTo(0, 0);
  }

  function openLanding() {
    stopScanner();
    var lv = document.getElementById('landing-view');
    var av = document.getElementById('app-view');
    if (av) av.classList.add('hidden');
    if (lv) lv.classList.remove('hidden');
    window.scrollTo(0, 0);
  }

  function updateHeaderBadges() {
    var s = CD.getState();
    var pro = CD.isPro();
    var shopEl = document.getElementById('app-shop-name');
    if (shopEl) shopEl.textContent = s.settings.shopName || 'My Tool Crib';
    var badge = document.getElementById('app-plan-badge');
    if (badge) {
      badge.textContent = pro ? 'PRO' : 'FREE';
      badge.classList.toggle('pro', pro);
    }
    var upBtn = document.getElementById('app-pro-btn');
    if (upBtn) {
      upBtn.textContent = pro ? 'Pro Active' : ('Upgrade ' + (CFG.PRICE_DISPLAY || '$69'));
      upBtn.classList.toggle('btn-primary', !pro);
    }

    var lowCount = s.parts.filter(function (p) { return Number(p.qty) <= Number(p.min); }).length;
    var activeCo = s.checkouts.filter(function (c) { return !c.returnedAt; });
    var overdueCo = activeCo.filter(CD.isOverdue).length;

    setCnt('cnt-catalog', s.parts.length, false);
    setCnt('cnt-checkout', activeCo.length, overdueCo > 0);
    setCnt('cnt-reorder', lowCount, lowCount > 0);
    setCnt('cnt-machines', s.machines.length, false);
    setCnt('cnt-counts', s.transactions.length, false);
    var calAttnCount = s.parts.filter(calNeedsAttention).length;
    setCnt('cnt-calibration', calAttnCount, calAttnCount > 0);

    updateBanners();
  }

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* Show at most one banner above the dashboard. Priority: unlock code, backup reminder, review prompt. */
  function updateBanners() {
    var s = CD.getState();
    var pro = CD.isPro();
    var unlockB = document.getElementById('unlock-code-banner');
    var bkBanner = document.getElementById('backup-reminder-banner');
    var revEl = document.getElementById('review-prompt');
    var revLink = document.getElementById('review-link');
    if (revLink && CFG.REVIEW_URL) revLink.href = CFG.REVIEW_URL;
    var unlockVisible = !!unlockB && !unlockB.classList.contains('hidden') && lsGet('cribdesk_unlock_banner_dismissed') !== '1';
    if (unlockB) {
      unlockB.classList.toggle('hidden', !unlockVisible);
      unlockB.classList.add('banner-compact');
    }
    var needsBackup = s.parts.length > 0 && (!s.settings.lastBackupAt || CD.daysSince(s.settings.lastBackupAt) >= 7) && lsGet('cribdesk_backup_banner_dismissed') !== '1';
    var revDismissed = lsGet('cribdesk_review_dismissed') === '1';
    var showBackup = !unlockVisible && needsBackup;
    var showReview = !unlockVisible && !showBackup && pro && !revDismissed;
    if (bkBanner) { bkBanner.classList.toggle('hidden', !showBackup); bkBanner.classList.add('banner-compact'); }
    if (revEl) { revEl.classList.toggle('hidden', !showReview); revEl.classList.add('banner-compact'); }
  }

  function setCnt(id, val, isAlert) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = String(val);
    el.classList.toggle('alert', !!isAlert);
  }

  function savedToast(msg, withUndo) {
    if (CD.saveOk && !CD.saveOk()) return;
    CD.showToast(msg, withUndo);
  }

  function renderAll() {
    updateHeaderBadges();
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === activeTab);
    });
    if (activeTab !== 'labels') stopScanner();
    var container = document.getElementById('tab-content');
    if (!container) return;

    if (activeTab === 'dashboard') renderDashboard(container);
    else if (activeTab === 'catalog') renderCatalog(container);
    else if (activeTab === 'checkout') renderCheckout(container);
    else if (activeTab === 'reorder') renderReorder(container);
    else if (activeTab === 'counts') renderCounts(container);
    else if (activeTab === 'machines') renderMachines(container);
    else if (activeTab === 'labels') renderLabels(container);
    else if (activeTab === 'calibration') renderCalibration(container);
    if (CD.labelControls) CD.labelControls(document);
  }


  /* ==================== CALIBRATION TRACKING ==================== */
  function isoDay(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayDay() { return isoDay(new Date()); }
  function addDaysDay(day, n) {
    var p = String(day).slice(0, 10).split('-').map(Number);
    if (p.length !== 3 || !p[0]) return '';
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return isoDay(d);
  }
  function daysBetweenDay(fromDay, toDay) {
    var a = String(fromDay).split('-').map(Number), b = String(toDay).split('-').map(Number);
    return Math.round((new Date(b[0], b[1] - 1, b[2]) - new Date(a[0], a[1] - 1, a[2])) / 86400000);
  }
  function calNextDue(p) {
    if (!p || !p.requiresCal || !p.calLastDate) return '';
    var iv = Number(p.calIntervalDays) || 0;
    if (iv <= 0) return '';
    return addDaysDay(p.calLastDate, iv);
  }
  /* status: '' (not tracked), 'out', 'nodate', 'overdue', 'due' (within 30 days), 'ok' */
  function calStatus(p) {
    if (!p || !p.requiresCal) return '';
    if (p.calOut) return 'out';
    var due = calNextDue(p);
    if (!due) return 'nodate';
    var t = todayDay();
    if (due < t) return 'overdue';
    if (daysBetweenDay(t, due) <= 30) return 'due';
    return 'ok';
  }
  function calNeedsAttention(p) {
    var st = calStatus(p);
    return st === 'overdue' || st === 'due' || st === 'nodate';
  }
  function calStatusLabel(p) {
    var st = calStatus(p);
    var due = calNextDue(p);
    if (st === 'out') return 'Out for calibration';
    if (st === 'nodate') return 'No calibration date';
    if (st === 'overdue') return 'Overdue since ' + due;
    if (st === 'due') { var n = daysBetweenDay(todayDay(), due); return n === 0 ? 'Due today' : ('Due in ' + n + ' day' + (n === 1 ? '' : 's')); }
    if (st === 'ok') return 'Current';
    return '';
  }
  function calPill(p) {
    var st = calStatus(p);
    if (!st) return '';
    var cls = st === 'overdue' ? 'pill-danger' : (st === 'due' || st === 'nodate' ? 'pill-warn' : (st === 'out' ? 'pill-teal' : 'pill-ok'));
    return '<span class="pill ' + cls + '">' + CD.esc(calStatusLabel(p)) + '</span>';
  }
  function calCheckoutBlock(p) {
    if (p && p.requiresCal && p.calOut) return p.sku + ' is out for calibration and cannot be checked out until it is marked back.';
    return '';
  }
  function calRows(s) {
    var order = { overdue: 0, nodate: 1, due: 2, out: 3, ok: 4 };
    return s.parts.filter(function (p) { return !!p.requiresCal; }).sort(function (a, b) {
      var d = order[calStatus(a)] - order[calStatus(b)];
      if (d) return d;
      return String(calNextDue(a) || '9999').localeCompare(String(calNextDue(b) || '9999'));
    });
  }

  /* ==================== TAB 1: DASHBOARD ==================== */
  function renderDashboard(el) {
    var s = CD.getState();
    var deadDays = Number(s.settings.deadStockDays) || 90;
    var totalVal = s.parts.reduce(function (sum, p) { return sum + (Number(p.qty) || 0) * (Number(p.unitCost) || 0); }, 0);
    var lowItems = s.parts.filter(function (p) { return Number(p.qty) <= Number(p.min); })
      .sort(function (a, b) { return (a.qty - b.qty) || a.criticality.localeCompare(b.criticality); });
    var stockouts = s.parts.filter(function (p) { return Number(p.qty) <= 0; });
    var overdue = s.checkouts.filter(CD.isOverdue);
    var deadStock = s.parts.filter(function (p) { return Number(p.qty) > 0 && CD.daysSince(p.lastMoved) >= deadDays; })
      .sort(function (a, b) { return CD.daysSince(b.lastMoved) - CD.daysSince(a.lastMoved); });
    var deadVal = deadStock.reduce(function (sum, p) { return sum + (Number(p.qty) || 0) * (Number(p.unitCost) || 0); }, 0);

    // Top-used items by total issued/checked-out qty
    var usageMap = {};
    s.transactions.forEach(function (t) {
      if (t.type === 'ISSUE' || t.type === 'CHECK_OUT') {
        usageMap[t.sku] = (usageMap[t.sku] || 0) + Math.abs(Number(t.qtyDelta) || 0);
      }
    });
    var topUsed = Object.keys(usageMap).map(function (sku) {
      var part = s.parts.find(function (p) { return p.sku === sku; });
      return { sku: sku, desc: part ? part.desc : sku, bin: part ? part.bin : '—', used: usageMap[sku], qty: part ? part.qty : 0 };
    }).sort(function (a, b) { return b.used - a.used; }).slice(0, 6);

    var onboardingHtml = '';
    if (s.parts.length === 0 && !s.machines.length && !s.checkouts.length && !s.transactions.length) {
      onboardingHtml =
        '<div class="banner banner-accent" id="onboarding-banner">' +
          '<div>' +
            '<strong>Quick Start:</strong> Load the sample machine shop to explore every workflow, or add your own parts &amp; import a CSV spreadsheet.' +
          '</div>' +
          '<div class="banner-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="dash-load-sample">Load Sample Shop</button>' +
            '<button type="button" class="btn btn-sm" id="dash-add-part">+ Add Part</button>' +
            '<button type="button" class="btn btn-sm" id="dash-open-help">Help Guide</button>' +
            (s.parts.length > 0 ? '<button type="button" class="btn btn-xs" id="dash-dismiss-onb">Dismiss</button>' : '') +
          '</div>' +
        '</div>';
    }

    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>Storeroom Dashboard</h1><p>Live inventory value, stockouts, overdue tools, top movers, and dead stock.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="dash-quick-scan">Scan / Find Bin</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="dash-new-part">+ Add Part / Tool</button>' +
        '</div>' +
      '</div>' +
      onboardingHtml +
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">Inventory Value</div><div class="kpi-value">' + CD.money(totalVal) + '</div><div class="kpi-sub">' + s.parts.length + ' catalog SKUs</div></div>' +
        '<div class="kpi-card ' + (stockouts.length ? 'danger' : 'ok') + '"><div class="kpi-label">Stockouts / Low</div><div class="kpi-value">' + stockouts.length + ' / ' + lowItems.length + '</div><div class="kpi-sub">' + stockouts.length + ' zero-qty, ' + lowItems.length + ' at/below min</div></div>' +
        '<div class="kpi-card ' + (overdue.length ? 'danger' : 'ok') + '"><div class="kpi-label">Overdue Tools</div><div class="kpi-value">' + overdue.length + '</div><div class="kpi-sub">' + s.checkouts.filter(function (c) { return !c.returnedAt; }).length + ' active check-outs</div></div>' +
        '<div class="kpi-card ' + (deadStock.length ? 'warn' : '') + '"><div class="kpi-label">Dead Stock (' + deadDays + 'd+)</div><div class="kpi-value">' + deadStock.length + '</div><div class="kpi-sub">' + CD.money(deadVal) + ' idle capital</div></div>' +
        (function () {
          var calAttn = s.parts.filter(calNeedsAttention);
          var calOver = calAttn.filter(function (p) { return calStatus(p) === 'overdue' || calStatus(p) === 'nodate'; }).length;
          var calTracked = s.parts.filter(function (p) { return !!p.requiresCal; }).length;
          var calOut = s.parts.filter(function (p) { return p.requiresCal && p.calOut; }).length;
          return '<button type="button" class="kpi-card kpi-btn ' + (calOver ? 'danger' : (calAttn.length ? 'warn' : 'ok')) + '" id="dash-cal-card" style="text-align:left;cursor:pointer;font:inherit;color:inherit"><div class="kpi-label">Calibration Due (30 days)</div><div class="kpi-value">' + calAttn.length + '</div><div class="kpi-sub">' + calOver + ' overdue, ' + (calAttn.length - calOver) + ' due soon · ' + calTracked + ' tracked' + (calOut ? ', ' + calOut + ' out for calibration' : '') + '</div></button>';
        })() +
        '<div class="kpi-card"><div class="kpi-label">Machine BOMs</div><div class="kpi-value">' + s.machines.length + '</div><div class="kpi-sub">' + s.transactions.length + ' logged txns</div></div>' +
      '</div>' +

      '<div class="dash-grid">' +
        '<section class="panel">' +
          '<div class="panel-head"><h2>Low-Stock &amp; Stockout Watchlist</h2><button type="button" class="btn btn-xs" id="go-reorder-btn">Open Reorder List →</button></div>' +
          (lowItems.length === 0
            ? '<div class="empty-state"><h3>All stocked above min</h3><p>No items are currently at or below reorder point.</p></div>'
            : '<div class="table-wrap"><table class="data-table"><thead><tr><th>SKU / Item</th><th>Bin</th><th>QOH / Min</th><th>Crit</th></tr></thead><tbody>' +
              lowItems.slice(0, 6).map(function (p) {
                return '<tr>' +
                  '<td><strong class="mono">' + CD.esc(p.sku) + '</strong><div style="font-size:.8rem;color:var(--muted)">' + CD.esc(p.desc) + '</div></td>' +
                  '<td class="mono">' + CD.esc(p.bin || '—') + '</td>' +
                  '<td><span class="pill ' + (p.qty <= 0 ? 'pill-danger' : 'pill-warn') + '">' + p.qty + ' / ' + p.min + '</span></td>' +
                  '<td><span class="pill pill-crit-' + CD.esc(p.criticality) + '">' + CD.esc(p.criticality) + '</span></td>' +
                '</tr>';
              }).join('') +
              '</tbody></table></div>') +
        '</section>' +

        '<section class="panel">' +
          '<div class="panel-head"><h2>Overdue Checked-Out Tools</h2><button type="button" class="btn btn-xs" id="go-checkout-btn">Manage Check-Outs →</button></div>' +
          (overdue.length === 0
            ? '<div class="empty-state"><h3>No overdue tools</h3><p>All checked-out tools are within their due-back dates.</p></div>'
            : '<div class="table-wrap"><table class="data-table"><thead><tr><th>Tool</th><th>Employee</th><th>Due</th><th></th></tr></thead><tbody>' +
              overdue.map(function (c) {
                return '<tr>' +
                  '<td><strong class="mono">' + CD.esc(c.sku) + '</strong><div style="font-size:.8rem;color:var(--muted)">' + CD.esc(c.desc) + '</div></td>' +
                  '<td>' + CD.esc(c.employee) + '<div style="font-size:.78rem;color:var(--muted)">' + CD.esc(c.target) + '</div></td>' +
                  '<td><span class="pill pill-danger">' + CD.esc(CD.shortDate(c.dueBack)) + '</span></td>' +
                  '<td><button type="button" class="btn btn-xs btn-teal" data-checkin="' + CD.esc(c.id) + '">Check In</button></td>' +
                '</tr>';
              }).join('') +
              '</tbody></table></div>') +
        '</section>' +

        '<section class="panel">' +
          '<div class="panel-head"><h2>Top-Used Items</h2><span style="font-size:.8rem;color:var(--muted)">By issued / checked-out qty</span></div>' +
          (topUsed.length === 0
            ? '<div class="empty-state"><h3>No usage logged yet</h3><p>Issue consumables or check out tools to see top movers here.</p></div>'
            : '<div class="table-wrap"><table class="data-table"><thead><tr><th>SKU / Item</th><th>Bin</th><th>Used</th><th>QOH</th></tr></thead><tbody>' +
              topUsed.map(function (u) {
                return '<tr>' +
                  '<td><strong class="mono">' + CD.esc(u.sku) + '</strong><div style="font-size:.8rem;color:var(--muted)">' + CD.esc(u.desc) + '</div></td>' +
                  '<td class="mono">' + CD.esc(u.bin) + '</td>' +
                  '<td><strong>' + u.used + '</strong></td>' +
                  '<td>' + u.qty + '</td>' +
                '</tr>';
              }).join('') +
              '</tbody></table></div>') +
        '</section>' +

        '<section class="panel">' +
          '<div class="panel-head"><h2>Dead Stock (No Movement)</h2>' +
            '<select class="select" id="dead-days-select" aria-label="Dead stock threshold">' +
              [30, 60, 90, 180].map(function (d) { return '<option value="' + d + '"' + (d === deadDays ? ' selected' : '') + '>' + d + '+ days</option>'; }).join('') +
            '</select>' +
          '</div>' +
          (deadStock.length === 0
            ? '<div class="empty-state"><h3>No dead stock over ' + deadDays + ' days</h3><p>Every stocked item has moved within the selected window.</p></div>'
            : '<div class="table-wrap"><table class="data-table"><thead><tr><th>SKU / Item</th><th>Idle</th><th>QOH</th><th>Tied-Up $</th></tr></thead><tbody>' +
              deadStock.slice(0, 6).map(function (p) {
                return '<tr>' +
                  '<td><strong class="mono">' + CD.esc(p.sku) + '</strong><div style="font-size:.8rem;color:var(--muted)">' + CD.esc(p.desc) + '</div></td>' +
                  '<td><span class="pill pill-warn">' + CD.daysSince(p.lastMoved) + 'd</span></td>' +
                  '<td>' + p.qty + '</td>' +
                  '<td>' + CD.money((Number(p.qty) || 0) * (Number(p.unitCost) || 0)) + '</td>' +
                '</tr>';
              }).join('') +
              '</tbody></table></div>') +
        '</section>' +
      '</div>';

    bind('dash-load-sample', loadSampleShop);
    bind('dash-add-part', function () { openPartModal(null); });
    bind('dash-new-part', function () { openPartModal(null); });
    bind('dash-open-help', openHelpModal);
    bind('dash-quick-scan', function () { activeTab = 'labels'; renderAll(); });
    bind('dash-dismiss-onb', function () { s.settings.onboardingDismissed = true; CD.saveState(false); renderAll(); });
    bind('go-reorder-btn', function () { activeTab = 'reorder'; renderAll(); });
    bind('go-checkout-btn', function () { activeTab = 'checkout'; renderAll(); });
    bind('dash-cal-card', function () { activeTab = 'calibration'; renderAll(); });
    var ddSel = document.getElementById('dead-days-select');
    if (ddSel) ddSel.addEventListener('change', function () {
      s.settings.deadStockDays = Number(ddSel.value) || 90;
      CD.saveState(false);
      renderAll();
    });
    el.querySelectorAll('[data-checkin]').forEach(function (btn) {
      btn.addEventListener('click', function () { openCheckInModal(btn.getAttribute('data-checkin')); });
    });
  }

  /* ==================== TAB 2: PARTS & TOOLS CATALOG ==================== */
  function renderCatalog(el) {
    var s = CD.getState();
    var pro = CD.isPro();
    var maxFree = CFG.FREE_MAX_PARTS || 50;
    var deadDays = Number(s.settings.deadStockDays) || 90;

    var q = filters.q.toLowerCase();
    var list = s.parts.filter(function (p) {
      if (q && !(
        String(p.sku).toLowerCase().indexOf(q) !== -1 ||
        String(p.desc).toLowerCase().indexOf(q) !== -1 ||
        String(p.mpn || '').toLowerCase().indexOf(q) !== -1 ||
        String(p.mfg || '').toLowerCase().indexOf(q) !== -1 ||
        String(p.bin || '').toLowerCase().indexOf(q) !== -1 ||
        String(p.vendor || '').toLowerCase().indexOf(q) !== -1
      )) return false;
      if (filters.cat && p.category !== filters.cat) return false;
      if (filters.type && p.type !== filters.type) return false;
      if (filters.crit && p.criticality !== filters.crit) return false;
      if (filters.status === 'low' && !(Number(p.qty) <= Number(p.min))) return false;
      if (filters.status === 'out' && !(Number(p.qty) <= 0)) return false;
      if (filters.status === 'dead' && !(Number(p.qty) > 0 && CD.daysSince(p.lastMoved) >= deadDays)) return false;
      return true;
    });

    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>Parts &amp; Tools Catalog</h1><p>' +
          (pro ? (s.parts.length + ' items · Unlimited Pro catalog') : (s.parts.length + ' / ' + maxFree + ' free items used')) +
        '</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="cat-import-csv">Import CSV</button>' +
          '<button type="button" class="btn btn-sm" id="cat-export-csv">Export CSV' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="cat-add-part">+ Add Part / Tool</button>' +
        '</div>' +
      '</div>' +

      '<div class="filter-bar">' +
        '<input type="search" class="input" id="f-q" placeholder="Search SKU, description, MPN, bin (Z1-A01...), vendor..." value="' + CD.esc(filters.q) + '">' +
        '<select class="select" id="f-cat"><option value="">All Categories</option>' +
          CATEGORIES.map(function (c) { return '<option value="' + CD.esc(c) + '"' + (filters.cat === c ? ' selected' : '') + '>' + CD.esc(c) + '</option>'; }).join('') +
        '</select>' +
        '<select class="select" id="f-type">' +
          '<option value="">All Types</option>' +
          '<option value="tool"' + (filters.type === 'tool' ? ' selected' : '') + '>Reusable Tools</option>' +
          '<option value="consumable"' + (filters.type === 'consumable' ? ' selected' : '') + '>Consumables / Spares</option>' +
        '</select>' +
        '<select class="select" id="f-crit">' +
          '<option value="">All Criticality</option>' +
          '<option value="A"' + (filters.crit === 'A' ? ' selected' : '') + '>A — Critical</option>' +
          '<option value="B"' + (filters.crit === 'B' ? ' selected' : '') + '>B — Important</option>' +
          '<option value="C"' + (filters.crit === 'C' ? ' selected' : '') + '>C — Standard</option>' +
        '</select>' +
        '<select class="select" id="f-status">' +
          '<option value="">All Stock</option>' +
          '<option value="low"' + (filters.status === 'low' ? ' selected' : '') + '>Below Min</option>' +
          '<option value="out"' + (filters.status === 'out' ? ' selected' : '') + '>Out of Stock</option>' +
          '<option value="dead"' + (filters.status === 'dead' ? ' selected' : '') + '>Dead Stock</option>' +
        '</select>' +
      '</div>' +

      (list.length === 0
        ? '<div class="panel empty-state"><h3>No matching parts or tools</h3><p>Add your first item, import a CSV, or adjust your search filters.</p></div>'
        : '<div class="table-wrap"><table class="data-table"><thead><tr>' +
            '<th>SKU / MPN</th><th>Description</th><th>Bin Location</th><th>QOH</th><th>Min / Max</th><th>Unit $</th><th>Crit</th><th>Actions</th>' +
          '</tr></thead><tbody>' +
          list.map(function (p) {
            var qClass = p.qty <= 0 ? 'pill-danger' : (p.qty <= p.min ? 'pill-warn' : 'pill-ok');
            return '<tr>' +
              '<td><strong class="mono">' + CD.esc(p.sku) + '</strong><div style="font-size:.77rem;color:var(--muted)">' + CD.esc((p.mfg || '') + (p.mpn ? ' · ' + p.mpn : '')) + '</div></td>' +
              '<td><strong>' + CD.esc(p.desc) + '</strong><div style="font-size:.77rem;color:var(--muted)">' + CD.esc(p.category) + ' · ' + (p.type === 'tool' ? 'Reusable Tool' : 'Consumable/Spare') + '</div>' + (p.requiresCal ? '<div style="margin-top:4px">' + calPill(p) + '</div>' : '') + '</td>' +
              '<td class="mono">' + CD.esc(p.bin || '—') + '</td>' +
              '<td><span class="pill ' + qClass + '">' + p.qty + '</span></td>' +
              '<td class="mono">' + p.min + ' / ' + p.max + '</td>' +
              '<td>' + CD.money(p.unitCost) + '</td>' +
              '<td><span class="pill pill-crit-' + CD.esc(p.criticality) + '">' + CD.esc(p.criticality) + '</span></td>' +
              '<td style="white-space:nowrap">' +
                '<button type="button" class="btn btn-xs" data-view-part="' + CD.esc(p.id) + '">Inspect</button> ' +
                '<button type="button" class="btn btn-xs" data-edit-part="' + CD.esc(p.id) + '">Edit</button> ' +
                '<button type="button" class="btn btn-xs" data-del-part="' + CD.esc(p.id) + '">Del</button>' +
              '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>');

    bind('cat-add-part', function () {
      if (!CD.isPro() && s.parts.length >= maxFree) {
        openProModal('Free tier includes up to ' + maxFree + ' catalog items. Upgrade to Pro for unlimited parts & tools.');
        return;
      }
      openPartModal(null);
    });
    bind('cat-import-csv', openCsvImportModal);
    bind('cat-export-csv', function () {
      if (!CD.isPro()) { openProModal('CSV catalog export is a Pro feature.'); return; }
      CD.exportCSV('CribDesk-Catalog-' + new Date().toISOString().slice(0, 10) + '.csv',
        ['SKU', 'Description', 'Category', 'Type', 'Manufacturer', 'MPN', 'Bin', 'Qty', 'Min', 'Max', 'UnitCost', 'Criticality', 'Vendor', 'LeadDays', 'Notes'],
        s.parts.map(function (p) { return [p.sku, p.desc, p.category, p.type, p.mfg, p.mpn, p.bin, p.qty, p.min, p.max, p.unitCost, p.criticality, p.vendor, p.leadDays, p.notes]; })
      );
      CD.showToast('Catalog CSV exported.');
    });

    bindInput('f-q', function (v) {
      filters.q = v;
      var before = document.getElementById('f-q');
      var caret = before && before.selectionStart != null ? before.selectionStart : v.length;
      renderCatalog(el);
      if (CD.labelControls) CD.labelControls(document);
      var i = document.getElementById('f-q');
      if (i) { i.focus(); try { i.setSelectionRange(caret, caret); } catch (e) {} }
    });
    bindSelect('f-cat', function (v) { filters.cat = v; renderCatalog(el); });
    bindSelect('f-type', function (v) { filters.type = v; renderCatalog(el); });
    bindSelect('f-crit', function (v) { filters.crit = v; renderCatalog(el); });
    bindSelect('f-status', function (v) { filters.status = v; renderCatalog(el); });

    el.querySelectorAll('[data-view-part]').forEach(function (b) {
      b.addEventListener('click', function () { openPartDetailModal(b.getAttribute('data-view-part')); });
    });
    el.querySelectorAll('[data-edit-part]').forEach(function (b) {
      b.addEventListener('click', function () { openPartModal(b.getAttribute('data-edit-part')); });
    });
    el.querySelectorAll('[data-del-part]').forEach(function (b) {
      b.addEventListener('click', function () {
        var pid = b.getAttribute('data-del-part');
        var next = JSON.parse(JSON.stringify(s));
        next.parts = next.parts.filter(function (p) { return p.id !== pid; });
        CD.setState(next, true);
        renderAll();
        savedToast('Item deleted.', true);
      });
    });
  }

  /* ==================== TAB 3: CHECK-OUT, CHECK-IN & ISSUE ==================== */
  function renderCheckout(el) {
    var s = CD.getState();
    var tools = s.parts.filter(function (p) { return p.type === 'tool'; });
    var consumables = s.parts.filter(function (p) { return p.type !== 'tool'; });
    var defaultDue = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    var filteredCo = s.checkouts.filter(function (c) {
      if (filters.coView === 'active') return !c.returnedAt;
      if (filters.coView === 'overdue') return CD.isOverdue(c);
      if (filters.coView === 'returned') return !!c.returnedAt;
      return true;
    });

    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>Tool Check-Out &amp; Consumable Issue</h1><p>Check tools out to employees with due-back tracking, or issue spares &amp; consumables to a machine or work order.</p></div>' +
      '</div>' +

      '<div class="dash-grid" style="margin-bottom:20px">' +
        '<section class="panel">' +
          '<div class="panel-head"><h2>Check Out Reusable Tool</h2></div>' +
          '<form id="form-checkout" class="form-grid">' +
            '<div class="form-field full"><label>Tool</label><select class="select" id="co-part" required>' +
              (tools.length ? tools.map(function (t) { return '<option value="' + CD.esc(t.id) + '">' + CD.esc(t.sku + ' — ' + t.desc + ' (Avail: ' + t.qty + ')' + (t.requiresCal && t.calOut ? ' — OUT FOR CALIBRATION' : (calStatus(t) === 'overdue' ? ' — CALIBRATION OVERDUE' : ''))) + '</option>'; }).join('') : '<option value="">No reusable tools in catalog</option>') +
            '</select></div>' +
            '<div class="form-field"><label>Employee / Badge #</label><input class="input" id="co-emp" required placeholder="e.g. D. Kowalski (#118)"></div>' +
            '<div class="form-field"><label>Machine or Work Order</label><input class="input" id="co-target" placeholder="e.g. PRS-02 / WO-4820"></div>' +
            '<div class="form-field"><label>Qty</label><input type="number" min="0.001" step="any" value="1" class="input" id="co-qty" required></div>' +
            '<div class="form-field"><label>Due Back Date</label><input type="date" class="input" id="co-due" value="' + defaultDue + '" required></div>' +
            '<div class="form-field full"><label>Notes</label><input class="input" id="co-notes" placeholder="Optional job or calibration note"></div>' +
            '<div class="form-field full"><button type="submit" class="btn btn-primary" ' + (tools.length ? '' : 'disabled') + '>Check Out Tool</button></div>' +
          '</form>' +
        '</section>' +

        '<section class="panel">' +
          '<div class="panel-head"><h2>Issue Consumable / Spare Part</h2></div>' +
          '<form id="form-issue" class="form-grid">' +
            '<div class="form-field full"><label>Part / Consumable</label><select class="select" id="is-part" required>' +
              (consumables.length ? consumables.map(function (p) { return '<option value="' + CD.esc(p.id) + '">' + CD.esc(p.sku + ' — ' + p.desc + ' (QOH: ' + p.qty + ')') + '</option>'; }).join('') : '<option value="">No consumables in catalog</option>') +
            '</select></div>' +
            '<div class="form-field"><label>Machine / Cost Center / WO</label><input class="input" id="is-target" required placeholder="e.g. CNC-01 / Job 88412"></div>' +
            '<div class="form-field"><label>Issued To (Employee)</label><input class="input" id="is-actor" required placeholder="e.g. R. Patel (#129)"></div>' +
            '<div class="form-field"><label>Qty Issued</label><input type="number" min="1" value="1" class="input" step="any" id="is-qty" required></div>' +
            '<div class="form-field"><label>Note</label><input class="input" id="is-note" placeholder="e.g. Scheduled PM or breakdown"></div>' +
            '<div class="form-field full"><button type="submit" class="btn btn-dark" ' + (consumables.length ? '' : 'disabled') + '>Issue Part &amp; Deduct Stock</button></div>' +
          '</form>' +
        '</section>' +
      '</div>' +

      '<section class="panel">' +
        '<div class="panel-head"><h2>Checked-Out Tools Log</h2>' +
          '<div class="view-actions">' +
            '<button type="button" class="btn btn-xs ' + (filters.coView === 'active' ? 'btn-dark' : '') + '" data-coview="active">Active</button>' +
            '<button type="button" class="btn btn-xs ' + (filters.coView === 'overdue' ? 'btn-danger' : '') + '" data-coview="overdue">Overdue</button>' +
            '<button type="button" class="btn btn-xs ' + (filters.coView === 'returned' ? 'btn-dark' : '') + '" data-coview="returned">Returned</button>' +
          '</div>' +
        '</div>' +
        (filteredCo.length === 0
          ? '<div class="empty-state"><h3>No check-outs in this view</h3></div>'
          : '<div class="table-wrap"><table class="data-table"><thead><tr><th>Tool</th><th>Employee</th><th>Machine / WO</th><th>Qty</th><th>Checked Out</th><th>Due / Status</th><th>Action</th></tr></thead><tbody>' +
            filteredCo.map(function (c) {
              var od = CD.isOverdue(c);
              var statusPill = c.returnedAt
                ? '<span class="pill pill-ok">Returned ' + CD.shortDate(c.returnedAt) + ' (' + CD.esc(c.condition || 'Good') + ')</span>'
                : (od ? '<span class="pill pill-danger">OVERDUE · ' + CD.shortDate(c.dueBack) + '</span>' : '<span class="pill pill-teal">Due ' + CD.shortDate(c.dueBack) + '</span>');
              return '<tr>' +
                '<td><strong class="mono">' + CD.esc(c.sku) + '</strong><div style="font-size:.8rem;color:var(--muted)">' + CD.esc(c.desc) + '</div></td>' +
                '<td>' + CD.esc(c.employee) + '</td>' +
                '<td>' + CD.esc(c.target || '—') + '</td>' +
                '<td>' + c.qty + '</td>' +
                '<td>' + CD.shortDate(c.outAt) + '</td>' +
                '<td>' + statusPill + '</td>' +
                '<td>' + (c.returnedAt ? '—' : '<button type="button" class="btn btn-xs btn-teal" data-checkin="' + CD.esc(c.id) + '">Check In</button>') + '</td>' +
              '</tr>';
            }).join('') +
            '</tbody></table></div>') +
      '</section>';

    var coForm = document.getElementById('form-checkout');
    if (coForm) coForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var pid = val('co-part'), qty = Number(val('co-qty')) || 1;
      var part = s.parts.find(function (p) { return p.id === pid; });
      if (!part) return;
      var calBlock = calCheckoutBlock(part);
      if (calBlock) { CD.showToast(calBlock); return; }
      if (part.qty < qty) { CD.showToast('Not enough quantity on hand (' + part.qty + ' available).'); return; }
      part.qty -= qty;
      part.lastMoved = new Date().toISOString();
      var co = {
        id: CD.uid('CO'), partId: part.id, sku: part.sku, desc: part.desc, qty: qty,
        employee: val('co-emp'), target: val('co-target'), outAt: new Date().toISOString(),
        dueBack: val('co-due'), returnedAt: null, condition: '', notes: val('co-notes')
      };
      s.checkouts.unshift(co);
      s.transactions.unshift({
        id: CD.uid('TX'), at: co.outAt, type: 'CHECK_OUT', partId: part.id, sku: part.sku,
        qtyDelta: -qty, actor: co.employee, target: co.target, unitCost: part.unitCost, note: co.notes || 'Tool checked out'
      });
      CD.saveState(true);
      renderAll();
      savedToast('Checked out ' + part.sku + ' to ' + co.employee + '.');
    });

    var isForm = document.getElementById('form-issue');
    if (isForm) isForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var pid = val('is-part'), qty = Number(val('is-qty')) || 1;
      var part = s.parts.find(function (p) { return p.id === pid; });
      if (!part) return;
      if (part.qty < qty) { CD.showToast('Only ' + part.qty + ' on hand.'); return; }
      part.qty -= qty;
      part.lastMoved = new Date().toISOString();
      s.transactions.unshift({
        id: CD.uid('TX'), at: new Date().toISOString(), type: 'ISSUE', partId: part.id, sku: part.sku,
        qtyDelta: -qty, actor: val('is-actor'), target: val('is-target'), unitCost: part.unitCost, note: val('is-note') || 'Issued to floor'
      });
      CD.saveState(true);
      renderAll();
      savedToast('Issued ' + qty + ' × ' + part.sku + ' to ' + val('is-target') + '.');
    });

    el.querySelectorAll('[data-coview]').forEach(function (b) {
      b.addEventListener('click', function () { filters.coView = b.getAttribute('data-coview'); renderCheckout(el); });
    });
    el.querySelectorAll('[data-checkin]').forEach(function (b) {
      b.addEventListener('click', function () { openCheckInModal(b.getAttribute('data-checkin')); });
    });
  }

  /* ==================== TAB 4: REORDER & RECEIVING ==================== */
  function renderReorder(el) {
    var s = CD.getState();
    var pro = CD.isPro();
    var low = s.parts.filter(function (p) { return Number(p.qty) <= Number(p.min); });

    var reqRows = low.map(function (p) {
      var suggested = Math.max(1, (Number(p.max) || Number(p.min) * 2 || 5) - (Number(p.qty) || 0));
      var orderQty = reorderQtyMap[p.id] != null ? reorderQtyMap[p.id] : suggested;
      return Object.assign({}, p, { orderQty: orderQty, extCost: orderQty * (Number(p.unitCost) || 0) });
    });
    var totalReq = reqRows.reduce(function (sum, r) { return sum + r.extCost; }, 0);

    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>Reorder Queue &amp; Stock Receiving</h1><p>Items at or below min reorder point, purchase requisition export, and PO receiving.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="req-export-csv">Export Reorder CSV' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="req-export-pdf">Export Purchase Requisition PDF' + (pro ? '' : ' (Watermarked)') + '</button>' +
        '</div>' +
      '</div>' +

      '<section class="panel" style="margin-bottom:20px">' +
        '<div class="panel-head"><h2>Low-Stock Reorder List (' + reqRows.length + ' items)</h2><strong>Est. Req Total: ' + CD.money(totalReq) + '</strong></div>' +
        (reqRows.length === 0
          ? '<div class="empty-state"><h3>Nothing to reorder</h3><p>All catalog items are currently above their min reorder points.</p></div>'
          : '<div class="table-wrap"><table class="data-table"><thead><tr><th>SKU / Description</th><th>Vendor</th><th>Bin</th><th>QOH / Min / Max</th><th>Order Qty</th><th>Est. Cost</th><th>Quick Receive</th></tr></thead><tbody>' +
            reqRows.map(function (r) {
              return '<tr>' +
                '<td><strong class="mono">' + CD.esc(r.sku) + '</strong><div style="font-size:.8rem;color:var(--muted)">' + CD.esc(r.desc) + '</div></td>' +
                '<td>' + CD.esc(r.vendor || '—') + '</td>' +
                '<td class="mono">' + CD.esc(r.bin || '—') + '</td>' +
                '<td><span class="pill ' + (r.qty <= 0 ? 'pill-danger' : 'pill-warn') + '">' + r.qty + '</span> / ' + r.min + ' / ' + r.max + '</td>' +
                '<td><input type="number" min="0" step="any" class="input" style="width:76px;padding:5px 8px" data-req-qty="' + CD.esc(r.id) + '" aria-label="Order quantity for ' + CD.esc(r.sku) + '" value="' + r.orderQty + '"></td>' +
                '<td><strong>' + CD.money(r.extCost) + '</strong></td>' +
                '<td><button type="button" class="btn btn-xs btn-teal" data-quick-rcv="' + CD.esc(r.id) + '">Receive</button></td>' +
              '</tr>';
            }).join('') +
            '</tbody></table></div>') +
      '</section>' +

      '<section class="panel">' +
        '<div class="panel-head"><h2>Receive Incoming Stock (PO / Packing Slip)</h2></div>' +
        '<form id="form-receive" class="form-grid">' +
          '<div class="form-field full"><label>Part / Tool</label><select class="select" id="rcv-part" required>' +
            s.parts.map(function (p) { return '<option value="' + CD.esc(p.id) + '">' + CD.esc(p.sku + ' — ' + p.desc + ' (Current QOH: ' + p.qty + ')') + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-field"><label>Qty Received</label><input type="number" min="1" value="5" class="input" step="any" id="rcv-qty" required></div>' +
          '<div class="form-field"><label>PO / Packing Slip #</label><input class="input" id="rcv-po" required placeholder="e.g. PO-2026-418"></div>' +
          '<div class="form-field"><label>Received By</label><input class="input" id="rcv-actor" value="Crib Attendant" required></div>' +
          '<div class="form-field"><label>Notes</label><input class="input" id="rcv-note" placeholder="Optional vendor or lot note"></div>' +
          '<div class="form-field full"><button type="submit" class="btn btn-teal">Receive Into Inventory</button></div>' +
        '</form>' +
      '</section>';

    el.querySelectorAll('[data-req-qty]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        reorderQtyMap[inp.getAttribute('data-req-qty')] = Math.max(0, Number(inp.value) || 1);
        renderReorder(el);
      });
    });

    el.querySelectorAll('[data-quick-rcv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var pid = b.getAttribute('data-quick-rcv');
        var sel = document.getElementById('rcv-part');
        var qtyEl = document.getElementById('rcv-qty');
        var row = reqRows.find(function (r) { return r.id === pid; });
        if (sel) sel.value = pid;
        if (qtyEl && row) qtyEl.value = row.orderQty;
        if (sel) sel.scrollIntoView({ behavior: (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth', block: 'center' });
      });
    });

    bind('req-export-pdf', function () {
      if (reqRows.length === 0) { CD.showToast('No low-stock items to include in requisition.'); return; }
      window.CRIBDESK_PDF.exportPurchaseRequisition(reqRows, s.settings.shopName, CD.isPro());
      CD.showToast(CD.isPro() ? 'Clean Purchase Requisition PDF downloaded.' : 'Watermarked Free PDF downloaded. Upgrade to Pro for clean PDFs.');
    });

    bind('req-export-csv', function () {
      if (!CD.isPro()) { openProModal('Reorder CSV export is a Pro feature.'); return; }
      CD.exportCSV('CribDesk-Reorder-List-' + new Date().toISOString().slice(0, 10) + '.csv',
        ['SKU', 'Description', 'Vendor', 'Bin', 'QOH', 'Min', 'Max', 'OrderQty', 'UnitCost', 'ExtCost'],
        reqRows.map(function (r) { return [r.sku, r.desc, r.vendor, r.bin, r.qty, r.min, r.max, r.orderQty, r.unitCost, r.extCost.toFixed(2)]; })
      );
      CD.showToast('Reorder CSV exported.');
    });

    var rcvForm = document.getElementById('form-receive');
    if (rcvForm) rcvForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var pid = val('rcv-part'), qty = Number(val('rcv-qty')) || 0;
      var part = s.parts.find(function (p) { return p.id === pid; });
      if (!part || qty <= 0) return;
      part.qty = (Number(part.qty) || 0) + qty;
      part.lastMoved = new Date().toISOString();
      s.transactions.unshift({
        id: CD.uid('TX'), at: new Date().toISOString(), type: 'RECEIVE', partId: part.id, sku: part.sku,
        qtyDelta: qty, actor: val('rcv-actor'), target: val('rcv-po'), unitCost: part.unitCost, note: val('rcv-note') || 'Stock received'
      });
      delete reorderQtyMap[part.id];
      CD.saveState(true);
      renderAll();
      savedToast('Received +' + qty + ' × ' + part.sku + ' (' + val('rcv-po') + ').');
    });
  }

  /* ==================== TAB 5: CYCLE COUNTS & HISTORY ==================== */
  function renderCounts(el) {
    var s = CD.getState();
    var pro = CD.isPro();
    var zones = Array.from(new Set(s.parts.map(function (p) { return String(p.bin || '').split('-')[0]; }).filter(Boolean))).sort();

    var ccParts = s.parts.filter(function (p) {
      if (filters.ccZone && String(p.bin || '').indexOf(filters.ccZone) !== 0) return false;
      return true;
    });

    var varianceRows = ccParts.map(function (p) {
      var phys = cycleInputs[p.id] !== undefined && cycleInputs[p.id] !== '' ? Number(cycleInputs[p.id]) : Number(p.qty);
      if (!isFinite(phys) || phys < 0) phys = Number(p.qty);
      var varQty = phys - Number(p.qty);
      var varCost = varQty * (Number(p.unitCost) || 0);
      return { id: p.id, sku: p.sku, desc: p.desc, bin: p.bin, sysQty: Number(p.qty), physQty: phys, varQty: varQty, varCost: varCost };
    });
    var changedCount = varianceRows.filter(function (r) { return r.varQty !== 0; }).length;
    var netVarCost = varianceRows.reduce(function (sum, r) { return sum + r.varCost; }, 0);

    var txQ = filters.txQ.toLowerCase();
    var txList = s.transactions.filter(function (t) {
      if (filters.txType && t.type !== filters.txType) return false;
      if (txQ && !(String(t.sku).toLowerCase().indexOf(txQ) !== -1 || String(t.actor || '').toLowerCase().indexOf(txQ) !== -1 || String(t.target || '').toLowerCase().indexOf(txQ) !== -1 || String(t.note || '').toLowerCase().indexOf(txQ) !== -1)) return false;
      return true;
    });

    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>Cycle Counts &amp; Transaction History</h1><p>Enter physical bin counts, review qty and dollar variance, apply adjustments, and audit every movement.</p></div>' +
      '</div>' +

      '<section class="panel" style="margin-bottom:20px">' +
        '<div class="panel-head">' +
          '<h2>Cycle Count Worksheet (' + changedCount + ' variances · Net ' + (netVarCost >= 0 ? '+' : '-') + CD.money(Math.abs(netVarCost)) + ')</h2>' +
          '<div class="view-actions">' +
            '<select class="select" id="cc-zone"><option value="">All Zones</option>' +
              zones.map(function (z) { return '<option value="' + CD.esc(z) + '"' + (filters.ccZone === z ? ' selected' : '') + '>' + CD.esc(z) + '</option>'; }).join('') +
            '</select>' +
            '<button type="button" class="btn btn-xs" id="cc-export-csv">Variance CSV' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
            '<button type="button" class="btn btn-xs" id="cc-export-pdf">Variance PDF' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
            '<button type="button" class="btn btn-primary btn-xs" id="cc-apply-btn"' + (changedCount ? '' : ' disabled') + '>Apply ' + changedCount + ' Adjustments</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>SKU / Description</th><th>Bin</th><th>System Qty</th><th>Physical Count</th><th>Variance</th><th>Var $</th></tr></thead><tbody>' +
          varianceRows.map(function (r) {
            var vClass = r.varQty === 0 ? 'pill-neutral' : (r.varQty < 0 ? 'pill-danger' : 'pill-ok');
            return '<tr>' +
              '<td><strong class="mono">' + CD.esc(r.sku) + '</strong><div style="font-size:.79rem;color:var(--muted)">' + CD.esc(r.desc) + '</div></td>' +
              '<td class="mono">' + CD.esc(r.bin || '—') + '</td>' +
              '<td>' + r.sysQty + '</td>' +
              '<td><input type="number" min="0" step="any" class="input" style="width:82px;padding:5px 8px" data-cc-id="' + CD.esc(r.id) + '" aria-label="Physical count for ' + CD.esc(r.sku) + '" value="' + r.physQty + '"></td>' +
              '<td><span class="pill ' + vClass + '">' + (r.varQty > 0 ? '+' : '') + r.varQty + '</span></td>' +
              '<td>' + (r.varCost >= 0 ? '+' : '-') + CD.money(Math.abs(r.varCost)) + '</td>' +
            '</tr>';
          }).join('') +
        '</tbody></table></div>' +
      '</section>' +

      '<section class="panel">' +
        '<div class="panel-head">' +
          '<h2>Transaction History (' + txList.length + ')</h2>' +
          '<div class="view-actions">' +
            '<input type="search" class="input" id="tx-q" placeholder="Filter SKU, person, WO, PO..." value="' + CD.esc(filters.txQ) + '">' +
            '<select class="select" id="tx-type"><option value="">All Types</option>' +
              ['CHECK_OUT', 'CHECK_IN', 'ISSUE', 'RECEIVE', 'CYCLE_ADJUST', 'IMPORT', 'CALIBRATION'].map(function (t) {
                return '<option value="' + t + '"' + (filters.txType === t ? ' selected' : '') + '>' + t + '</option>';
              }).join('') +
            '</select>' +
            '<button type="button" class="btn btn-xs" id="tx-export-csv">Export CSV' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Type</th><th>SKU</th><th>Qty Δ</th><th>Person</th><th>Machine / PO / WO</th><th>Note</th></tr></thead><tbody>' +
          txList.slice(0, 100).map(function (t) {
            var badge = t.qtyDelta > 0 ? 'pill-ok' : (t.qtyDelta < 0 ? 'pill-warn' : 'pill-neutral');
            return '<tr>' +
              '<td class="mono">' + CD.shortDate(t.at) + '</td>' +
              '<td><span class="pill pill-neutral">' + CD.esc(t.type) + '</span></td>' +
              '<td class="mono"><strong>' + CD.esc(t.sku) + '</strong></td>' +
              '<td><span class="pill ' + badge + '">' + (t.qtyDelta > 0 ? '+' : '') + t.qtyDelta + '</span></td>' +
              '<td>' + CD.esc(t.actor || '—') + '</td>' +
              '<td>' + CD.esc(t.target || '—') + '</td>' +
              '<td style="font-size:.82rem;color:var(--muted)">' + CD.esc(t.note || '') + '</td>' +
            '</tr>';
          }).join('') +
        '</tbody></table></div>' +
      '</section>';

    bindSelect('cc-zone', function (v) { filters.ccZone = v; renderCounts(el); });
    el.querySelectorAll('[data-cc-id]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var v = Number(inp.value);
        if (inp.value !== '' && (!isFinite(v) || v < 0)) {
          CD.showToast('A physical count cannot be negative. The previous value was kept.');
          renderCounts(el);
          return;
        }
        cycleInputs[inp.getAttribute('data-cc-id')] = inp.value;
        renderCounts(el);
      });
    });

    bind('cc-apply-btn', function () {
      var applied = 0;
      varianceRows.forEach(function (r) {
        if (r.varQty !== 0) {
          var part = s.parts.find(function (p) { return p.id === r.id; });
          if (part) {
            part.qty = Math.max(0, Number(r.physQty) || 0);
            part.lastMoved = new Date().toISOString();
            s.transactions.unshift({
              id: CD.uid('TX'), at: new Date().toISOString(), type: 'CYCLE_ADJUST', partId: part.id, sku: part.sku,
              qtyDelta: r.varQty, actor: 'Cycle Count', target: filters.ccZone || 'All Zones', unitCost: part.unitCost,
              note: 'Physical ' + r.physQty + ' vs System ' + r.sysQty
            });
            applied++;
          }
        }
      });
      cycleInputs = {};
      CD.saveState(true);
      renderAll();
      if (CD.saveOk()) CD.showToast('Applied ' + applied + ' cycle count adjustment' + (applied === 1 ? '' : 's') + '.', true);
    });

    bind('cc-export-csv', function () {
      if (!CD.isPro()) { openProModal('Cycle count variance CSV export is a Pro feature.'); return; }
      CD.exportCSV('CribDesk-Cycle-Count-' + new Date().toISOString().slice(0, 10) + '.csv',
        ['SKU', 'Description', 'Bin', 'SystemQty', 'PhysicalQty', 'VarianceQty', 'VarianceCost'],
        varianceRows.map(function (r) { return [r.sku, r.desc, r.bin, r.sysQty, r.physQty, r.varQty, r.varCost.toFixed(2)]; })
      );
      CD.showToast('Cycle count variance CSV exported.');
    });

    bind('cc-export-pdf', function () {
      if (!CD.isPro()) { openProModal('Cycle count variance PDF report is a Pro feature.'); return; }
      window.CRIBDESK_PDF.exportCycleCountPDF(varianceRows, s.settings.shopName);
      CD.showToast('Cycle count variance PDF exported.');
    });

    bindInput('tx-q', function (v) {
      filters.txQ = v;
      var before = document.getElementById('tx-q');
      var caret = before && before.selectionStart != null ? before.selectionStart : v.length;
      renderCounts(el);
      if (CD.labelControls) CD.labelControls(document);
      var i = document.getElementById('tx-q');
      if (i) { i.focus(); try { i.setSelectionRange(caret, caret); } catch (e) {} }
    });
    bindSelect('tx-type', function (v) { filters.txType = v; renderCounts(el); });
    bind('tx-export-csv', function () {
      if (!CD.isPro()) { openProModal('Transaction history CSV export is a Pro feature.'); return; }
      CD.exportCSV('CribDesk-Transactions-' + new Date().toISOString().slice(0, 10) + '.csv',
        ['Date', 'Type', 'SKU', 'QtyDelta', 'Person', 'Target', 'UnitCost', 'Note'],
        txList.map(function (t) { return [t.at, t.type, t.sku, t.qtyDelta, t.actor, t.target, t.unitCost, t.note]; })
      );
      CD.showToast('Transaction history CSV exported.');
    });
  }

  /* ==================== TAB 6: MACHINE BOMs (PFEP) ==================== */
  function renderMachines(el) {
    var s = CD.getState();
    var pro = CD.isPro();
    var maxFree = CFG.FREE_MAX_MACHINES || 3;

    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>Machine BOMs (Plan for Every Part)</h1><p>' +
          (pro ? (s.machines.length + ' machines · Unlimited Pro BOMs') : (s.machines.length + ' / ' + maxFree + ' free machines')) +
          ' — Tie critical spare parts to the exact machines they keep running.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="bom-export-csv">Export BOMs CSV' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="bom-add-machine">+ Add Machine</button>' +
        '</div>' +
      '</div>' +

      (s.machines.length === 0
        ? '<div class="panel empty-state"><h3>No machines added yet</h3><p>Add a press, CNC mill, weld cell, or conveyor and link its critical spare parts.</p></div>'
        : '<div style="display:grid;gap:16px">' +
          s.machines.map(function (m) {
            var bomRows = (m.bom || []).map(function (link) {
              var p = s.parts.find(function (x) { return x.id === link.partId; });
              return { link: link, part: p };
            }).filter(function (x) { return !!x.part; });
            var atRisk = bomRows.filter(function (x) { return Number(x.part.qty) <= Number(x.part.min); }).length;

            return '<section class="panel">' +
              '<div class="panel-head">' +
                '<div>' +
                  '<h2 style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
                    '<span class="mono">' + CD.esc(m.code) + '</span> ' + CD.esc(m.name) +
                    ' <span class="pill pill-crit-' + CD.esc(m.criticality) + '">Crit ' + CD.esc(m.criticality) + '</span>' +
                    (atRisk ? ' <span class="pill pill-danger">' + atRisk + ' Spare' + (atRisk > 1 ? 's' : '') + ' Low/Out</span>' : ' <span class="pill pill-ok">Spares Stocked</span>') +
                  '</h2>' +
                  '<p style="font-size:.83rem;color:var(--muted);margin-top:3px">' + CD.esc(m.dept || '') + (m.notes ? ' · ' + CD.esc(m.notes) : '') + '</p>' +
                '</div>' +
                '<div class="view-actions">' +
                  '<button type="button" class="btn btn-xs btn-teal" data-link-bom="' + CD.esc(m.id) + '">+ Link Spare Part</button>' +
                  '<button type="button" class="btn btn-xs" data-del-machine="' + CD.esc(m.id) + '">Delete</button>' +
                '</div>' +
              '</div>' +
              (bomRows.length === 0
                ? '<p style="font-size:.88rem;color:var(--muted)">No spare parts linked to this machine yet.</p>'
                : '<div class="table-wrap"><table class="data-table"><thead><tr><th>SKU</th><th>Spare Part</th><th>Bin</th><th>Qty / Machine</th><th>Crib QOH</th><th>Notes</th><th></th></tr></thead><tbody>' +
                  bomRows.map(function (r) {
                    var qClass = r.part.qty <= 0 ? 'pill-danger' : (r.part.qty <= r.part.min ? 'pill-warn' : 'pill-ok');
                    return '<tr>' +
                      '<td class="mono"><strong>' + CD.esc(r.part.sku) + '</strong></td>' +
                      '<td>' + CD.esc(r.part.desc) + '</td>' +
                      '<td class="mono">' + CD.esc(r.part.bin || '—') + '</td>' +
                      '<td>' + r.link.qtyPerMachine + '</td>' +
                      '<td><span class="pill ' + qClass + '">' + r.part.qty + ' (min ' + r.part.min + ')</span></td>' +
                      '<td style="font-size:.82rem;color:var(--muted)">' + CD.esc(r.link.note || '') + '</td>' +
                      '<td><button type="button" class="btn btn-xs" data-unlink-bom="' + CD.esc(m.id + '|' + r.part.id) + '">Remove</button></td>' +
                    '</tr>';
                  }).join('') +
                  '</tbody></table></div>') +
            '</section>';
          }).join('') +
          '</div>');

    bind('bom-add-machine', function () {
      if (!CD.isPro() && s.machines.length >= maxFree) {
        openProModal('Free tier includes up to ' + maxFree + ' machine BOMs. Upgrade to Pro for unlimited machines & PFEP export.');
        return;
      }
      openMachineModal();
    });

    bind('bom-export-csv', function () {
      if (!CD.isPro()) { openProModal('Machine BOM CSV export is a Pro feature.'); return; }
      var rows = [];
      s.machines.forEach(function (m) {
        (m.bom || []).forEach(function (b) {
          var p = s.parts.find(function (x) { return x.id === b.partId; });
          if (p) rows.push([m.code, m.name, m.dept, m.criticality, p.sku, p.desc, p.bin, b.qtyPerMachine, p.qty, p.min, b.note]);
        });
      });
      CD.exportCSV('CribDesk-Machine-BOMs-' + new Date().toISOString().slice(0, 10) + '.csv',
        ['MachineCode', 'MachineName', 'Department', 'Criticality', 'PartSKU', 'PartDescription', 'Bin', 'QtyPerMachine', 'CribQOH', 'Min', 'Note'],
        rows
      );
      CD.showToast('Machine BOMs CSV exported.');
    });

    el.querySelectorAll('[data-link-bom]').forEach(function (b) {
      b.addEventListener('click', function () { openLinkBomModal(b.getAttribute('data-link-bom')); });
    });
    el.querySelectorAll('[data-del-machine]').forEach(function (b) {
      b.addEventListener('click', function () {
        var mid = b.getAttribute('data-del-machine');
        s.machines = s.machines.filter(function (m) { return m.id !== mid; });
        CD.saveState(true);
        renderAll();
        savedToast('Machine removed.', true);
      });
    });
    el.querySelectorAll('[data-unlink-bom]').forEach(function (b) {
      b.addEventListener('click', function () {
        var pair = b.getAttribute('data-unlink-bom').split('|');
        var m = s.machines.find(function (x) { return x.id === pair[0]; });
        if (m) m.bom = (m.bom || []).filter(function (x) { return x.partId !== pair[1]; });
        CD.saveState(true);
        renderAll();
      });
    });
  }

  /* ==================== TAB: CALIBRATION ==================== */
  function renderCalibration(el) {
    var s = CD.getState();
    var pro = CD.isPro();
    var rows = calRows(s);
    var attn = rows.filter(calNeedsAttention);
    var over = rows.filter(function (p) { return calStatus(p) === 'overdue' || calStatus(p) === 'nodate'; }).length;
    var out = rows.filter(function (p) { return calStatus(p) === 'out'; }).length;
    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>Calibration Due Report</h1><p>Gages and tools that require calibration, sorted with overdue and soonest due first. Due means within the next 30 days. Mark a tool that requires calibration on its Edit form in Parts &amp; Tools.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="cal-export-csv">Export CSV' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
          '<button type="button" class="btn btn-sm" id="cal-export-pdf">Export PDF' + (pro ? '' : '<span class="pro-chip">PRO</span>') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">Tracked Tools</div><div class="kpi-value">' + rows.length + '</div><div class="kpi-sub">Flagged requires calibration</div></div>' +
        '<div class="kpi-card ' + (over ? 'danger' : 'ok') + '"><div class="kpi-label">Overdue</div><div class="kpi-value">' + over + '</div><div class="kpi-sub">Past due or no date recorded</div></div>' +
        '<div class="kpi-card ' + (attn.length - over ? 'warn' : '') + '"><div class="kpi-label">Due Within 30 Days</div><div class="kpi-value">' + (attn.length - over) + '</div><div class="kpi-sub">Schedule calibration soon</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Out for Calibration</div><div class="kpi-value">' + out + '</div><div class="kpi-sub">Check-out blocked until back</div></div>' +
      '</div>' +
      '<section class="panel">' +
        '<div class="panel-head"><h2>Calibration List</h2><span style="font-size:.8rem;color:var(--muted)">' + (pro ? 'CSV and PDF export included with Pro' : 'Free: view the list here. CSV and PDF export are Pro.') + '</span></div>' +
        (rows.length === 0
          ? '<div class="empty-state"><h3>No tools are flagged for calibration</h3><p>Open Parts &amp; Tools, click Edit on a gage or tool, and check "Requires calibration".</p></div>'
          : '<div class="table-wrap"><table class="data-table"><thead><tr><th>Tool</th><th>Bin</th><th>Last Calibrated</th><th>Interval</th><th>Next Due</th><th>Status</th><th>Cert / Reference</th><th>Actions</th></tr></thead><tbody>' +
            rows.map(function (p) {
              return '<tr>' +
                '<td><strong class="mono">' + CD.esc(p.sku) + '</strong><div style="font-size:.8rem;color:var(--muted)">' + CD.esc(p.desc) + '</div></td>' +
                '<td class="mono">' + CD.esc(p.bin || '—') + '</td>' +
                '<td>' + CD.esc(p.calLastDate || '—') + '</td>' +
                '<td>' + CD.esc(p.calIntervalDays ? p.calIntervalDays + ' d' : '—') + '</td>' +
                '<td class="mono">' + CD.esc(calNextDue(p) || '—') + '</td>' +
                '<td>' + calPill(p) + '</td>' +
                '<td style="font-size:.82rem">' + CD.esc(p.calCertNote || '—') + '</td>' +
                '<td style="white-space:nowrap">' +
                  '<button type="button" class="btn btn-xs btn-teal" data-cal-done="' + CD.esc(p.id) + '">Mark Calibrated</button> ' +
                  (p.calOut
                    ? '<button type="button" class="btn btn-xs" data-cal-back="' + CD.esc(p.id) + '">Mark Back</button> '
                    : '<button type="button" class="btn btn-xs" data-cal-send="' + CD.esc(p.id) + '">Send Out</button> ') +
                  '<button type="button" class="btn btn-xs" data-edit-part="' + CD.esc(p.id) + '">Edit</button>' +
                '</td>' +
              '</tr>';
            }).join('') +
            '</tbody></table></div>') +
      '</section>';

    function logTx(p, note) {
      s.transactions.unshift({ id: CD.uid('TX'), at: new Date().toISOString(), type: 'CALIBRATION', partId: p.id, sku: p.sku, qtyDelta: 0, actor: 'Crib', target: 'Calibration', unitCost: 0, note: note });
    }
    el.querySelectorAll('[data-cal-done]').forEach(function (b) {
      b.addEventListener('click', function () { openCalibratedModal(b.getAttribute('data-cal-done')); });
    });
    el.querySelectorAll('[data-cal-send]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = s.parts.find(function (x) { return x.id === b.getAttribute('data-cal-send'); });
        if (!p) return;
        var open = s.checkouts.some(function (c) { return c.partId === p.id && !c.returnedAt; });
        p.calOut = true;
        logTx(p, 'Sent out for calibration');
        CD.saveState(true);
        renderAll();
        savedToast(p.sku + ' marked out for calibration. Check-out is blocked until it is marked back.' + (open ? ' Note: it is currently checked out; check it in when it returns.' : ''));
      });
    });
    el.querySelectorAll('[data-cal-back]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = s.parts.find(function (x) { return x.id === b.getAttribute('data-cal-back'); });
        if (!p) return;
        p.calOut = false;
        logTx(p, 'Back from calibration');
        CD.saveState(true);
        renderAll();
        savedToast(p.sku + ' marked back from calibration. Use Mark Calibrated to record the new calibration date.');
      });
    });
    el.querySelectorAll('[data-edit-part]').forEach(function (b) {
      b.addEventListener('click', function () { openPartModal(b.getAttribute('data-edit-part')); });
    });
    function exportRows() {
      return rows.map(function (p) { return [p.sku, p.desc, p.bin || '', p.calLastDate || '', p.calIntervalDays || '', calNextDue(p) || '', calStatusLabel(p), p.calCertNote || '']; });
    }
    bind('cal-export-csv', function () {
      if (!CD.isPro()) { openProModal('Calibration Due CSV export is a Pro feature. The list itself is free to view.'); return; }
      CD.exportCSV('CribDesk-Calibration-Due-' + todayDay() + '.csv',
        ['SKU', 'Description', 'Bin', 'LastCalibrated', 'IntervalDays', 'NextDue', 'Status', 'CertReference'], exportRows());
      CD.showToast('Calibration Due CSV exported.');
    });
    bind('cal-export-pdf', function () {
      if (!CD.isPro()) { openProModal('Calibration Due PDF report is a Pro feature. The list itself is free to view.'); return; }
      window.CRIBDESK_PDF.exportCalibrationPDF(rows.map(function (p) {
        return { sku: p.sku, desc: p.desc, bin: p.bin, last: p.calLastDate || '', interval: p.calIntervalDays || '', due: calNextDue(p) || '', status: calStatusLabel(p), cert: p.calCertNote || '' };
      }), s.settings.shopName);
      CD.showToast('Calibration Due PDF exported.');
    });
  }

  function openCalibratedModal(partId) {
    var s = CD.getState();
    var p = s.parts.find(function (x) { return x.id === partId; });
    if (!p) return;
    CD.openModal('Record Calibration — ' + p.sku,
      '<form id="cal-done-form" class="form-grid">' +
        '<div class="form-field"><label for="cal-done-date">Calibration date</label><input type="date" class="input" id="cal-done-date" value="' + todayDay() + '" required></div>' +
        '<div class="form-field"><label for="cal-done-int">Interval (days)</label><input type="number" min="1" step="1" class="input" id="cal-done-int" value="' + CD.esc(p.calIntervalDays || 365) + '" required></div>' +
        '<div class="form-field full"><label for="cal-done-cert">Certificate / reference note</label><input class="input" id="cal-done-cert" value="' + CD.esc(p.calCertNote || '') + '"></div>' +
        (p.calOut ? '<div class="form-field full"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cal-done-back" checked> Mark back from calibration (allows check-out again)</label></div>' : '') +
      '</form>',
      '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" form="cal-done-form" class="btn btn-primary">Save Calibration</button>'
    );
    bind('m-cancel', CD.closeModal);
    var f = document.getElementById('cal-done-form');
    if (f) f.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = val('cal-done-date').slice(0, 10);
      var iv = Math.round(Number(val('cal-done-int')) || 0);
      if (!d || iv <= 0) { CD.showToast('Enter the calibration date and an interval in days.'); return; }
      if (d > todayDay()) { CD.showToast('The calibration date cannot be in the future.'); return; }
      p.requiresCal = true;
      p.calLastDate = d;
      p.calIntervalDays = iv;
      p.calCertNote = val('cal-done-cert').trim();
      var back = document.getElementById('cal-done-back');
      if (back && back.checked) p.calOut = false;
      s.transactions.unshift({ id: CD.uid('TX'), at: new Date().toISOString(), type: 'CALIBRATION', partId: p.id, sku: p.sku, qtyDelta: 0, actor: 'Crib', target: 'Calibration', unitCost: 0, note: 'Calibrated ' + d + ', next due ' + calNextDue(p) });
      CD.saveState(true);
      CD.closeModal();
      renderAll();
      savedToast(p.sku + ' calibrated. Next due ' + calNextDue(p) + '.');
    });
  }

  /* ==================== TAB 7: QR BIN LABELS & SCANNER ==================== */
  function renderLabels(el) {
    var s = CD.getState();
    var pro = CD.isPro();
    var maxFree = CFG.FREE_MAX_LABELS || 4;
    var zones = Array.from(new Set(s.parts.map(function (p) { return String(p.bin || '').split('-')[0]; }).filter(Boolean))).sort();

    var filtered = s.parts.filter(function (p) {
      if (filters.labelZone && String(p.bin || '').indexOf(filters.labelZone) !== 0) return false;
      return true;
    });
    var visible = pro ? filtered : filtered.slice(0, maxFree);
    var capped = !pro && filtered.length > maxFree;
    var baseUrl = CFG.APP_URL || (window.location.origin + window.location.pathname);

    el.innerHTML =
      '<div class="view-head">' +
        '<div><h1>QR Bin Labels &amp; Scanner</h1><p>Scan any bin QR code with your phone camera or manual lookup, and print scannable bin labels.</p></div>' +
        '<div class="view-actions">' +
          '<select class="select" id="lbl-zone"><option value="">All Zones</option>' +
            zones.map(function (z) { return '<option value="' + CD.esc(z) + '"' + (filters.labelZone === z ? ' selected' : '') + '>' + CD.esc(z) + '</option>'; }).join('') +
          '</select>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-print-labels">Print Label Sheet (' + visible.length + ')</button>' +
        '</div>' +
      '</div>' +

      '<div class="scanner-box">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
          '<div><strong>Scan Bin QR or Quick Lookup</strong><div style="font-size:.82rem;color:var(--muted)">Scanning a label opens that part immediately for check-out, issue, or receiving.</div></div>' +
          '<div class="view-actions">' +
            '<input type="search" class="input" id="manual-scan-input" placeholder="Type/scan SKU or Bin (e.g. EM-500-4F-CRB)..." style="min-width:240px">' +
            '<button type="button" class="btn btn-dark btn-sm" id="btn-manual-lookup">Open Part</button>' +
            '<button type="button" class="btn btn-teal btn-sm" id="btn-start-cam">Start Camera Scanner</button>' +
            '<button type="button" class="btn btn-xs hidden" id="btn-stop-cam">Stop Camera</button>' +
          '</div>' +
        '</div>' +
        '<div id="scan-status" style="font-size:.82rem;color:var(--muted);margin-top:8px"></div>' +
        '<video id="scanner-video" class="scanner-video hidden" playsinline muted></video>' +
      '</div>' +

      (capped
        ? '<div class="banner banner-warn"><div><strong>Free Preview:</strong> Showing ' + maxFree + ' of ' + filtered.length + ' bin labels. Upgrade to Pro for unlimited printable QR bin label sheets.</div><button type="button" class="btn btn-primary btn-sm" id="lbl-upgrade-btn">Upgrade to Pro</button></div>'
        : '') +

      '<div id="print-labels-area" class="label-grid">' +
        visible.map(function (p) {
          var qrUrl = baseUrl + '?part=' + encodeURIComponent(p.sku);
          return '<div class="bin-label-card">' +
            '<div class="bin-label-qr">' + CD.makeQrSvg(qrUrl) + '</div>' +
            '<div class="bin-label-info">' +
              '<div class="bin-label-loc">' + CD.esc(p.bin || 'NO BIN') + '</div>' +
              '<div class="bin-label-sku">' + CD.esc(p.sku) + '</div>' +
              '<div class="bin-label-desc">' + CD.esc(p.desc) + '</div>' +
              '<div class="bin-label-meta">Min ' + p.min + ' · Max ' + p.max + ' · Crit ' + CD.esc(p.criticality) + '</div>' +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>';

    bindSelect('lbl-zone', function (v) { filters.labelZone = v; renderLabels(el); });
    bind('btn-print-labels', function () { window.print(); });
    bind('lbl-upgrade-btn', function () { openProModal('Unlimited printable QR bin label sheets are included in CribDesk Pro.'); });
    bind('btn-manual-lookup', function () { lookupPartByCode(val('manual-scan-input')); });
    var msInp = document.getElementById('manual-scan-input');
    if (msInp) msInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); lookupPartByCode(msInp.value); } });
    bind('btn-start-cam', startScanner);
    bind('btn-stop-cam', stopScanner);
  }

  function lookupPartByCode(raw) {
    var q = String(raw || '').trim();
    if (!q) return;
    // Extract ?part= if a full QR URL was scanned
    var match = q.match(/[?&]part=([^&]+)/i);
    if (match) q = decodeURIComponent(match[1]);
    var lower = q.toLowerCase();
    var s = CD.getState();
    var found = s.parts.find(function (p) {
      return String(p.sku).toLowerCase() === lower || String(p.bin || '').toLowerCase() === lower || String(p.mpn || '').toLowerCase() === lower;
    }) || s.parts.find(function (p) {
      return String(p.sku).toLowerCase().indexOf(lower) !== -1 || String(p.desc).toLowerCase().indexOf(lower) !== -1;
    });
    if (found) {
      stopScanner();
      openPartDetailModal(found.id);
    } else {
      CD.showToast('No part matched "' + q + '".');
    }
  }

  async function startScanner() {
    var status = document.getElementById('scan-status');
    var video = document.getElementById('scanner-video');
    var stopBtn = document.getElementById('btn-stop-cam');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (status) status.textContent = 'Camera access is not available in this browser — use the Manual SKU/Bin lookup above.';
      return;
    }
    if (!('BarcodeDetector' in window)) {
      if (status) status.textContent = 'Live BarcodeDetector is not supported on this desktop browser — scan with your phone camera app (opens ?part= automatically) or use Manual Lookup above.';
      return;
    }
    try {
      scannerStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (video) {
        video.srcObject = scannerStream;
        video.classList.remove('hidden');
        await video.play();
      }
      if (stopBtn) stopBtn.classList.remove('hidden');
      if (status) status.textContent = 'Point camera at a CribDesk bin QR code or barcode...';
      var detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13'] });
      async function tick() {
        if (!scannerStream || !video) return;
        try {
          var codes = await detector.detect(video);
          if (codes && codes.length) {
            lookupPartByCode(codes[0].rawValue);
            return;
          }
        } catch (e) {}
        scannerRaf = requestAnimationFrame(tick);
      }
      scannerRaf = requestAnimationFrame(tick);
    } catch (e) {
      if (status) status.textContent = 'Camera permission denied or unavailable — use Manual Lookup above.';
    }
  }

  function stopScanner() {
    if (scannerRaf) { cancelAnimationFrame(scannerRaf); scannerRaf = null; }
    if (scannerStream) {
      scannerStream.getTracks().forEach(function (t) { t.stop(); });
      scannerStream = null;
    }
    var video = document.getElementById('scanner-video');
    var stopBtn = document.getElementById('btn-stop-cam');
    if (video) { video.srcObject = null; video.classList.add('hidden'); }
    if (stopBtn) stopBtn.classList.add('hidden');
  }

  /* ==================== MODALS ==================== */
  function openPartModal(partId) {
    var s = CD.getState();
    var p = partId ? s.parts.find(function (x) { return x.id === partId; }) : null;
    var isEdit = !!p;
    p = p || { sku: '', desc: '', category: CATEGORIES[0], type: 'consumable', mfg: '', mpn: '', bin: '', qty: 0, min: 2, max: 10, unitCost: 0, criticality: 'B', vendor: '', leadDays: 3, notes: '' };

    CD.openModal(isEdit ? ('Edit ' + p.sku) : 'Add Part or Tool',
      '<form id="modal-part-form" class="form-grid">' +
        '<div class="form-field"><label>Part Number (SKU) *</label><input class="input mono" id="p-sku" required value="' + CD.esc(p.sku) + '" placeholder="e.g. BRG-6205-2RS"></div>' +
        '<div class="form-field"><label>Bin Location (Zone-Aisle-Shelf-Bin)</label><input class="input mono" id="p-bin" value="' + CD.esc(p.bin) + '" placeholder="e.g. Z1-A02-S1-B02"></div>' +
        '<div class="form-field full"><label>Description *</label><input class="input" id="p-desc" required value="' + CD.esc(p.desc) + '" placeholder="e.g. 6205-2RS Sealed Ball Bearing"></div>' +
        '<div class="form-field"><label>Category</label><select class="select" id="p-cat">' + CATEGORIES.map(function (c) { return '<option value="' + CD.esc(c) + '"' + (p.category === c ? ' selected' : '') + '>' + CD.esc(c) + '</option>'; }).join('') + '</select></div>' +
        '<div class="form-field"><label>Item Type</label><select class="select" id="p-type"><option value="consumable"' + (p.type !== 'tool' ? ' selected' : '') + '>Consumable / Spare Part</option><option value="tool"' + (p.type === 'tool' ? ' selected' : '') + '>Reusable Tool (Check-Out)</option></select></div>' +
        '<div class="form-field"><label>Manufacturer</label><input class="input" id="p-mfg" value="' + CD.esc(p.mfg) + '" placeholder="e.g. Ridgeway Bearings"></div>' +
        '<div class="form-field"><label>Manufacturer Part # (MPN)</label><input class="input mono" id="p-mpn" value="' + CD.esc(p.mpn) + '"></div>' +
        '<div class="form-field"><label>Quantity on Hand</label><input type="number" min="0" step="any" class="input" id="p-qty" value="' + p.qty + '"></div>' +
        '<div class="form-field"><label>Unit Cost ($)</label><input type="number" min="0" step="0.01" class="input" id="p-cost" value="' + p.unitCost + '"></div>' +
        '<div class="form-field"><label>Min (Reorder Point)</label><input type="number" min="0" step="any" class="input" id="p-min" value="' + p.min + '"></div>' +
        '<div class="form-field"><label>Max (Order-Up-To)</label><input type="number" min="0" step="any" class="input" id="p-max" value="' + p.max + '"></div>' +
        '<div class="form-field"><label>Criticality</label><select class="select" id="p-crit"><option value="A"' + (p.criticality === 'A' ? ' selected' : '') + '>A — Critical (Line Stop)</option><option value="B"' + (p.criticality === 'B' ? ' selected' : '') + '>B — Important</option><option value="C"' + (p.criticality === 'C' ? ' selected' : '') + '>C — Standard</option></select></div>' +
        '<div class="form-field"><label>Preferred Vendor</label><input class="input" id="p-vendor" value="' + CD.esc(p.vendor) + '" placeholder="e.g. Northbridge Tooling Co."></div>' +
        '<div class="form-field full"><label>Notes</label><input class="input" id="p-notes" value="' + CD.esc(p.notes) + '"></div>' +
        '<div class="form-field full" style="border-top:1px solid var(--border);padding-top:10px"><label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="p-cal-req"' + (p.requiresCal ? ' checked' : '') + '> Requires calibration (gages, torque wrenches, meters)</label></div>' +
        '<div class="form-field"><label for="p-cal-last">Last calibrated</label><input type="date" class="input" id="p-cal-last" value="' + CD.esc(p.calLastDate || '') + '"></div>' +
        '<div class="form-field"><label for="p-cal-int">Calibration interval (days)</label><input type="number" min="1" step="1" class="input" id="p-cal-int" value="' + CD.esc(p.calIntervalDays || '') + '" placeholder="e.g. 365"></div>' +
        '<div class="form-field full"><label for="p-cal-cert">Certificate / reference note</label><input class="input" id="p-cal-cert" value="' + CD.esc(p.calCertNote || '') + '" placeholder="e.g. Cert #, calibration lab, sticker number"></div>' +
        '<div class="form-field full"><label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="p-cal-out"' + (p.calOut ? ' checked' : '') + '> Out for calibration (blocks check-out until cleared)</label></div>' +
        '<div class="form-field full" id="p-cal-next" style="font-size:.84rem;color:var(--muted)"></div>' +
      '</form>',
      '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" form="modal-part-form" class="btn btn-primary">' + (isEdit ? 'Save Changes' : 'Add to Catalog') + '</button>'
    );
    bind('m-cancel', CD.closeModal);
    (function () {
      var upd = function () {
        var out = document.getElementById('p-cal-next');
        if (!out) return;
        var last = val('p-cal-last'), iv = Math.round(Number(val('p-cal-int')) || 0);
        var req = document.getElementById('p-cal-req');
        if (!req || !req.checked) { out.textContent = 'Calibration tracking is off for this item.'; return; }
        out.textContent = (last && iv > 0) ? ('Next calibration due: ' + addDaysDay(last, iv)) : 'Enter the last calibrated date and interval to calculate the next due date.';
      };
      ['p-cal-last', 'p-cal-int', 'p-cal-req'].forEach(function (id) {
        var elx = document.getElementById(id);
        if (elx) { elx.addEventListener('input', upd); elx.addEventListener('change', upd); }
      });
      upd();
    })();
    var form = document.getElementById('modal-part-form');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var obj = {
        id: isEdit ? p.id : CD.uid('P'),
        sku: val('p-sku').trim(),
        desc: val('p-desc').trim(),
        category: val('p-cat'),
        type: val('p-type'),
        mfg: val('p-mfg').trim(),
        mpn: val('p-mpn').trim(),
        bin: val('p-bin').trim(),
        qty: Math.max(0, Number(val('p-qty')) || 0),
        min: Math.max(0, Number(val('p-min')) || 0),
        max: Math.max(0, Number(val('p-max')) || 0),
        unitCost: Math.max(0, Number(val('p-cost')) || 0),
        criticality: val('p-crit'),
        vendor: val('p-vendor').trim(),
        leadDays: p.leadDays || 3,
        lastMoved: isEdit ? p.lastMoved : new Date().toISOString(),
        notes: val('p-notes').trim(),
        requiresCal: !!(document.getElementById('p-cal-req') && document.getElementById('p-cal-req').checked),
        calLastDate: val('p-cal-last').slice(0, 10),
        calIntervalDays: Math.max(0, Math.round(Number(val('p-cal-int')) || 0)),
        calCertNote: val('p-cal-cert').trim(),
        calOut: !!(document.getElementById('p-cal-out') && document.getElementById('p-cal-out').checked)
      };
      if (obj.requiresCal && (!obj.calLastDate || obj.calIntervalDays <= 0)) {
        CD.showToast('For a tool that requires calibration, enter the last calibrated date and an interval in days.');
        return;
      }
      var dupSku = s.parts.some(function (x) { return (!isEdit || x.id !== p.id) && String(x.sku).trim().toLowerCase() === obj.sku.toLowerCase(); });
      if (dupSku) {
        CD.showToast('SKU ' + obj.sku + ' is already in the catalog. Use a different SKU, or edit the existing item.');
        var skuEl = document.getElementById('p-sku');
        if (skuEl) skuEl.focus();
        return;
      }
      if (isEdit) {
        var idx = s.parts.findIndex(function (x) { return x.id === p.id; });
        if (idx !== -1) s.parts[idx] = obj;
      } else {
        s.parts.unshift(obj);
      }
      CD.saveState(true);
      CD.closeModal();
      renderAll();
      savedToast((isEdit ? 'Updated ' : 'Added ') + obj.sku + '.');
    });
  }

  function openPartDetailModal(partId) {
    var s = CD.getState();
    var p = s.parts.find(function (x) { return x.id === partId; });
    if (!p) return;
    var baseUrl = CFG.APP_URL || (window.location.origin + window.location.pathname);
    var qrSvg = CD.makeQrSvg(baseUrl + '?part=' + encodeURIComponent(p.sku));
    var linkedMachines = s.machines.filter(function (m) { return (m.bom || []).some(function (b) { return b.partId === p.id; }); });

    CD.openModal(p.sku + ' — ' + p.desc,
      '<div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-bottom:16px">' +
        '<div style="width:110px;height:110px;border:1px solid var(--border);border-radius:8px;padding:6px;background:#fff;flex-shrink:0">' + qrSvg + '</div>' +
        '<div style="flex:1;min-width:200px">' +
          '<div style="margin-bottom:8px"><span class="bin-label-loc">' + CD.esc(p.bin || 'NO BIN') + '</span> <span class="pill pill-crit-' + CD.esc(p.criticality) + '">Crit ' + CD.esc(p.criticality) + '</span></div>' +
          '<p style="font-size:.9rem;margin-bottom:6px"><strong>QOH:</strong> ' + p.qty + ' &nbsp;|&nbsp; <strong>Min/Max:</strong> ' + p.min + ' / ' + p.max + ' &nbsp;|&nbsp; <strong>Unit Cost:</strong> ' + CD.money(p.unitCost) + '</p>' +
          '<p style="font-size:.86rem;color:var(--muted)"><strong>Mfg / MPN:</strong> ' + CD.esc((p.mfg || '—') + ' / ' + (p.mpn || '—')) + '<br><strong>Vendor:</strong> ' + CD.esc(p.vendor || '—') + '</p>' +
          (p.requiresCal ? '<p style="font-size:.86rem;margin-top:6px"><strong>Calibration:</strong> ' + calPill(p) + '<br>Last calibrated: ' + CD.esc(p.calLastDate || '—') + ' · Interval: ' + CD.esc(p.calIntervalDays || '—') + ' days · Next due: ' + CD.esc(calNextDue(p) || '—') + (p.calCertNote ? '<br>Cert / reference: ' + CD.esc(p.calCertNote) : '') + '</p>' : '') +
          (linkedMachines.length ? '<p style="font-size:.84rem;margin-top:6px"><strong>Used on Machines:</strong> ' + linkedMachines.map(function (m) { return '<span class="pill pill-teal">' + CD.esc(m.code) + '</span>'; }).join(' ') + '</p>' : '') +
        '</div>' +
      '</div>' +
      (p.notes ? '<p style="font-size:.88rem;background:var(--surface-alt);padding:10px 12px;border-radius:8px;margin-bottom:12px">' + CD.esc(p.notes) + '</p>' : ''),
      '<button type="button" class="btn btn-sm" id="pd-edit">Edit Part</button>' +
      '<button type="button" class="btn btn-sm btn-teal" id="pd-go-rcv">Receive Stock</button>' +
      '<button type="button" class="btn btn-sm btn-primary" id="pd-go-co">' + (p.type === 'tool' ? 'Check Out Tool' : 'Issue Part') + '</button>'
    );
    bind('pd-edit', function () { CD.closeModal(); openPartModal(p.id); });
    bind('pd-go-rcv', function () { CD.closeModal(); activeTab = 'reorder'; renderAll(); var sel = document.getElementById('rcv-part'); if (sel) sel.value = p.id; });
    bind('pd-go-co', function () { CD.closeModal(); activeTab = 'checkout'; renderAll(); var sel = document.getElementById(p.type === 'tool' ? 'co-part' : 'is-part'); if (sel) sel.value = p.id; });
  }

  function openCheckInModal(coId) {
    var s = CD.getState();
    var co = s.checkouts.find(function (c) { return c.id === coId; });
    if (!co) return;
    CD.openModal('Check In Tool — ' + co.sku,
      '<p style="margin-bottom:12px;font-size:.92rem">Returning <strong>' + co.qty + ' × ' + CD.esc(co.desc) + '</strong> from <strong>' + CD.esc(co.employee) + '</strong>.</p>' +
      '<div class="form-grid">' +
        '<div class="form-field full"><label>Return Condition</label><select class="select" id="ci-cond"><option value="Good">Good — Ready for Next Use</option><option value="Needs Calibration">Needs Calibration / Inspection</option><option value="Damaged">Damaged — Out of Service</option></select></div>' +
        '<div class="form-field full"><label>Return Notes</label><input class="input" id="ci-note" placeholder="Optional note"></div>' +
      '</div>',
      '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="button" class="btn btn-teal" id="ci-confirm">Confirm Check-In</button>'
    );
    bind('m-cancel', CD.closeModal);
    bind('ci-confirm', function () {
      var cond = val('ci-cond'), note = val('ci-note');
      co.returnedAt = new Date().toISOString();
      co.condition = cond;
      var part = s.parts.find(function (p) { return p.id === co.partId; });
      if (part && cond !== 'Damaged') {
        part.qty = (Number(part.qty) || 0) + Number(co.qty);
        part.lastMoved = co.returnedAt;
      }
      s.transactions.unshift({
        id: CD.uid('TX'), at: co.returnedAt, type: 'CHECK_IN', partId: co.partId, sku: co.sku,
        qtyDelta: cond === 'Damaged' ? 0 : Number(co.qty), actor: co.employee, target: co.target,
        unitCost: part ? part.unitCost : 0, note: 'Returned (' + cond + ')' + (note ? ' — ' + note : '')
      });
      CD.saveState(true);
      CD.closeModal();
      renderAll();
      savedToast('Checked in ' + co.sku + ' (' + cond + ').');
    });
  }

  function openMachineModal() {
    var s = CD.getState();
    CD.openModal('Add Machine / Asset',
      '<form id="form-machine" class="form-grid">' +
        '<div class="form-field"><label>Asset / Machine Code *</label><input class="input mono" id="m-code" required placeholder="e.g. CNC-02"></div>' +
        '<div class="form-field"><label>Criticality</label><select class="select" id="m-crit"><option value="A">A — Critical</option><option value="B" selected>B — Important</option><option value="C">C — Standard</option></select></div>' +
        '<div class="form-field full"><label>Machine Name *</label><input class="input" id="m-name" required placeholder="e.g. 5-Axis Horizontal Machining Center"></div>' +
        '<div class="form-field full"><label>Department / Line</label><input class="input" id="m-dept" placeholder="e.g. Machining Cell B"></div>' +
        '<div class="form-field full"><label>Notes</label><input class="input" id="m-notes" placeholder="Optional PM or downtime cost notes"></div>' +
      '</form>',
      '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" form="form-machine" class="btn btn-primary">Add Machine</button>'
    );
    bind('m-cancel', CD.closeModal);
    var form = document.getElementById('form-machine');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      s.machines.push({
        id: CD.uid('M'), code: val('m-code').trim(), name: val('m-name').trim(),
        dept: val('m-dept').trim(), criticality: val('m-crit'), notes: val('m-notes').trim(), bom: []
      });
      CD.saveState(true);
      CD.closeModal();
      renderAll();
      savedToast('Added machine ' + val('m-code').trim() + '.');
    });
  }

  function openLinkBomModal(machineId) {
    var s = CD.getState();
    var m = s.machines.find(function (x) { return x.id === machineId; });
    if (!m) return;
    CD.openModal('Link Spare Part to ' + m.code,
      '<form id="form-link-bom" class="form-grid">' +
        '<div class="form-field full"><label>Spare Part / Tool</label><select class="select" id="lb-part" required>' +
          s.parts.map(function (p) { return '<option value="' + CD.esc(p.id) + '">' + CD.esc(p.sku + ' — ' + p.desc + ' (' + p.bin + ')') + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="form-field"><label>Qty Required per Machine</label><input type="number" min="1" value="1" class="input" step="any" id="lb-qty" required></div>' +
        '<div class="form-field"><label>Replacement / PFEP Note</label><input class="input" id="lb-note" placeholder="e.g. Replace in matched pairs"></div>' +
      '</form>',
      '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="submit" form="form-link-bom" class="btn btn-teal">Link to BOM</button>'
    );
    bind('m-cancel', CD.closeModal);
    var form = document.getElementById('form-link-bom');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pid = val('lb-part');
      m.bom = (m.bom || []).filter(function (b) { return b.partId !== pid; });
      m.bom.push({ partId: pid, qtyPerMachine: Math.max(1, Number(val('lb-qty')) || 1), note: val('lb-note').trim() });
      CD.saveState(true);
      CD.closeModal();
      renderAll();
      savedToast('Linked spare part to ' + m.code + '.');
    });
  }

  function openCsvImportModal() {
    var s = CD.getState();
    var maxFree = CFG.FREE_MAX_PARTS || 50;
    CD.openModal('Import Parts from CSV Spreadsheet',
      '<p style="font-size:.88rem;color:var(--ink-2);margin-bottom:10px">Upload a <code>.csv</code> file or paste rows below. Expected header columns (order flexible): <code class="mono">SKU, Description, Category, Type, Manufacturer, MPN, Bin, Qty, Min, Max, UnitCost, Criticality, Vendor</code>.</p>' +
      '<div class="form-field" style="margin-bottom:10px"><label>Choose CSV File</label><input type="file" accept=".csv,text/csv" id="csv-file-inp" class="input"></div>' +
      '<div class="form-field"><label>Or Paste CSV Text</label><textarea id="csv-paste" class="textarea mono" rows="6" placeholder="SKU,Description,Bin,Qty,Min,Max,UnitCost,Criticality,Vendor&#10;BRG-6204-2RS,6204 Sealed Bearing,Z1-A02-S1-B05,8,4,12,14.50,A,Lakeshore Industrial Supply"></textarea></div>' +
      '<div id="csv-preview" style="margin-top:10px"></div>' +
      (!CD.isPro() ? '<p style="font-size:.8rem;color:var(--warn);margin-top:8px">Free tier caps total catalog at ' + maxFree + ' items. Upgrade to Pro for unlimited bulk import.</p>' : ''),
      '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="button" class="btn btn-primary" id="csv-do-import">Review Import</button>'
    );
    bind('m-cancel', CD.closeModal);
    var fileInp = document.getElementById('csv-file-inp');
    if (fileInp) fileInp.addEventListener('change', function () {
      var f = fileInp.files && fileInp.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var ta = document.getElementById('csv-paste');
        if (ta) ta.value = String(reader.result || '');
      };
      reader.readAsText(f);
    });
    var pendingImport = null;

    function analyzeCsv() {
      var rows = CD.parseCSV(val('csv-paste'));
      var res = { fatal: '', add: [], dupExisting: [], dupFile: [], bad: [], skippedCap: 0, missingCols: [] };
      if (rows.unclosedQuote) { res.fatal = 'A quoted value is not closed. Check for a missing " in the file.'; return res; }
      if (rows.length < 2) { res.fatal = 'Paste a header row plus at least one data row.'; return res; }
      var hdr = rows[0].map(function (h) { return h.toLowerCase().replace(/[^a-z0-9]/g, ''); });
      var hasSku = ['sku', 'partnumber', 'partno', 'part'].some(function (n) { return hdr.indexOf(n) !== -1; });
      var hasDesc = ['description', 'desc', 'name', 'item'].some(function (n) { return hdr.indexOf(n) !== -1; });
      if (!hasSku && !hasDesc) { res.fatal = 'No SKU or Description column found. Use a header row such as: SKU, Description, Bin, Qty, Min, Max, UnitCost.'; return res; }
      [['qty', ['qty', 'qoh', 'quantity', 'onhand']], ['min', ['min', 'reorder', 'reorderpoint']], ['max', ['max', 'maxqty']], ['unit cost', ['unitcost', 'cost', 'price']]].forEach(function (c) {
        if (!c[1].some(function (n) { return hdr.indexOf(n) !== -1; })) res.missingCols.push(c[0]);
      });
      function col(r, names) {
        for (var i = 0; i < names.length; i++) {
          var idx = hdr.indexOf(names[i]);
          if (idx !== -1 && r[idx] !== undefined) return String(r[idx]).trim();
        }
        return '';
      }
      function num(raw, label, errs) {
        if (raw === '') return 0;
        var cleaned = raw.replace(/[$,\s]/g, '');
        if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) { errs.push(label + ' "' + raw + '" is not a number'); return 0; }
        var n = Number(cleaned);
        if (n < 0) { errs.push(label + ' ' + raw + ' is negative'); return 0; }
        return n;
      }
      var existing = {};
      s.parts.forEach(function (p) { existing[String(p.sku).trim().toLowerCase()] = p; });
      var seen = {};
      var planned = s.parts.length;
      for (var i = 1; i < rows.length; i++) {
        var r = rows[i];
        var lineNo = i + 1;
        var sku = col(r, ['sku', 'partnumber', 'partno', 'part']);
        var desc = col(r, ['description', 'desc', 'name', 'item']);
        if (!sku && !desc) { res.bad.push({ line: lineNo, sku: '', reason: 'no SKU or description' }); continue; }
        if (!sku) { res.bad.push({ line: lineNo, sku: '', reason: 'missing SKU for "' + desc + '"' }); continue; }
        var errs = [];
        var qty = num(col(r, ['qty', 'qoh', 'quantity', 'onhand']), 'Qty', errs);
        var min = num(col(r, ['min', 'reorder', 'reorderpoint']), 'Min', errs);
        var max = num(col(r, ['max', 'maxqty']), 'Max', errs);
        var cost = num(col(r, ['unitcost', 'cost', 'price']), 'Unit cost', errs);
        if (r.length > hdr.length) errs.push('more values than header columns (check commas and quotes)');
        if (errs.length) { res.bad.push({ line: lineNo, sku: sku, reason: errs.join('; ') }); continue; }
        var critRaw = col(r, ['criticality', 'crit']).toUpperCase();
        var obj = {
          id: CD.uid('P'),
          sku: sku,
          desc: desc || sku,
          category: col(r, ['category', 'cat']) || 'Consumables',
          type: (col(r, ['type']).toLowerCase().indexOf('tool') !== -1) ? 'tool' : 'consumable',
          mfg: col(r, ['manufacturer', 'mfg', 'brand']),
          mpn: col(r, ['mpn', 'mfgpart', 'model']),
          bin: col(r, ['bin', 'binlocation', 'location']),
          qty: qty, min: min, max: max, unitCost: cost,
          criticality: (['A', 'B', 'C'].indexOf(critRaw) !== -1) ? critRaw : 'B',
          vendor: col(r, ['vendor', 'supplier']),
          leadDays: 3,
          lastMoved: new Date().toISOString(),
          notes: col(r, ['notes', 'note']),
          _line: lineNo
        };
        var key = sku.toLowerCase();
        if (seen[key]) { res.dupFile.push(obj); continue; }
        seen[key] = true;
        if (existing[key]) { obj._existingId = existing[key].id; res.dupExisting.push(obj); continue; }
        if (!CD.isPro() && planned >= maxFree) { res.skippedCap++; continue; }
        planned++;
        res.add.push(obj);
      }
      return res;
    }

    function showImportPreview(res) {
      var box = document.getElementById('csv-preview');
      if (!box) return;
      function list(items, fmt) {
        return '<ul style="margin:4px 0 8px 18px;font-size:.82rem">' + items.slice(0, 12).map(fmt).join('') + (items.length > 12 ? '<li>…and ' + (items.length - 12) + ' more</li>' : '') + '</ul>';
      }
      var h = '';
      if (res.fatal) {
        h = '<div class="banner banner-warn" role="alert"><div>' + CD.esc(res.fatal) + '</div></div>';
        box.innerHTML = h;
        pendingImport = null;
        return;
      }
      h += '<p style="font-size:.9rem;margin:8px 0 4px"><strong>' + res.add.length + '</strong> new item' + (res.add.length === 1 ? '' : 's') + ' ready to add.</p>';
      if (res.missingCols.length) h += '<p style="font-size:.82rem;color:var(--muted)">No column for ' + CD.esc(res.missingCols.join(', ')) + '. Those values will be 0.</p>';
      if (res.bad.length) {
        h += '<p style="font-size:.88rem;margin:6px 0 0"><strong>' + res.bad.length + ' row' + (res.bad.length === 1 ? '' : 's') + ' with errors</strong> (not imported):</p>' +
          list(res.bad, function (b) { return '<li>Row ' + b.line + (b.sku ? ' (' + CD.esc(b.sku) + ')' : '') + ': ' + CD.esc(b.reason) + '</li>'; });
      }
      if (res.dupFile.length) {
        h += '<p style="font-size:.88rem;margin:6px 0 0"><strong>' + res.dupFile.length + ' duplicate SKU' + (res.dupFile.length === 1 ? '' : 's') + ' repeated inside the file</strong> (only the first row is used):</p>' +
          list(res.dupFile, function (d) { return '<li>Row ' + d._line + ': ' + CD.esc(d.sku) + '</li>'; });
      }
      if (res.dupExisting.length) {
        h += '<p style="font-size:.88rem;margin:6px 0 0"><strong>' + res.dupExisting.length + ' SKU' + (res.dupExisting.length === 1 ? '' : 's') + ' already in your catalog:</strong></p>' +
          list(res.dupExisting, function (d) { return '<li>Row ' + d._line + ': ' + CD.esc(d.sku) + '</li>'; }) +
          '<fieldset style="border:0;padding:0;margin:0 0 8px;font-size:.86rem"><legend style="font-weight:700">For SKUs already in the catalog:</legend>' +
          '<label style="display:flex;gap:6px;align-items:center"><input type="radio" name="csv-dup-mode" value="skip" checked> Skip them (keep existing items unchanged)</label>' +
          '<label style="display:flex;gap:6px;align-items:center"><input type="radio" name="csv-dup-mode" value="update"> Update existing items with the CSV values (merge)</label></fieldset>';
      }
      if (res.skippedCap) h += '<p style="font-size:.84rem;color:var(--warn)">' + res.skippedCap + ' row(s) would exceed the ' + maxFree + '-item Free limit and will be skipped.</p>';
      h += '<button type="button" class="btn btn-primary" id="csv-confirm-import">Import ' + res.add.length + ' new item' + (res.add.length === 1 ? '' : 's') + (res.dupExisting.length ? ' and apply duplicate choice' : '') + '</button>';
      box.innerHTML = h;
      pendingImport = res;
      bind('csv-confirm-import', commitImport);
    }

    function commitImport() {
      var res = pendingImport;
      if (!res) return;
      var modeEl = document.querySelector('input[name="csv-dup-mode"]:checked');
      var mode = modeEl ? modeEl.value : 'skip';
      var added = 0, updated = 0;
      res.add.forEach(function (o) { delete o._line; s.parts.push(o); added++; });
      if (mode === 'update') {
        res.dupExisting.forEach(function (o) {
          var ex = s.parts.find(function (p) { return p.id === o._existingId; });
          if (!ex) return;
          ['desc', 'bin', 'qty', 'min', 'max', 'unitCost', 'vendor', 'notes'].forEach(function (k) { if (o[k] !== '' && o[k] !== undefined) ex[k] = o[k]; });
          if (o.mfg) ex.mfg = o.mfg;
          if (o.mpn) ex.mpn = o.mpn;
          if (o.category) ex.category = o.category;
          ex.lastMoved = new Date().toISOString();
          updated++;
        });
      }
      if (added > 0 || updated > 0) {
        s.transactions.unshift({
          id: CD.uid('TX'), at: new Date().toISOString(), type: 'IMPORT', partId: '', sku: 'CSV-IMPORT',
          qtyDelta: added, actor: 'CSV Import', target: 'Catalog', unitCost: 0, note: 'Imported ' + added + ' item(s), updated ' + updated + ' from CSV'
        });
        CD.saveState(true);
      }
      var skippedDup = mode === 'update' ? 0 : res.dupExisting.length;
      var msg = 'Imported ' + added + ' item(s)' + (updated ? ', updated ' + updated + ' existing' : '') +
        (skippedDup ? ', skipped ' + skippedDup + ' duplicate(s)' : '') +
        (res.dupFile.length ? ', skipped ' + res.dupFile.length + ' repeated in file' : '') +
        (res.bad.length ? ', ' + res.bad.length + ' row(s) with errors not imported' : '') + '.';
      CD.closeModal();
      renderAll();
      if (res.skippedCap > 0) {
        openProModal(msg + ' ' + res.skippedCap + ' row(s) skipped due to the ' + maxFree + '-item Free cap.');
      } else if (added > 0 || updated > 0) {
        savedToast(msg);
      } else {
        CD.showToast(msg);
      }
    }

    bind('csv-do-import', function () {
      showImportPreview(analyzeCsv());
    });
  }

  function openProModal(reason) {
    var pro = CD.isPro();
    var payLink = CFG.PAY_LINK || '';
    CD.openModal(pro ? 'CribDesk Pro — Active' : 'Upgrade to CribDesk Pro (' + (CFG.PRICE_DISPLAY || '$69') + ' Once)',
      (reason ? '<div class="banner banner-warn" style="margin-bottom:14px">' + CD.esc(reason) + '</div>' : '') +
      (pro
        ? '<div class="banner banner-ok"><div><strong>Pro is unlocked in this browser!</strong><br>Your code: <code class="mono">' + CD.esc(CD.getSavedCode() || 'Unlocked') + '</code></div></div>' +
          '<p style="font-size:.9rem;color:var(--ink-2);margin-bottom:12px">Need Pro on another shop computer or tablet? Copy your restore link below and open it on the other device:</p>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-primary btn-sm" id="pro-copy-restore">Copy Restore Link</button><button type="button" class="btn btn-sm" id="pro-copy-code">Copy Unlock Code</button></div>'
        : '<p style="font-size:.94rem;color:var(--ink-2);margin-bottom:12px"><strong>One-time payment of ' + CD.esc(CFG.PRICE_DISPLAY || '$69') + '</strong> — no monthly subscription, no per-seat fees, no cloud lock-in.</p>' +
          '<ul class="cd-price-list" style="margin-bottom:16px">' +
            '<li>Unlimited parts &amp; tools catalog + unlimited bulk CSV import</li>' +
            '<li>Clean corporate Purchase Requisition PDFs (no watermark)</li>' +
            '<li>Full CSV exports (Catalog, Reorder List, Cycle Count Variance, History, Machine BOMs)</li>' +
            '<li>Unlimited printable QR bin label sheets</li>' +
            '<li>Unlimited Machine BOMs (Plan for Every Part) &amp; Cycle Count Variance PDFs</li>' +
            '<li>Calibration Due report CSV &amp; PDF export</li>' +
            '<li>14-day refund policy · Support at ' + CD.esc(CFG.SUPPORT_EMAIL) + '</li>' +
          '</ul>' +
          '<div style="margin-bottom:16px">' +
            (payLink
              ? '<a class="btn btn-primary" style="width:100%" href="' + CD.esc(payLink) + '" target="_blank" rel="noopener">Get CribDesk Pro · ' + CD.esc(CFG.PRICE_DISPLAY || '$69') + ' one-time</a>'
              : '<button type="button" class="btn btn-primary" style="width:100%" id="pro-placeholder-buy">Buy CribDesk Pro — ' + CD.esc(CFG.PRICE_DISPLAY || '$69') + ' Once</button>' +
                '') +
          '</div>' +
          '<div style="border-top:1px solid var(--border);padding-top:14px">' +
            '<label for="unlock-code-input" style="display:block;font-size:.84rem;font-weight:700;margin-bottom:6px">Already have an unlock code?</label>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<input type="text" class="input mono" id="unlock-code-input" placeholder="CRIB-XXXXXXXX" style="flex:1;min-width:180px">' +
              '<button type="button" class="btn btn-dark" id="unlock-submit-btn">Unlock Pro</button>' +
            '</div>' +
            '<div id="unlock-err-msg" style="color:var(--danger);font-size:.83rem;margin-top:6px"></div>' +
          '</div>'),
      '<button type="button" class="btn" id="m-cancel">Close</button>'
    );
    bind('m-cancel', CD.closeModal);
    bind('pro-copy-restore', function () { copyText(CD.getRestoreLink(), 'Restore link copied.'); });
    bind('pro-copy-code', function () { copyText(CD.getSavedCode(), 'Unlock code copied.'); });
    bind('pro-placeholder-buy', function () {
      var msg = document.getElementById('pro-checkout-msg');
      if (msg) msg.classList.remove('hidden');
    });
    bind('unlock-submit-btn', async function () {
      var code = val('unlock-code-input');
      var res = await CD.verifyAndUnlock(code);
      var errEl = document.getElementById('unlock-err-msg');
      if (res.ok) {
        CD.closeModal();
        lsSet('cribdesk_unlock_banner_dismissed', '0');
        CD.showUnlockBanner(res.code);
        updateBanners();
        renderAll();
        CD.showToast('CribDesk Pro unlocked!');
      } else if (errEl) {
        errEl.textContent = res.error;
      }
    });
  }

  function openHelpModal() {
    CD.openModal('CribDesk Quick Start & Help',
      '<div style="display:grid;gap:14px;font-size:.91rem;color:var(--ink-2)">' +
        '<div><h3 style="font-size:1rem;margin-bottom:4px">1. Getting Started in 5 Minutes</h3>' +
          '<p>Click <strong>Load Sample Shop</strong> to test a 22-item Midwest machine shop with overdue tools, low-stock alerts, and machine BOMs. When ready for your own storeroom, open <strong>Settings &amp; Backup → Clear Data</strong>, then add parts or click <strong>Import CSV</strong> on the Catalog tab.</p></div>' +
        '<div><h3 style="font-size:1rem;margin-bottom:4px">2. Bin Location &amp; QR Labels</h3>' +
          '<p>Use a consistent bin code like <code class="mono">Z1-A02-S3-B04</code> (Zone-Aisle-Shelf-Bin). Open the <strong>QR Labels</strong> tab to print scannable bin labels. Scanning any label with a phone camera opens that exact part in CribDesk.</p></div>' +
        '<div><h3 style="font-size:1rem;margin-bottom:4px">3. Your Data Stays on Your Device — Back Up Regularly</h3>' +
          '<p>CribDesk runs 100% client-side in your browser (<code class="mono">localStorage</code>). Nothing is uploaded to a cloud server. Export a <strong>JSON Backup</strong> weekly (and before clearing browser data) from <strong>Backup / Settings</strong> so you can restore or move your crib to another computer anytime.</p></div>' +
        '<div><h3 style="font-size:1rem;margin-bottom:4px">4. Restore Pro on Another Device</h3>' +
          '<p>After unlocking Pro, bookmark or copy your <strong>Restore Link</strong> (<code class="mono">https://muckandcollc.com/tool-crib/?unlock=YOUR-CODE</code>) or enter your unlock code inside the Pro modal on any other browser or tablet.</p></div>' +
        '<div><h3 style="font-size:1rem;margin-bottom:4px">5. Support &amp; 14-Day Refund Policy</h3>' +
          '<p>Questions, multi-site licensing, or W-9 vendor setup? Email <a href="mailto:support@muckandcollc.com">support@muckandcollc.com</a>. Every Pro purchase is backed by our <a href="/refund-policy/" target="_blank">14-day refund policy</a>. Also read our free <a href="/guides/tool-crib-reorder-point-calculator/" target="_blank">Tool Crib Reorder Point Calculator &amp; Guide</a>.</p></div>' +
      '</div>',
      '<button type="button" class="btn btn-primary" id="m-cancel">Got It</button>'
    );
    bind('m-cancel', CD.closeModal);
  }

  function openSettingsModal() {
    var s = CD.getState();
    CD.openModal('Settings & JSON Backup / Restore',
      '<div class="form-grid" style="margin-bottom:16px">' +
        '<div class="form-field full"><label>Plant / Shop Name</label><input class="input" id="set-shop" value="' + CD.esc(s.settings.shopName) + '"></div>' +
        '<div class="form-field"><label>Dead Stock Threshold (Days)</label><input type="number" min="7" class="input" id="set-dead" value="' + (s.settings.deadStockDays || 90) + '"></div>' +
        '<div class="form-field"><label>Last JSON Backup</label><div style="padding:8px 0;font-size:.88rem;color:var(--muted)">' + (s.settings.lastBackupAt ? CD.shortDate(s.settings.lastBackupAt) : 'Never backed up') + '</div></div>' +
      '</div>' +
      '<div style="border-top:1px solid var(--border);padding-top:14px;display:grid;gap:10px">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-teal btn-sm" id="btn-export-json">Download JSON Backup</button>' +
          '<label class="btn btn-sm" style="cursor:pointer">Restore JSON Backup<input type="file" accept=".json,application/json" id="inp-import-json" style="display:none"></label>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border)">' +
          '<button type="button" class="btn btn-sm" id="btn-load-sample">Load Sample Shop Data</button>' +
          '<button type="button" class="btn btn-danger btn-sm" id="btn-clear-all">Clear All Local Data</button>' +
        '</div>' +
      '</div>',
      '<button type="button" class="btn" id="m-cancel">Cancel</button><button type="button" class="btn btn-primary" id="set-save">Save Settings</button>'
    );
    bind('m-cancel', CD.closeModal);
    bind('set-save', function () {
      s.settings.shopName = val('set-shop').trim() || 'My Tool Crib';
      s.settings.deadStockDays = Math.max(7, Number(val('set-dead')) || 90);
      CD.saveState(false);
      CD.closeModal();
      renderAll();
      savedToast('Settings saved.');
    });
    bind('btn-export-json', exportJsonBackup);
    var imp = document.getElementById('inp-import-json');
    if (imp) imp.addEventListener('change', function () {
      var f = imp.files && imp.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result || ''));
          if (!parsed || !Array.isArray(parsed.parts)) throw new Error('Invalid');
          CD.setState(parsed, true);
          CD.closeModal();
          renderAll();
          savedToast('JSON backup restored (' + parsed.parts.length + ' items).', true);
        } catch (e) { CD.showToast('Invalid CribDesk JSON backup file.'); }
      };
      reader.readAsText(f);
    });
    bind('btn-load-sample', function () { CD.closeModal(); loadSampleShop(); });
    bind('btn-clear-all', function () {
      CD.setState(CD.defaultState(), true);
      CD.closeModal();
      renderAll();
      savedToast('All local data cleared.', true);
    });
  }

  function exportJsonBackup() {
    var s = CD.getState();
    s.settings.lastBackupAt = new Date().toISOString();
    CD.saveState(false);
    CD.downloadFile('CribDesk-Backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(s, null, 2), 'application/json');
    updateHeaderBadges();
    CD.showToast('JSON backup downloaded.');
  }

  function loadSampleShop() {
    if (typeof window.CRIBDESK_SAMPLE !== 'function') return;
    var sample = window.CRIBDESK_SAMPLE();
    var maxM = CFG.FREE_MAX_MACHINES || 3;
    var trimmed = false;
    if (!CD.isPro() && sample.machines.length > maxM) { sample.machines = sample.machines.slice(0, maxM); trimmed = true; }
    CD.setState(sample, true);
    openApp('dashboard');
    if (CD.saveOk()) CD.showToast('Loaded sample machine shop data (' + sample.parts.length + ' items, ' + sample.machines.length + ' machines' + (trimmed ? '; Free includes up to ' + maxM + ' machines, Pro is unlimited' : '') + ').', true);
  }

  function copyText(txt, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { CD.showToast(okMsg); }).catch(function () { CD.showToast(txt); });
    } else {
      CD.showToast(txt);
    }
  }

  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function bind(id, fn) { var el = document.getElementById(id); if (el) el.addEventListener('click', fn); }
  function bindInput(id, fn) { var el = document.getElementById(id); if (el) el.addEventListener('input', function () { fn(el.value); }); }
  function bindSelect(id, fn) { var el = document.getElementById(id); if (el) el.addEventListener('change', function () { fn(el.value); }); }

  /* ==================== INIT & DEEP LINKS ==================== */
  async function init() {
    CD.initTheme();
    CD.loadState();

    // Wire landing buttons
    bind('hero-open-btn', function () { openApp('dashboard'); });
    bind('hero-sample-btn', loadSampleShop);
    bind('nav-open-btn', function () { openApp('dashboard'); });
    bind('pricing-free-btn', function () { openApp('dashboard'); });
    bind('pricing-pro-btn', function (e) { if (CFG.PAY_LINK) return; if (e && e.preventDefault) e.preventDefault(); openApp('dashboard'); openProModal(); });

    // Wire app topbar & tabs
    bind('app-home-btn', openLanding);
    bind('app-theme-btn', function () { CD.applyTheme(!document.body.classList.contains('theme-dark')); });
    bind('app-help-btn', openHelpModal);
    bind('app-settings-btn', openSettingsModal);
    bind('app-pro-btn', function () { openProModal(); });
    bind('banner-backup-btn', exportJsonBackup);
    bind('copy-unlock-code-btn', function () { copyText(CD.getSavedCode(), 'Unlock code copied.'); });
    bind('copy-restore-link-btn', function () { copyText(CD.getRestoreLink(), 'Restore link copied.'); });
    bind('dismiss-unlock-banner', function () {
      var b = document.getElementById('unlock-code-banner');
      if (b) b.classList.add('hidden');
      lsSet('cribdesk_unlock_banner_dismissed', '1');
      updateBanners();
    });
    bind('dismiss-backup-banner', function () {
      lsSet('cribdesk_backup_banner_dismissed', '1');
      updateBanners();
    });
    bind('review-dismiss-btn', function () {
      lsSet('cribdesk_review_dismissed', '1');
      updateBanners();
    });

    // Tab bar scroll hint on narrow screens
    var tabsWrap = document.querySelector('.app-tabs-wrap');
    function updateTabHint() {
      if (!tabsWrap) return;
      var more = tabsWrap.scrollWidth - tabsWrap.clientWidth;
      tabsWrap.classList.toggle('can-scroll-right', more > 4 && tabsWrap.scrollLeft < more - 4);
      tabsWrap.classList.toggle('can-scroll-left', tabsWrap.scrollLeft > 4);
      var hint = document.getElementById('tabs-scroll-hint');
      if (hint) hint.classList.toggle('is-visible', more > 4 && tabsWrap.scrollLeft < more - 4);
    }
    if (tabsWrap) {
      tabsWrap.addEventListener('scroll', updateTabHint, { passive: true });
      window.addEventListener('resize', updateTabHint);
      setTimeout(updateTabHint, 50);
    }

    // Another tab changed the saved data
    window.addEventListener('cribdesk:external-change', function () {
      cycleInputs = {};
      reorderQtyMap = {};
      if (document.getElementById('active-modal-backdrop')) CD.closeModal();
      renderAll();
      CD.showToast('CribDesk data was changed in another tab. This tab has been reloaded with the latest saved data.');
    });
    bind('toast-undo-btn', function () {
      if (CD.undo()) {
        renderAll();
        CD.showToast('Change undone.');
      }
    });

    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeTab = btn.getAttribute('data-tab');
        renderAll();
      });
    });

    // Handle ?unlock= and ?part= URL parameters
    var params = new URLSearchParams(window.location.search);
    var unlockParam = window.__CRIBDESK_PENDING_UNLOCK || params.get('unlock');
    try { delete window.__CRIBDESK_PENDING_UNLOCK; } catch (e) { window.__CRIBDESK_PENDING_UNLOCK = undefined; }
    var partParam = params.get('part');
    var openParam = params.get('app');

    if (unlockParam) {
      var res = await CD.verifyAndUnlock(unlockParam);
      if (window.history && window.history.replaceState) {
        var cleanUrl = window.location.pathname + (partParam ? ('?part=' + encodeURIComponent(partParam)) : '');
        window.history.replaceState({}, document.title, cleanUrl);
      }
      openApp('dashboard');
      if (res.ok) {
        lsSet('cribdesk_unlock_banner_dismissed', '0');
        CD.showUnlockBanner(res.code);
        updateBanners();
        CD.showToast('CribDesk Pro unlocked!');
      } else {
        openProModal(res.error);
      }
    } else if (partParam) {
      openApp('catalog');
      lookupPartByCode(partParam);
    } else if (openParam === '1') {
      openApp('dashboard');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
