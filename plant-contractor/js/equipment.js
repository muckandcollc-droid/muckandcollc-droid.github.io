/* BayDesk — equipment.js: Equipment Log, downtime events & MTTR, PM checklists, parts cost & QR */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  const EQ_TYPES = ['Conveyor', 'ASRS', 'Robot', 'Crane / Hoist', 'Press', 'Other'];

  function exportEquipmentCsv() {
    if (!BD.requirePro('CSV Equipment Export')) return;
    const header = ['ID', 'Tag', 'Name', 'Type', 'Area', 'ColumnLine', 'Serial', 'Status', 'DowntimeEvents', 'TotalDowntimeMin'];
    const lines = [header.join(',')].concat(BD.state.equipment.map(function (eq) {
      const dts = eq.downtimes || [];
      const mins = dts.reduce(function (s, d) { return s + (Number(d.minutes) || 0); }, 0);
      return [eq.id, eq.tag, eq.name, eq.type, eq.area, eq.colLine, eq.serial, eq.status, dts.length, mins].map(BD.csvCell).join(',');
    }));
    BD.downloadText('BayDesk-Equipment-' + BD.todayIso(0) + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
    BD.showToast('Exported ' + BD.state.equipment.length + ' equipment records to CSV.', false);
  }

  BD.renderEquipment = function (container) {
    const eqs = BD.state.equipment;
    const stats = BD.plantMttr();

    container.innerHTML =
      '<div class="view-header">' +
        '<div><h2>Equipment &amp; Downtime Log</h2><p class="muted">Track conveyors, ASRS, robots, cranes, presses, downtime MTTR, PM checklists, and MRO parts cost.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="btn-equipment-csv">Export CSV</button>' +
          '<button type="button" class="btn btn-primary" id="btn-new-eq">+ Add Equipment</button>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">Tracked Assets</div><div class="kpi-val">' + eqs.length + '</div><div class="kpi-sub">Conveyors, ASRS, robots, presses</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Plant MTTR</div><div class="kpi-val" id="kpi-plant-mttr">' + stats.mttrMin + 'm</div><div class="kpi-sub">' + stats.count + ' recorded downtime events</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Downtime (7 Days)</div><div class="kpi-val">' + stats.weekMin + 'm</div><div class="kpi-sub">Total all-time: ' + stats.totalMin + 'm</div></div>' +
      '</div>' +
      (eqs.length === 0
        ? '<div class="empty-state"><h3>No equipment logged yet</h3><p>Add conveyors, ASRS cranes, weld robots, or presses to track downtime, MTTR, PMs, and issued parts cost.</p><button type="button" class="btn btn-primary" id="empty-new-eq">+ Add First Equipment</button></div>'
        : '<div class="cards-grid">' + eqs.map(renderEqCard).join('') + '</div>');

    BD.$('btn-new-eq').addEventListener('click', function () { BD.openEquipmentModal(null); });
    BD.$('btn-equipment-csv').addEventListener('click', exportEquipmentCsv);
    const emp = BD.$('empty-new-eq');
    if (emp) emp.addEventListener('click', function () { BD.openEquipmentModal(null); });

    container.querySelectorAll('[data-eq-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-eq-act');
        const id = btn.getAttribute('data-id');
        const eq = BD.state.equipment.find(function (x) { return x.id === id; });
        if (!eq) return;
        if (act === 'downtime') BD.openDowntimeModal(eq);
        else if (act === 'pm') openPmModal(eq);
        else if (act === 'qr') {
          const baseUrl = window.location.origin + window.location.pathname;
          const target = baseUrl + '?request=' + encodeURIComponent((eq.area || 'Plant') + '|' + (eq.colLine || '') + '|' + eq.id);
          BD.openQrModal(eq.name, (eq.area || '') + ' / Col ' + (eq.colLine || '—') + ' · Pre-fills work request', target);
        }
        else if (act === 'edit') BD.openEquipmentModal(eq);
        else if (act === 'delete') {
          BD.snapshot();
          BD.state.equipment = BD.state.equipment.filter(function (x) { return x.id !== id; });
          BD.saveState('Deleted equipment ' + eq.name + '.');
          BD.renderAll();
        }
      });
    });
  };

  function renderEqCard(eq) {
    const dt = BD.equipmentDowntimeStats(eq);
    const partsCost = BD.equipmentPartsCost(eq.id);
    const pmDays = BD.daysUntil(eq.pmDue);
    const pmCls = pmDays !== null && pmDays < 0 ? 'badge-danger' : (pmDays !== null && pmDays <= 7 ? 'badge-warn' : 'badge-ok');
    const pmDone = (eq.pmChecklist || []).filter(function (c) { return c.done; }).length;
    const pmTot = (eq.pmChecklist || []).length;

    const critLow = BD.state.parts.filter(function (p) {
      return p.criticalEquipmentId === eq.id && Number(p.qty) < Number(p.min);
    });

    const recentDt = (eq.downtime || []).slice(0, 2).map(function (ev) {
      const mins = ev.start && ev.stop ? Math.round(Math.max(0, (new Date(ev.stop).getTime() - new Date(ev.start).getTime()) / 60000)) : 0;
      return '<div class="item-meta" style="margin-top:4px">• <strong>' + mins + 'm</strong> — ' + BD.esc(ev.cause) + ' (' + BD.esc(ev.who || '—') + ')</div>';
    }).join('');

    return (
      '<article class="item-card" data-eq-id="' + BD.esc(eq.id) + '">' +
        '<div class="item-card-top">' +
          '<div>' +
            '<div class="item-title">' + BD.esc(eq.name) + '</div>' +
            '<div class="item-meta">' + BD.esc(eq.type) + ' · ' + BD.esc(eq.area || '—') + (eq.colLine ? ' / Col ' + BD.esc(eq.colLine) : '') + (eq.serial ? ' · SN ' + BD.esc(eq.serial) : '') + '</div>' +
          '</div>' +
          '<span class="badge ' + pmCls + '">PM ' + (pmDays !== null && pmDays < 0 ? 'OVERDUE' : BD.esc(BD.fmtDate(eq.pmDue))) + '</span>' +
        '</div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;margin:10px 0;font-size:0.9rem">' +
          '<span>MTTR: <strong class="mono" data-eq-mttr="' + BD.esc(eq.id) + '">' + dt.mttrMin + 'm</strong></span>' +
          '<span>Downtime: <strong class="mono">' + dt.totalMin + 'm</strong> (' + dt.count + ')</span>' +
          '<span>Parts Cost: <strong class="mono" data-eq-parts-cost="' + BD.esc(eq.id) + '">' + BD.fmtMoney(partsCost) + '</strong></span>' +
          '<span>PM: <strong>' + pmDone + '/' + pmTot + '</strong></span>' +
        '</div>' +
        (critLow.length
          ? '<div class="banner banner-warn" style="padding:8px 10px;margin:6px 0;font-size:0.84rem">⚠ Critical spare below min: ' + critLow.map(function (p) { return BD.esc(p.partNo) + ' (' + p.qty + '/' + p.min + ')'; }).join(', ') + '</div>'
          : '') +
        recentDt +
        '<div class="item-actions">' +
          '<button type="button" class="btn btn-sm btn-primary" data-eq-act="downtime" data-id="' + BD.esc(eq.id) + '">+ Log Downtime</button>' +
          '<button type="button" class="btn btn-sm" data-eq-act="pm" data-id="' + BD.esc(eq.id) + '">PM Checklist</button>' +
          '<button type="button" class="btn btn-sm" data-eq-act="qr" data-id="' + BD.esc(eq.id) + '">QR</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-eq-act="edit" data-id="' + BD.esc(eq.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-eq-act="delete" data-id="' + BD.esc(eq.id) + '">Delete</button>' +
        '</div>' +
      '</article>'
    );
  }

  BD.openDowntimeModal = function (eq) {
    const nowIso = new Date().toISOString();
    const earlierIso = new Date(Date.now() - 45 * 60000).toISOString();
    const body =
      '<p style="margin-top:0"><strong>' + BD.esc(eq.name) + '</strong></p>' +
      '<div class="form-grid">' +
        '<div class="field"><label for="dt-start">Downtime Start</label><input type="datetime-local" id="dt-start" value="' + BD.toLocalInputVal(earlierIso) + '"></div>' +
        '<div class="field"><label for="dt-stop">Downtime Stop</label><input type="datetime-local" id="dt-stop" value="' + BD.toLocalInputVal(nowIso) + '"></div>' +
        '<div class="field form-full"><label for="dt-cause">Cause / Fault</label><input id="dt-cause" placeholder="e.g. Seized roller bearing, sensor fault"></div>' +
        '<div class="field form-full"><label for="dt-fix">Corrective Fix</label><input id="dt-fix" placeholder="e.g. Replaced bearing and realigned"></div>' +
        '<div class="field form-full"><label for="dt-who">Tech / Contractor</label><input id="dt-who" placeholder="Name"></div>' +
      '</div>';
    const foot =
      '<button type="button" class="btn" id="dt-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="dt-save">Log Downtime</button>';
    BD.openModal('Log Equipment Downtime', body, foot, function () {
      BD.$('dt-cancel').addEventListener('click', BD.closeModal);
      BD.$('dt-save').addEventListener('click', function () {
        const start = new Date(BD.$('dt-start').value).toISOString();
        const stop = new Date(BD.$('dt-stop').value).toISOString();
        const cause = BD.$('dt-cause').value.trim();
        if (!cause) { BD.showToast('Please enter a cause.', false); return; }
        BD.snapshot();
        eq.downtime = eq.downtime || [];
        eq.downtime.unshift({
          id: BD.uid('dt'),
          start: start,
          stop: stop,
          cause: cause,
          fix: BD.$('dt-fix').value.trim(),
          who: BD.$('dt-who').value.trim()
        });
        BD.saveState('Logged downtime event on ' + eq.name + '.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };

  function openPmModal(eq) {
    const items = (eq.pmChecklist || []).map(function (c) { return { text: c.text, done: !!c.done }; });
    const body =
      '<div class="field" style="margin-bottom:10px"><label for="pm-due-in">Next PM Due Date</label><input type="date" id="pm-due-in" value="' + BD.esc(eq.pmDue || BD.todayIso(14)) + '"></div>' +
      '<div id="eq-pm-list" class="checklist-box"></div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><input id="eq-pm-new" placeholder="Add PM step..." style="flex:1;min-height:48px;padding:0 12px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink)"><button type="button" class="btn" id="eq-pm-add">Add</button></div>';
    const foot =
      '<button type="button" class="btn" id="eq-pm-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="eq-pm-save">Save PM</button>';
    BD.openModal('PM Checklist — ' + eq.name, body, foot, function () {
      function draw() {
        const box = BD.$('eq-pm-list');
        box.innerHTML = items.length ? items.map(function (c, i) {
          return '<label class="checklist-item"><input type="checkbox" data-pmi="' + i + '"' + (c.done ? ' checked' : '') + '> <span>' + BD.esc(c.text) + '</span></label>';
        }).join('') : '<div class="muted">No PM steps yet.</div>';
        box.querySelectorAll('[data-pmi]').forEach(function (cb) {
          cb.addEventListener('change', function () { items[Number(cb.getAttribute('data-pmi'))].done = cb.checked; });
        });
      }
      draw();
      BD.$('eq-pm-add').addEventListener('click', function () {
        const t = BD.$('eq-pm-new').value.trim();
        if (!t) return;
        items.push({ text: t, done: false });
        BD.$('eq-pm-new').value = '';
        draw();
      });
      BD.$('eq-pm-cancel').addEventListener('click', BD.closeModal);
      BD.$('eq-pm-save').addEventListener('click', function () {
        BD.snapshot();
        eq.pmDue = BD.$('pm-due-in').value;
        eq.pmChecklist = items;
        BD.saveState('Saved PM checklist for ' + eq.name + '.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  }

  BD.openEquipmentModal = function (existing) {
    if (!existing && !BD.checkLimit('equipment')) return;
    const isEdit = !!existing;
    const eq = existing || { name: '', type: 'Conveyor', area: (BD.state.plant.areas && BD.state.plant.areas[0]) || 'General Assembly', colLine: '', serial: '', pmDue: BD.todayIso(14), pmChecklist: [], downtime: [] };
    const body =
      '<div class="form-grid">' +
        '<div class="field form-full"><label for="eq-name">Equipment Name</label><input id="eq-name" placeholder="e.g. Final Line Overhead Conveyor #3" value="' + BD.esc(eq.name) + '"></div>' +
        '<div class="field"><label for="eq-type">Type</label><select id="eq-type">' + EQ_TYPES.map(function (t) { return '<option' + (eq.type === t ? ' selected' : '') + '>' + BD.esc(t) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="eq-serial">Asset / Serial #</label><input id="eq-serial" value="' + BD.esc(eq.serial || '') + '"></div>' +
        '<div class="field"><label for="eq-area">Plant Area</label><input id="eq-area" value="' + BD.esc(eq.area || '') + '"></div>' +
        '<div class="field"><label for="eq-col">Column Line</label><input id="eq-col" placeholder="e.g. K-14" value="' + BD.esc(eq.colLine || '') + '"></div>' +
        '<div class="field form-full"><label for="eq-pm">Next PM Due Date</label><input type="date" id="eq-pm" value="' + BD.esc(eq.pmDue || BD.todayIso(14)) + '"></div>' +
      '</div>';
    const foot =
      '<button type="button" class="btn" id="eq-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="eq-save">' + (isEdit ? 'Save Equipment' : 'Add Equipment') + '</button>';
    BD.openModal(isEdit ? 'Edit Equipment' : 'Add Equipment', body, foot, function () {
      BD.$('eq-cancel').addEventListener('click', BD.closeModal);
      BD.$('eq-save').addEventListener('click', function () {
        const name = BD.$('eq-name').value.trim();
        if (!name) { BD.showToast('Please enter an equipment name.', false); return; }
        BD.snapshot();
        const rec = isEdit ? existing : { id: BD.uid('eq'), pmChecklist: [], downtime: [] };
        rec.name = name;
        rec.type = BD.$('eq-type').value;
        rec.serial = BD.$('eq-serial').value.trim();
        rec.area = BD.$('eq-area').value.trim();
        rec.colLine = BD.$('eq-col').value.trim();
        rec.pmDue = BD.$('eq-pm').value;
        if (!isEdit) BD.state.equipment.unshift(rec);
        BD.saveState(isEdit ? 'Updated ' + rec.name + '.' : 'Added equipment ' + rec.name + '.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };
})();
