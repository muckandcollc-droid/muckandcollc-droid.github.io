/* BayDesk — permits.js: Safety Permits live board, general templates, drawn signatures, countdown & expiry */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  const DISCLAIMER = 'General template — follow your site\'s permit program and applicable regulations.';

  BD.PERMIT_TEMPLATES = {
    'Hot Work': [
      'Combustibles cleared or shielded within 35 ft',
      'Fire extinguisher staged at work point',
      'Fire watch assigned for work and post-work period',
      'Floor openings / ducts covered against sparks',
      'Sprinkler / fire alarm status verified with plant'
    ],
    'Confined Space': [
      'Atmospheric test completed (O2, LEL, CO, H2S)',
      'Dedicated attendant stationed outside entry',
      'Forced ventilation running and verified',
      'Energy / line isolation verified before entry',
      'Rescue plan and communication check confirmed'
    ],
    'LOTO': [
      'All energy sources identified (electrical, pneumatic, hydraulic, gravity)',
      'Affected personnel notified prior to shutdown',
      'Personal locks and tags applied by each worker',
      'Stored energy bled, drained, or mechanically blocked',
      'Zero-energy try-out verified before work begins'
    ],
    'Work at Heights': [
      'Full-body harness and lanyard / SRL inspected',
      'Rated anchor point or guardrail verified',
      'Aerial lift / scaffold pre-use inspection complete',
      'Drop zone barricaded below work area',
      'Tool tethers used where overhead hazards exist'
    ],
    'Excavation': [
      'Underground utilities located and marked',
      'Soil conditions and benching / shoring reviewed',
      'Safe entry / exit ladder within 25 ft',
      'Spoil pile kept back from trench edge',
      'Barricades and signage posted around perimeter'
    ]
  };

  let permitFilter = 'all';

  BD.formatCountdown = function (expiresIso, status) {
    if (status === 'Closed') return { text: 'CLOSED', cls: 'badge-ok', expired: false };
    const diff = new Date(expiresIso).getTime() - Date.now();
    if (isNaN(diff)) return { text: '—', cls: 'badge-info', expired: false };
    if (diff <= 0) {
      const overMin = Math.floor(Math.abs(diff) / 60000);
      const h = Math.floor(overMin / 60);
      const m = overMin % 60;
      return { text: 'EXPIRED ' + (h ? h + 'h ' : '') + m + 'm ago', cls: 'badge-danger', expired: true };
    }
    const mins = Math.ceil(diff / 60000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const cls = mins <= 45 ? 'badge-warn' : 'badge-accent';
    return { text: String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ' LEFT', cls: cls, expired: false };
  };

  BD.updatePermitCountdowns = function () {
    document.querySelectorAll('[data-permit-countdown]').forEach(function (el) {
      const id = el.getAttribute('data-permit-countdown');
      const p = BD.state.permits.find(function (x) { return x.id === id; });
      if (!p) return;
      const cd = BD.formatCountdown(p.expiresAt, p.status);
      el.textContent = cd.text;
      el.className = 'badge countdown ' + cd.cls;
      const card = el.closest('.item-card');
      if (card) card.classList.toggle('is-expired', cd.expired);
    });
  };

  function exportPermitsCsv() {
    if (!BD.requirePro('CSV Permits Export')) return;
    const header = ['PermitID', 'Type', 'Area', 'ColumnLine', 'Contractor', 'IssuedBy', 'FireWatch', 'Status', 'ExpiresAt', 'Scope', 'CreatedAt'];
    const lines = [header.join(',')].concat(BD.state.permits.map(function (p) {
      return [p.id, p.type, p.area, p.colLine, p.contractor, p.issuedBy, p.fireWatch, p.status, p.expiresAt, p.scope, p.createdAt].map(BD.csvCell).join(',');
    }));
    BD.downloadText('BayDesk-Permits-' + BD.todayIso(0) + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
    BD.showToast('Exported ' + BD.state.permits.length + ' permits to CSV.', false);
  }

  BD.renderPermits = function (container) {
    const all = BD.state.permits;
    const open = all.filter(function (p) { return p.status === 'Open'; });
    const expired = open.filter(function (p) { return new Date(p.expiresAt).getTime() <= Date.now(); });
    const closed = all.filter(function (p) { return p.status === 'Closed'; });

    const list = all.filter(function (p) {
      if (permitFilter === 'open') return p.status === 'Open';
      if (permitFilter === 'expired') return p.status === 'Open' && new Date(p.expiresAt).getTime() <= Date.now();
      if (permitFilter === 'closed') return p.status === 'Closed';
      return true;
    }).sort(function (a, b) {
      if (a.status !== b.status) return a.status === 'Open' ? -1 : 1;
      return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
    });

    container.innerHTML =
      '<div class="view-header">' +
        '<div><h2>Safety Permits Board</h2><p class="muted">Live shift permits with drawn issuer &amp; receiver sign-offs. Shift ends at <strong class="mono">' + BD.esc(BD.state.plant.shiftEnd || '18:00') + '</strong>.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="btn-permits-csv">Export CSV</button>' +
          '<button type="button" class="btn btn-sm" id="btn-shift-time">Shift End: ' + BD.esc(BD.state.plant.shiftEnd || '18:00') + '</button>' +
          '<button type="button" class="btn btn-primary" id="btn-new-permit">+ New Permit</button>' +
        '</div>' +
      '</div>' +
      '<div class="notice-disclaimer">' + BD.esc(DISCLAIMER) + '</div>' +
      '<div class="filter-bar">' +
        '<button type="button" class="btn btn-sm ' + (permitFilter === 'all' ? 'btn-primary' : '') + '" data-pf="all">All (' + all.length + ')</button>' +
        '<button type="button" class="btn btn-sm ' + (permitFilter === 'open' ? 'btn-primary' : '') + '" data-pf="open">Open (' + open.length + ')</button>' +
        '<button type="button" class="btn btn-sm ' + (permitFilter === 'expired' ? 'btn-danger' : '') + '" data-pf="expired">Expired (' + expired.length + ')</button>' +
        '<button type="button" class="btn btn-sm ' + (permitFilter === 'closed' ? 'btn-primary' : '') + '" data-pf="closed">Closed (' + closed.length + ')</button>' +
      '</div>' +
      (list.length === 0
        ? '<div class="empty-state"><h3>No safety permits yet</h3><p>Create a Hot Work, Confined Space, LOTO, Work at Heights, or Excavation permit with drawn signatures.</p><button type="button" class="btn btn-primary" id="empty-new-permit">+ Create First Permit</button></div>'
        : '<div class="cards-grid">' + list.map(renderPermitCard).join('') + '</div>');

    BD.$('btn-new-permit').addEventListener('click', function () { BD.openPermitModal(null); });
    const empBtn = BD.$('empty-new-permit');
    if (empBtn) empBtn.addEventListener('click', function () { BD.openPermitModal(null); });
    BD.$('btn-shift-time').addEventListener('click', openShiftEndModal);
    BD.$('btn-permits-csv').addEventListener('click', exportPermitsCsv);

    container.querySelectorAll('[data-pf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        permitFilter = btn.getAttribute('data-pf');
        BD.renderPermits(container);
      });
    });

    container.querySelectorAll('[data-permit-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-permit-act');
        const id = btn.getAttribute('data-id');
        const p = BD.state.permits.find(function (x) { return x.id === id; });
        if (!p) return;
        if (act === 'edit') BD.openPermitModal(p);
        else if (act === 'close') closePermit(p);
        else if (act === 'extend') extendPermit(p);
        else if (act === 'pdf') BD.exportPermitPdf(p);
        else if (act === 'delete') deletePermit(p);
      });
    });
  };

  function renderPermitCard(p) {
    const cd = BD.formatCountdown(p.expiresAt, p.status);
    const doneCnt = (p.checklist || []).filter(function (c) { return c.done; }).length;
    const totCnt = (p.checklist || []).length;
    return (
      '<article class="item-card ' + (cd.expired ? 'is-expired' : '') + '" data-permit-id="' + BD.esc(p.id) + '">' +
        '<div class="item-card-top">' +
          '<div>' +
            '<div class="item-title">' + BD.esc(p.type) + ' · ' + BD.esc(p.area || 'Plant') + (p.colLine ? ' / Col ' + BD.esc(p.colLine) : '') + '</div>' +
            '<div class="item-meta mono">' + BD.esc(p.number || p.id) + ' · Start ' + BD.esc(BD.fmtDateTime(p.startTime)) + ' · Exp ' + BD.esc(BD.fmtDateTime(p.expiresAt)) + '</div>' +
          '</div>' +
          '<span class="badge countdown ' + cd.cls + '" data-permit-countdown="' + BD.esc(p.id) + '">' + BD.esc(cd.text) + '</span>' +
        '</div>' +
        '<p style="margin:8px 0">' + BD.esc(p.scope) + '</p>' +
        '<div class="item-meta">Crew: <strong>' + BD.esc(p.crew || '—') + '</strong> · Checklist: <strong>' + doneCnt + '/' + totCnt + '</strong></div>' +
        '<div class="item-meta">Issuer: ' + BD.esc(p.issuerName || '—') + (p.issuerSigId ? ' ✓' : '') + ' · Receiver: ' + BD.esc(p.receiverName || '—') + (p.receiverSigId ? ' ✓' : '') + '</div>' +
        '<div class="item-actions">' +
          (p.status === 'Open'
            ? '<button type="button" class="btn btn-sm btn-ok" data-permit-act="close" data-id="' + BD.esc(p.id) + '">Close Out</button>' +
              '<button type="button" class="btn btn-sm" data-permit-act="extend" data-id="' + BD.esc(p.id) + '">+2h Extend</button>'
            : '') +
          '<button type="button" class="btn btn-sm" data-permit-act="pdf" data-id="' + BD.esc(p.id) + '">PDF</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-permit-act="edit" data-id="' + BD.esc(p.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-permit-act="delete" data-id="' + BD.esc(p.id) + '">Delete</button>' +
        '</div>' +
      '</article>'
    );
  }

  function openShiftEndModal() {
    const body =
      '<div class="field"><label for="shift-end-input">Default Shift End Time (new permits expire here)</label>' +
      '<input type="time" id="shift-end-input" value="' + BD.esc(BD.state.plant.shiftEnd || '18:00') + '"></div>';
    const foot = '<button type="button" class="btn btn-primary" id="save-shift-end">Save Shift End</button>';
    BD.openModal('Configure Shift End', body, foot, function () {
      BD.$('save-shift-end').addEventListener('click', function () {
        BD.snapshot();
        BD.state.plant.shiftEnd = BD.$('shift-end-input').value || '18:00';
        BD.saveState('Updated default shift end time.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  }

  function closePermit(p) {
    BD.snapshot();
    p.status = 'Closed';
    p.closedAt = new Date().toISOString();
    BD.saveState('Closed permit ' + (p.number || p.id) + '.');
    BD.renderAll();
  }

  function extendPermit(p) {
    BD.snapshot();
    const base = Math.max(Date.now(), new Date(p.expiresAt).getTime() || Date.now());
    p.expiresAt = new Date(base + 2 * 3600000).toISOString();
    BD.saveState('Extended permit ' + (p.number || p.id) + ' by 2 hours.');
    BD.renderAll();
  }

  function deletePermit(p) {
    BD.snapshot();
    BD.state.permits = BD.state.permits.filter(function (x) { return x.id !== p.id; });
    BD.saveState('Deleted permit ' + (p.number || p.id) + '.');
    BD.renderAll();
  }

  BD.openPermitModal = async function (existing) {
    if (!existing && !BD.checkLimit('permits')) return;
    const isEdit = !!existing;
    const p = existing || {
      number: 'PTW-' + new Date().getFullYear() + '-' + String(100 + BD.state.permits.length + 1),
      type: 'Hot Work',
      area: (BD.state.plant.areas && BD.state.plant.areas[0]) || 'General Assembly',
      colLine: '',
      scope: '',
      crew: '',
      startTime: new Date().toISOString(),
      expiresAt: BD.shiftEndIso(),
      status: 'Open',
      issuerName: '',
      receiverName: '',
      checklist: BD.PERMIT_TEMPLATES['Hot Work'].map(function (t) { return { text: t, done: false }; })
    };

    const issuerSigData = existing && existing.issuerSigId ? await BD.mediaGet(existing.issuerSigId) : null;
    const receiverSigData = existing && existing.receiverSigId ? await BD.mediaGet(existing.receiverSigId) : null;

    const typeOptions = Object.keys(BD.PERMIT_TEMPLATES).map(function (t) {
      return '<option value="' + BD.esc(t) + '"' + (p.type === t ? ' selected' : '') + '>' + BD.esc(t) + '</option>';
    }).join('');

    const areasList = (BD.state.plant.areas || []).map(function (a) {
      return '<option value="' + BD.esc(a) + '">';
    }).join('');

    const body =
      '<div class="notice-disclaimer">' + BD.esc(DISCLAIMER) + '</div>' +
      '<div class="form-grid">' +
        '<div class="field"><label for="pm-type">Permit Type</label><select id="pm-type">' + typeOptions + '</select></div>' +
        '<div class="field"><label for="pm-num">Permit #</label><input id="pm-num" value="' + BD.esc(p.number) + '"></div>' +
        '<div class="field"><label for="pm-area">Plant Area</label><input id="pm-area" list="plant-areas-dl" value="' + BD.esc(p.area) + '"><datalist id="plant-areas-dl">' + areasList + '</datalist></div>' +
        '<div class="field"><label for="pm-col">Column Line</label><input id="pm-col" placeholder="e.g. K-14" value="' + BD.esc(p.colLine) + '"></div>' +
        '<div class="field"><label for="pm-start">Start Time</label><input type="datetime-local" id="pm-start" value="' + BD.toLocalInputVal(p.startTime) + '"></div>' +
        '<div class="field"><label for="pm-exp">Expires (Shift End)</label><input type="datetime-local" id="pm-exp" value="' + BD.toLocalInputVal(p.expiresAt) + '"></div>' +
        '<div class="field form-full"><label for="pm-crew">Assigned Crew</label><input id="pm-crew" placeholder="Names of crew members" value="' + BD.esc(p.crew) + '"></div>' +
        '<div class="field form-full"><label for="pm-scope">Scope of Work</label><textarea id="pm-scope" rows="2" placeholder="Describe hot work, LOTO isolation, confined space entry, etc.">' + BD.esc(p.scope) + '</textarea></div>' +
        '<div class="field form-full"><label>Pre-Work Checklist</label><div id="pm-checklist" class="checklist-box"></div></div>' +
        '<div class="field"><label for="pm-issuer">Issuer Name</label><input id="pm-issuer" placeholder="Area supervisor / issuer" value="' + BD.esc(p.issuerName) + '"></div>' +
        '<div class="field"><label for="pm-receiver">Receiver Name</label><input id="pm-receiver" placeholder="Contractor lead / receiver" value="' + BD.esc(p.receiverName) + '"></div>' +
        '<div class="field"><label>Issuer Signature (draw)</label><div class="sig-box"><canvas id="sig-issuer" class="sig-canvas"></canvas><div class="sig-bar"><span>Sign with finger, stylus, or mouse</span><button type="button" class="btn btn-sm btn-ghost" id="clr-sig-issuer">Clear</button></div></div></div>' +
        '<div class="field"><label>Receiver Signature (draw)</label><div class="sig-box"><canvas id="sig-receiver" class="sig-canvas"></canvas><div class="sig-bar"><span>Sign with finger, stylus, or mouse</span><button type="button" class="btn btn-sm btn-ghost" id="clr-sig-receiver">Clear</button></div></div></div>' +
      '</div>';

    const foot =
      '<button type="button" class="btn" id="pm-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="pm-save">' + (isEdit ? 'Save Permit' : 'Issue Permit') + '</button>';

    BD.openModal(isEdit ? 'Edit Safety Permit' : 'New Safety Permit', body, foot, function () {
      let currentChecks = (p.checklist || []).map(function (c) { return { text: c.text, done: !!c.done }; });

      function drawChecks() {
        const box = BD.$('pm-checklist');
        box.innerHTML = currentChecks.map(function (c, i) {
          return '<label class="checklist-item"><input type="checkbox" data-chk="' + i + '"' + (c.done ? ' checked' : '') + '> <span>' + BD.esc(c.text) + '</span></label>';
        }).join('');
        box.querySelectorAll('[data-chk]').forEach(function (cb) {
          cb.addEventListener('change', function () {
            currentChecks[Number(cb.getAttribute('data-chk'))].done = cb.checked;
          });
        });
      }
      drawChecks();

      BD.$('pm-type').addEventListener('change', function () {
        const t = BD.$('pm-type').value;
        currentChecks = (BD.PERMIT_TEMPLATES[t] || []).map(function (txt) { return { text: txt, done: false }; });
        drawChecks();
      });

      const issuerPad = BD.initSigPad(BD.$('sig-issuer'), issuerSigData);
      const receiverPad = BD.initSigPad(BD.$('sig-receiver'), receiverSigData);
      BD.$('clr-sig-issuer').addEventListener('click', function () { issuerPad.clear(); });
      BD.$('clr-sig-receiver').addEventListener('click', function () { receiverPad.clear(); });
      BD.$('pm-cancel').addEventListener('click', BD.closeModal);

      BD.$('pm-save').addEventListener('click', async function () {
        const scope = BD.$('pm-scope').value.trim();
        if (!scope) { BD.showToast('Please enter a scope of work.', false); return; }
        BD.snapshot();
        const rec = isEdit ? existing : { id: BD.uid('pm'), status: 'Open' };
        rec.number = BD.$('pm-num').value.trim() || rec.id;
        rec.type = BD.$('pm-type').value;
        rec.area = BD.$('pm-area').value.trim();
        rec.colLine = BD.$('pm-col').value.trim();
        rec.scope = scope;
        rec.crew = BD.$('pm-crew').value.trim();
        rec.startTime = new Date(BD.$('pm-start').value).toISOString();
        rec.expiresAt = new Date(BD.$('pm-exp').value).toISOString();
        rec.checklist = currentChecks;
        rec.issuerName = BD.$('pm-issuer').value.trim();
        rec.receiverName = BD.$('pm-receiver').value.trim();

        if (!issuerPad.isEmpty()) {
          rec.issuerSigId = rec.issuerSigId || BD.uid('sig');
          await BD.mediaPut(rec.issuerSigId, issuerPad.toDataURL());
        }
        if (!receiverPad.isEmpty()) {
          rec.receiverSigId = rec.receiverSigId || BD.uid('sig');
          await BD.mediaPut(rec.receiverSigId, receiverPad.toDataURL());
        }

        if (!isEdit) BD.state.permits.unshift(rec);
        BD.saveState(isEdit ? 'Updated permit ' + rec.number + '.' : 'Issued permit ' + rec.number + '.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };
})();
