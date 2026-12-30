/* BayDesk — ui.js: Dashboard, 3-step Guided First Run, Pro modal, Backup/Restore JSON, routing & boot */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  /* ---- Dashboard ---- */
  function renderDashboard(container) {
    const openPermits = BD.state.permits.filter(function (p) { return p.status === 'Open'; });
    const expiredPermits = openPermits.filter(function (p) { return new Date(p.expiresAt).getTime() <= Date.now(); });
    const expiringSoonPermits = openPermits.filter(function (p) {
      const diff = new Date(p.expiresAt).getTime() - Date.now();
      return diff > 0 && diff <= 45 * 60000;
    });
    const openReqs = BD.state.requests.filter(function (r) { return r.status !== 'Signed off'; });
    const certAlerts = BD.getCertAlerts();
    const mttr = BD.plantMttr();
    const mro = BD.getMroAlerts();

    container.innerHTML =
      '<div class="view-header">' +
        '<div><h2>Shift Command Dashboard</h2><p class="muted">' + BD.esc(BD.state.plant.name || 'Your Plant') + ' · Shift ends ' + BD.esc(BD.state.plant.shiftEnd || '18:00') + '</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="dash-daily-pdf">Daily Report PDF</button>' +
          '<button type="button" class="btn btn-primary" id="dash-new-permit">+ New Permit</button>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-grid">' +
        '<div class="kpi-card" data-jump="permits" style="cursor:pointer"><div class="kpi-label">Open Permits</div><div class="kpi-val" style="color:' + (expiredPermits.length ? 'var(--danger)' : 'var(--accent-text)') + '">' + openPermits.length + '</div><div class="kpi-sub">' + expiredPermits.length + ' expired · ' + expiringSoonPermits.length + ' expiring ≤45m</div></div>' +
        '<div class="kpi-card" data-jump="requests" style="cursor:pointer"><div class="kpi-label">Open Work Requests</div><div class="kpi-val">' + openReqs.length + '</div><div class="kpi-sub">' + BD.state.requests.filter(function (r) { return r.priority === 'Urgent' && r.status !== 'Signed off'; }).length + ' urgent</div></div>' +
        '<div class="kpi-card" data-jump="roster" style="cursor:pointer"><div class="kpi-label">Expired Certs</div><div class="kpi-val" style="color:' + (certAlerts.expired.length ? 'var(--danger)' : 'var(--ok)') + '">' + certAlerts.expired.length + '</div><div class="kpi-sub">' + certAlerts.expiring.length + ' expiring ≤30 days</div></div>' +
        '<div class="kpi-card" data-jump="equipment" style="cursor:pointer"><div class="kpi-label">MTTR / 7d Downtime</div><div class="kpi-val">' + mttr.mttrMin + 'm</div><div class="kpi-sub">' + mttr.weekMin + 'm downtime this week</div></div>' +
        '<div class="kpi-card" data-jump="mro" style="cursor:pointer"><div class="kpi-label">Low / Stock-Out</div><div class="kpi-val" style="color:' + ((mro.out.length + mro.low.length) ? 'var(--danger)' : 'var(--ok)') + '">' + (mro.out.length + mro.low.length) + '</div><div class="kpi-sub">' + mro.out.length + ' stock-out · ' + mro.low.length + ' low</div></div>' +
        '<div class="kpi-card" data-jump="mro" style="cursor:pointer"><div class="kpi-label">Critical Spares Low</div><div class="kpi-val" style="color:' + (mro.critLow.length ? 'var(--warn)' : 'var(--ok)') + '">' + mro.critLow.length + '</div><div class="kpi-sub">Equipment spares below min</div></div>' +
      '</div>' +
      (BD.state.permits.length === 0 && BD.state.requests.length === 0 && BD.state.parts.length === 0
        ? '<div class="empty-state"><h3>Ready for your first shift</h3><p>Run the 3-step guided setup or load the fictional Riverbend Assembly Plant to explore permits, crew certs, downtime, and MRO supply.</p><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn btn-primary" id="dash-start-wiz">Start 3-Step Setup</button><button type="button" class="btn" id="dash-load-sample">Try Sample Plant</button></div></div>'
        : '<div class="cards-grid">' +
            '<div class="panel"><div class="panel-head"><h3>Active Permits</h3><button type="button" class="btn btn-sm btn-ghost" data-jump="permits">Open Board →</button></div>' +
              (openPermits.length ? openPermits.slice(0, 4).map(function (p) {
                const cd = BD.formatCountdown(p.expiresAt, p.status);
                return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)">' +
                  '<div><strong>' + BD.esc(p.type) + '</strong> · ' + BD.esc(p.area) + (p.colLine ? ' / ' + BD.esc(p.colLine) : '') + '<div class="item-meta">' + BD.esc(p.crew || '—') + '</div></div>' +
                  '<span class="badge countdown ' + cd.cls + '" data-permit-countdown="' + BD.esc(p.id) + '">' + BD.esc(cd.text) + '</span></div>';
              }).join('') : '<p class="muted">No open permits on this shift.</p>') +
            '</div>' +
            '<div class="panel"><div class="panel-head"><h3>Critical Spares &amp; Cert Alerts</h3><button type="button" class="btn btn-sm btn-ghost" data-jump="mro">MRO →</button></div>' +
              (mro.critLow.slice(0, 3).map(function (p) {
                return '<div style="padding:7px 0;border-bottom:1px solid var(--line)"><span class="badge badge-danger">CRITICAL SPARE</span> <strong class="mono">' + BD.esc(p.partNo) + '</strong> — On hand ' + p.qty + ' / Min ' + p.min + '</div>';
              }).join('')) +
              (certAlerts.expired.slice(0, 3).map(function (a) {
                return '<div style="padding:7px 0;border-bottom:1px solid var(--line)"><span class="badge badge-warn">EXPIRED CERT</span> <strong>' + BD.esc(a.person.name) + '</strong> — ' + BD.esc(a.cert.type) + '</div>';
              }).join('')) +
              (!mro.critLow.length && !certAlerts.expired.length ? '<p class="muted">All critical spares and contractor certs are in good standing.</p>' : '') +
            '</div>' +
          '</div>');

    BD.$('dash-daily-pdf').addEventListener('click', function () { BD.exportDailyReportPdf(); });
    BD.$('dash-new-permit').addEventListener('click', function () { BD.openPermitModal(null); });
    const sw = BD.$('dash-start-wiz');
    if (sw) sw.addEventListener('click', function () { BD.openWizardModal(); });
    const ls = BD.$('dash-load-sample');
    if (ls) ls.addEventListener('click', function () { BD.loadSamplePlant(); });

    container.querySelectorAll('[data-jump]').forEach(function (el) {
      el.addEventListener('click', function () { BD.setTab(el.getAttribute('data-jump')); });
    });
  }

  /* ---- 3-Step Guided First Run Wizard ---- */
  BD.openWizardModal = function () {
    let step = 1;
    function renderStep() {
      const progress =
        '<div style="display:flex;gap:8px;margin-bottom:14px">' +
          '<span class="badge ' + (step >= 1 ? 'badge-accent' : '') + '">1. Plant &amp; Areas</span>' +
          '<span class="badge ' + (step >= 2 ? 'badge-accent' : '') + '">2. Crew</span>' +
          '<span class="badge ' + (step >= 3 ? 'badge-accent' : '') + '">3. First Permit</span>' +
        '</div>';

      let body = progress;
      let foot = '';
      if (step === 1) {
        body +=
          '<div class="form-grid">' +
            '<div class="field form-full"><label for="wz-plant">Plant Name</label><input id="wz-plant" placeholder="e.g. Riverbend Assembly Plant" value="' + BD.esc(BD.state.plant.name || '') + '"></div>' +
            '<div class="field"><label for="wz-shift">Default Shift End</label><input type="time" id="wz-shift" value="' + BD.esc(BD.state.plant.shiftEnd || '18:00') + '"></div>' +
            '<div class="field form-full"><label for="wz-areas">Plant Areas (comma-separated)</label><input id="wz-areas" value="' + BD.esc((BD.state.plant.areas || []).join(', ')) + '"></div>' +
          '</div>';
        foot = '<button type="button" class="btn btn-ghost" id="wz-skip">Skip Setup</button><button type="button" class="btn btn-primary" id="wz-next">Next: Add Crew →</button>';
      } else if (step === 2) {
        body +=
          '<p class="muted" style="margin-top:0">Add your first contractor or lead (optional — you can add more anytime in Roster).</p>' +
          '<div class="form-grid">' +
            '<div class="field"><label for="wz-cname">Contractor Name</label><input id="wz-cname" placeholder="e.g. Marcus Kowalski"></div>' +
            '<div class="field"><label for="wz-ccomp">Company</label><input id="wz-ccomp" placeholder="e.g. Northstar Mechanical"></div>' +
            '<div class="field"><label for="wz-cbadge">Badge #</label><input id="wz-cbadge" placeholder="NS-4012"></div>' +
            '<div class="field"><label for="wz-ctrade">Trade</label><input id="wz-ctrade" placeholder="Millwright"></div>' +
          '</div>';
        foot = '<button type="button" class="btn" id="wz-back">← Back</button><button type="button" class="btn btn-primary" id="wz-next">Next: First Permit →</button>';
      } else {
        body +=
          '<p class="muted" style="margin-top:0">Start your first shift safety permit (optional).</p>' +
          '<div class="form-grid">' +
            '<div class="field"><label for="wz-ptype">Permit Type</label><select id="wz-ptype"><option>Hot Work</option><option>LOTO</option><option>Confined Space</option><option>Work at Heights</option><option>Excavation</option></select></div>' +
            '<div class="field"><label for="wz-pcol">Column Line</label><input id="wz-pcol" placeholder="e.g. K-14"></div>' +
            '<div class="field form-full"><label for="wz-pscope">Scope of Work</label><input id="wz-pscope" placeholder="e.g. Weld conveyor bracket"></div>' +
          '</div>';
        foot = '<button type="button" class="btn" id="wz-back">← Back</button><button type="button" class="btn btn-primary" id="wz-finish">Finish Setup</button>';
      }

      BD.openModal('Guided Setup (' + step + ' of 3)', body, foot, function () {
        if (step === 1) {
          BD.$('wz-skip').addEventListener('click', function () {
            BD.state.onboarded = true;
            BD.saveState();
            BD.closeModal();
            BD.renderAll();
          });
          BD.$('wz-next').addEventListener('click', function () {
            BD.snapshot();
            BD.state.plant.name = BD.$('wz-plant').value.trim() || 'My Plant';
            BD.state.plant.shiftEnd = BD.$('wz-shift').value || '18:00';
            const areas = BD.$('wz-areas').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
            if (areas.length) BD.state.plant.areas = areas;
            BD.saveState();
            step = 2;
            renderStep();
          });
        } else if (step === 2) {
          BD.$('wz-back').addEventListener('click', function () { step = 1; renderStep(); });
          BD.$('wz-next').addEventListener('click', function () {
            const name = BD.$('wz-cname').value.trim();
            if (name && BD.checkLimit('people')) {
              BD.snapshot();
              BD.state.roster.unshift({
                id: BD.uid('p'),
                name: name,
                company: BD.$('wz-ccomp').value.trim(),
                badge: BD.$('wz-cbadge').value.trim(),
                trade: BD.$('wz-ctrade').value.trim(),
                phone: '',
                certs: [{ type: 'Site Orientation', date: BD.todayIso(0), expiry: BD.todayIso(365) }]
              });
              BD.saveState();
            }
            step = 3;
            renderStep();
          });
        } else {
          BD.$('wz-back').addEventListener('click', function () { step = 2; renderStep(); });
          BD.$('wz-finish').addEventListener('click', function () {
            const scope = BD.$('wz-pscope').value.trim();
            BD.snapshot();
            BD.state.onboarded = true;
            if (scope && BD.checkLimit('permits')) {
              const type = BD.$('wz-ptype').value;
              BD.state.permits.unshift({
                id: BD.uid('pm'),
                number: 'PTW-' + new Date().getFullYear() + '-' + String(100 + BD.state.permits.length + 1),
                type: type,
                area: (BD.state.plant.areas && BD.state.plant.areas[0]) || 'General Assembly',
                colLine: BD.$('wz-pcol').value.trim(),
                scope: scope,
                crew: BD.state.roster[0] ? BD.state.roster[0].name : '',
                startTime: new Date().toISOString(),
                expiresAt: BD.shiftEndIso(),
                status: 'Open',
                issuerName: '',
                receiverName: '',
                checklist: (BD.PERMIT_TEMPLATES[type] || []).map(function (t) { return { text: t, done: false }; })
              });
            }
            BD.saveState('Completed 3-step plant setup.');
            BD.closeModal();
            BD.renderAll();
          });
        }
      });
    }
    renderStep();
  };

  /* ---- Pro Unlock Modal ---- */
  BD.openProModal = function (reasonMsg) {
    const pro = BD.isPro();
    const link = BD.CFG.STRIPE_PAYMENT_LINK || '';
    const hasLiveStripe = link && link.indexOf('REPLACE_WITH_LIVE') === -1;

    const body =
      (reasonMsg ? '<div class="banner banner-accent" style="margin-bottom:12px">' + BD.esc(reasonMsg) + '</div>' : '') +
      (pro
        ? '<div class="banner banner-ok"><strong>BayDesk Pro is unlocked in this browser.</strong><div style="margin-top:6px">Saved code: <code class="mono">' + BD.esc(BD.getSavedUnlockCode() || 'Unlocked') + '</code></div><p class="muted" style="margin:6px 0 0;font-size:0.86rem">Save this code or bookmark your restore link to unlock Pro on another tablet or browser. Support: <a href="mailto:support@muckandcollc.com?subject=BayDesk%20Support">support@muckandcollc.com</a></p></div>'
        : '<p style="margin-top:0"><strong>BayDesk Pro (' + BD.esc(BD.CFG.PRICE_DISPLAY || '$49') + ' one-time)</strong> unlocks unlimited crew, permits, requests, equipment, MRO parts &amp; POs, plus all PDFs, CSV export, and QR labels.</p>' +
          (hasLiveStripe
            ? '<div style="margin:14px 0"><a class="btn btn-primary btn-block" href="' + BD.esc(link) + '" target="_blank" rel="noopener">Buy BayDesk Pro — ' + BD.esc(BD.CFG.PRICE_DISPLAY || '$49') + ' Once (Stripe)</a></div>'
            : '<div class="notice-disclaimer">Checkout opens once live Stripe checkout is connected. Already have an unlock or review code? Enter it below.</div>') +
          '<div class="field" style="margin-top:12px"><label for="pro-code-input">Unlock Code</label><div style="display:flex;gap:8px"><input id="pro-code-input" placeholder="e.g. PLANT-XXXXXXXX" style="flex:1"><button type="button" class="btn btn-primary" id="pro-code-submit">Unlock</button></div><div id="pro-code-err" style="color:var(--danger);font-size:0.85rem;margin-top:6px"></div><p class="muted" style="font-size:0.84rem;margin:10px 0 0">One-time payment via Stripe · 14-day refund · Support: <a href="mailto:support@muckandcollc.com?subject=BayDesk%20Support">support@muckandcollc.com</a></p></div>');

    BD.openModal(pro ? 'BayDesk Pro Active' : 'Unlock BayDesk Pro', body, '<button type="button" class="btn" id="pro-close-btn">Close</button>', function () {
      BD.$('pro-close-btn').addEventListener('click', BD.closeModal);
      const sub = BD.$('pro-code-submit');
      if (sub) {
        sub.addEventListener('click', async function () {
          const code = BD.$('pro-code-input').value;
          const ok = await BD.tryUnlockCode(code);
          if (ok) {
            BD.closeModal();
            showUnlockSuccess(code.trim().toUpperCase());
            BD.renderAll();
          } else {
            BD.$('pro-code-err').textContent = 'Code not recognized. Check spelling and try again.';
          }
        });
      }
    });
  };

  function showUnlockSuccess(code) {
    const banner = BD.$('unlock-code-banner');
    const codeEl = BD.$('saved-unlock-code');
    if (banner && codeEl) {
      codeEl.textContent = code || BD.getSavedUnlockCode();
      banner.classList.remove('hidden');
    }
    updateReviewPrompt();
    BD.showToast('BayDesk Pro unlocked!', false);
  }

  function updateReviewPrompt() {
    const el = BD.$('review-prompt');
    const lnk = BD.$('review-link');
    if (!el) return;
    if (lnk && BD.CFG.REVIEW_URL) lnk.href = BD.CFG.REVIEW_URL;
    el.classList.toggle('hidden', !BD.shouldShowReviewPrompt());
  }

  /* ---- In-App Help & FAQ Modal ---- */
  BD.openHelpModal = function () {
    const code = BD.getSavedUnlockCode();
    const restoreUrl = code ? (location.origin + location.pathname + '?unlock=' + encodeURIComponent(code)) : '';
    const body =
      '<div style="display:grid;gap:12px;font-size:0.93rem;line-height:1.5">' +
        '<div><strong>1. Getting started</strong><p class="muted" style="margin:4px 0 0">Use <em>Try sample plant</em> in the top bar to explore a filled-in plant with permits, work requests, roster, equipment, and MRO stock, or run <em>Setup Guide</em> to configure your own plant.</p></div>' +
        '<div><strong>2. Your data stays in this browser</strong><p class="muted" style="margin:4px 0 0">All permits, signatures, photos, equipment logs, and MRO stock are stored locally in this browser (localStorage &amp; IndexedDB) — nothing is uploaded to a server. <strong>Clearing browser data removes your records.</strong> Use <em>Backup</em> in the top bar regularly to download a JSON backup and move your data to another device or tablet.</p></div>' +
        '<div><strong>3. Restore Pro on another device or browser</strong><p class="muted" style="margin:4px 0 0">Pro unlock is saved per browser and is not inside JSON backups. On a new tablet or browser, open <em>Unlock Pro</em> and enter your unlock code, or open your bookmarked restore link.' +
        (restoreUrl ? '<div style="margin-top:6px;padding:8px;border:1px solid var(--border);border-radius:6px;word-break:break-all;font-size:0.84rem"><strong>Your restore link:</strong> <code class="mono">' + BD.esc(restoreUrl) + '</code></div>' : '') +
        '</p></div>' +
        '<div><strong>4. Support &amp; 14-day refund</strong><p class="muted" style="margin:4px 0 0">Questions, lost unlock code, or need a refund within 14 days? Email <a href="mailto:support@muckandcollc.com?subject=BayDesk%20Support">support@muckandcollc.com</a> (Muck &amp; Co LLC, Michigan).</p></div>' +
      '</div>';
    BD.openModal('BayDesk Help & FAQ', body, '<button type="button" class="btn btn-primary" id="help-close-btn">Close</button>', function () {
      BD.$('help-close-btn').addEventListener('click', BD.closeModal);
    });
  };

  /* ---- Backup & Restore JSON (includes photos/sigs, excludes Pro) ---- */
  BD.openBackupModal = function () {
    const body =
      '<p style="margin-top:0">Export a complete local JSON backup of your plant records, photos, and drawn signatures. <strong>Pro unlock status is stored per browser and is not included in backup files.</strong></p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0">' +
        '<button type="button" class="btn btn-primary" id="bk-export-btn">Download JSON Backup</button>' +
        '<button type="button" class="btn" id="bk-import-btn">Restore from JSON</button>' +
        '<button type="button" class="btn btn-danger" id="bk-clear-btn">Clear Plant Data</button>' +
      '</div>' +
      '<input type="file" id="bk-file-input" accept="application/json,.json" class="hidden">';
    BD.openModal('Backup & Restore', body, '<button type="button" class="btn" id="bk-close">Close</button>', function () {
      BD.$('bk-close').addEventListener('click', BD.closeModal);
      BD.$('bk-export-btn').addEventListener('click', async function () {
        const media = await BD.mediaGetAll();
        const payload = {
          app: 'BayDesk',
          version: 1,
          exportedAt: new Date().toISOString(),
          state: BD.state,
          media: media
        };
        BD.downloadText('BayDesk-Backup-' + BD.todayIso(0) + '.json', JSON.stringify(payload), 'application/json');
        BD.showToast('Downloaded JSON backup (photos & signatures included, Pro excluded).', false);
      });
      BD.$('bk-import-btn').addEventListener('click', function () { BD.$('bk-file-input').click(); });
      BD.$('bk-file-input').addEventListener('change', function (e) {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = async function () {
          try {
            const data = JSON.parse(String(reader.result || '{}'));
            if (!data.state) throw new Error('Invalid backup file');
            BD.snapshot();
            const def = BD.defaultState();
            BD.state = Object.assign(def, data.state, { plant: Object.assign(def.plant, data.state.plant || {}) });
            if (data.media && typeof data.media === 'object') {
              const keys = Object.keys(data.media);
              for (let i = 0; i < keys.length; i++) {
                await BD.mediaPut(keys[i], data.media[keys[i]]);
              }
            }
            BD.saveState('Restored plant data from JSON backup.');
            BD.closeModal();
            BD.renderAll();
          } catch (err) {
            BD.showToast('Could not restore backup: ' + err.message, false);
          }
        };
        reader.readAsText(f);
      });
      BD.$('bk-clear-btn').addEventListener('click', async function () {
        BD.snapshot();
        BD.state = BD.defaultState();
        await BD.mediaClear();
        BD.saveState('Cleared all plant data.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };

  /* ---- Navigation & Chrome ---- */
  BD.showLanding = function () {
    BD.$('landing-view').classList.remove('hidden');
    BD.$('app-view').classList.add('hidden');
  };

  BD.showApp = function () {
    BD.$('landing-view').classList.add('hidden');
    BD.$('app-view').classList.remove('hidden');
    BD.renderAll();
  };

  BD.setTab = function (tab) {
    BD.activeTab = tab;
    document.querySelectorAll('#main-tabs .tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    BD.renderActiveTab();
  };

  BD.updateChrome = function () {
    const pName = BD.$('topbar-plant-name');
    if (pName) pName.textContent = (BD.state.plant && BD.state.plant.name) || 'No plant set';
    const setCnt = function (id, n) { const el = BD.$(id); if (el) el.textContent = String(n); };
    setCnt('cnt-permits', BD.state.permits.filter(function (p) { return p.status === 'Open'; }).length);
    setCnt('cnt-requests', BD.state.requests.filter(function (r) { return r.status !== 'Signed off'; }).length);
    setCnt('cnt-roster', BD.state.roster.length);
    setCnt('cnt-equipment', BD.state.equipment.length);
    setCnt('cnt-mro', BD.state.parts.length);

    const proBtn = BD.$('app-pro-btn');
    if (proBtn) {
      if (BD.isPro()) {
        proBtn.textContent = 'Pro Unlocked ✓';
        proBtn.classList.remove('btn-primary');
        proBtn.classList.add('btn-ok');
      } else {
        proBtn.textContent = 'Unlock Pro · ' + (BD.CFG.PRICE_DISPLAY || '$49');
        proBtn.classList.add('btn-primary');
        proBtn.classList.remove('btn-ok');
      }
    }
    updateReviewPrompt();
  };

  BD.renderActiveTab = function () {
    const root = BD.$('tab-content');
    if (!root) return;
    if (BD.activeTab === 'dashboard') renderDashboard(root);
    else if (BD.activeTab === 'permits') BD.renderPermits(root);
    else if (BD.activeTab === 'requests') BD.renderRequests(root);
    else if (BD.activeTab === 'roster') BD.renderRoster(root);
    else if (BD.activeTab === 'equipment') BD.renderEquipment(root);
    else if (BD.activeTab === 'mro') BD.renderMro(root);
  };

  BD.renderAll = function () {
    BD.updateChrome();
    BD.renderActiveTab();
  };

  /* ---- Boot & URL Parameters ---- */
  async function boot() {
    BD.applyTheme();

    // Wire landing & app chrome buttons
    const openAppHandler = function () {
      BD.showApp();
      if (!BD.state.onboarded && BD.state.permits.length === 0 && BD.state.roster.length === 0) {
        BD.openWizardModal();
      }
    };
    ['landing-open-btn', 'hero-open-btn', 'pricing-free-btn'].forEach(function (id) {
      const el = BD.$(id);
      if (el) el.addEventListener('click', openAppHandler);
    });
    ['landing-sample-btn', 'hero-sample-btn', 'app-sample-btn'].forEach(function (id) {
      const el = BD.$(id);
      if (el) el.addEventListener('click', function () { BD.loadSamplePlant(); });
    });
    ['landing-theme-btn', 'app-theme-btn'].forEach(function (id) {
      const el = BD.$(id);
      if (el) el.addEventListener('click', BD.toggleTheme);
    });
    ['pricing-pro-btn', 'app-pro-btn'].forEach(function (id) {
      const el = BD.$(id);
      if (el) el.addEventListener('click', function () { BD.openProModal(); });
    });

    BD.$('app-home-btn').addEventListener('click', BD.showLanding);
    BD.$('app-wizard-btn').addEventListener('click', BD.openWizardModal);
    BD.$('app-backup-btn').addEventListener('click', BD.openBackupModal);
    if (BD.$('app-help-btn')) BD.$('app-help-btn').addEventListener('click', BD.openHelpModal);
    if (BD.$('copy-unlock-code-btn')) BD.$('copy-unlock-code-btn').addEventListener('click', function () {
      const c = (BD.$('saved-unlock-code') && BD.$('saved-unlock-code').textContent) || BD.getSavedUnlockCode();
      if (c && navigator.clipboard) { navigator.clipboard.writeText(c).then(function () { BD.showToast('Unlock code copied.', false); }).catch(function () {}); }
    });
    if (BD.$('copy-restore-link-btn')) BD.$('copy-restore-link-btn').addEventListener('click', function () {
      const c = (BD.$('saved-unlock-code') && BD.$('saved-unlock-code').textContent) || BD.getSavedUnlockCode();
      if (c && navigator.clipboard) {
        const url = location.origin + location.pathname + '?unlock=' + encodeURIComponent(c);
        navigator.clipboard.writeText(url).then(function () { BD.showToast('Restore link copied — bookmark it for another device.', false); }).catch(function () {});
      }
    });
    BD.$('toast-undo-btn').addEventListener('click', BD.undoLast);
    BD.$('dismiss-unlock-banner').addEventListener('click', function () {
      BD.$('unlock-code-banner').classList.add('hidden');
    });
    BD.$('review-dismiss-btn').addEventListener('click', BD.dismissReviewPrompt);
    BD.$('review-link').addEventListener('click', BD.dismissReviewPrompt);

    document.querySelectorAll('#main-tabs .tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        BD.setTab(btn.getAttribute('data-tab'));
      });
    });

    // Live permit countdown ticker
    setInterval(BD.updatePermitCountdowns, 30000);

    // Handle URL query params (?unlock=, ?request=, ?part=)
    const params = new URLSearchParams(window.location.search);
    const unlock = window.__MC_PENDING_UNLOCK || params.get('unlock'); window.__MC_PENDING_UNLOCK = null;
    const reqParam = params.get('request');
    const partParam = params.get('part');

    if (unlock) {
      const ok = await BD.tryUnlockCode(unlock);
      params.delete('unlock');
      const cleanUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
      try { window.history.replaceState({}, '', cleanUrl); } catch (_) {}
      BD.showApp();
      if (ok) showUnlockSuccess(unlock.trim().toUpperCase());
      else BD.showToast('Unlock code in link was not recognized.', false);
    } else if (reqParam) {
      const parts = reqParam.split('|');
      BD.showApp();
      BD.setTab('requests');
      BD.openRequestModal(null, {
        area: parts[0] || '',
        colLine: parts[1] || '',
        equipmentId: parts[2] || ''
      });
    } else if (partParam) {
      BD.showApp();
      BD.setTab('mro');
      const found = BD.state.parts.find(function (p) {
        return p.partNo.toLowerCase() === partParam.toLowerCase();
      });
      if (found) BD.openPartQuickModal(found);
      else BD.openPartModal({ partNo: partParam, desc: '', mfr: '', mfrPartNo: '', unit: 'ea', unitCost: 0, supplier: '', stockroom: 'Main Crib', bin: '', cage: '', qty: 0, min: 1, max: 5, criticalEquipmentId: '' });
    } else {
      BD.updateChrome();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
