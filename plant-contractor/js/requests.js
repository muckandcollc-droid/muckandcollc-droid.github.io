/* BayDesk — requests.js: Column-line Work Requests, photos in IndexedDB, status pipeline & drawn sign-off */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  const STATUSES = ['Requested', 'Approved', 'In progress', 'Complete', 'Signed off'];
  const PRIORITIES = ['Urgent', 'High', 'Medium', 'Low'];
  let reqFilter = 'all';

  function prioBadge(pr) {
    if (pr === 'Urgent') return 'badge-danger';
    if (pr === 'High') return 'badge-warn';
    if (pr === 'Medium') return 'badge-info';
    return 'badge-ok';
  }

  function statusBadge(st) {
    if (st === 'Signed off') return 'badge-ok';
    if (st === 'Complete') return 'badge-info';
    if (st === 'In progress') return 'badge-accent';
    if (st === 'Approved') return 'badge-warn';
    return 'badge-danger';
  }

  function exportRequestsCsv() {
    if (!BD.requirePro('CSV Work Requests Export')) return;
    const header = ['RequestID', 'Title', 'Priority', 'Status', 'Area', 'ColumnLine', 'EquipmentID', 'Requester', 'Assignee', 'DueDate', 'CreatedAt', 'SignedBy'];
    const lines = [header.join(',')].concat(BD.state.requests.map(function (r) {
      return [r.id, r.title, r.priority, r.status, r.area, r.colLine, r.equipmentId, r.requester, r.assignee, r.dueDate, r.createdAt, r.signedBy].map(BD.csvCell).join(',');
    }));
    BD.downloadText('BayDesk-Work-Requests-' + BD.todayIso(0) + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
    BD.showToast('Exported ' + BD.state.requests.length + ' work requests to CSV.', false);
  }

  BD.renderRequests = function (container) {
    const all = BD.state.requests;
    const openCnt = all.filter(function (r) { return r.status !== 'Signed off'; }).length;
    const list = all.filter(function (r) {
      if (reqFilter === 'open') return r.status !== 'Signed off';
      if (reqFilter === 'signed') return r.status === 'Signed off';
      return true;
    });

    container.innerHTML =
      '<div class="view-header">' +
        '<div><h2>Work Requests</h2><p class="muted">Track plant area, column line, photos, status pipeline, and completion sign-off.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="btn-requests-csv">Export CSV</button>' +
          '<button type="button" class="btn btn-sm" id="btn-area-qr">Area QR</button>' +
          '<button type="button" class="btn btn-primary" id="btn-new-req">+ New Work Request</button>' +
        '</div>' +
      '</div>' +
      '<div class="filter-bar">' +
        '<button type="button" class="btn btn-sm ' + (reqFilter === 'all' ? 'btn-primary' : '') + '" data-rf="all">All (' + all.length + ')</button>' +
        '<button type="button" class="btn btn-sm ' + (reqFilter === 'open' ? 'btn-primary' : '') + '" data-rf="open">Open (' + openCnt + ')</button>' +
        '<button type="button" class="btn btn-sm ' + (reqFilter === 'signed' ? 'btn-primary' : '') + '" data-rf="signed">Signed Off (' + (all.length - openCnt) + ')</button>' +
      '</div>' +
      (list.length === 0
        ? '<div class="empty-state"><h3>No work requests yet</h3><p>Log a request by plant area and column line, attach jobsite photos, and capture drawn completion sign-off.</p><button type="button" class="btn btn-primary" id="empty-new-req">+ Create Work Request</button></div>'
        : '<div class="cards-grid">' + list.map(renderReqCard).join('') + '</div>');

    BD.$('btn-new-req').addEventListener('click', function () { BD.openRequestModal(null); });
    BD.$('btn-requests-csv').addEventListener('click', exportRequestsCsv);
    const emp = BD.$('empty-new-req');
    if (emp) emp.addEventListener('click', function () { BD.openRequestModal(null); });

    BD.$('btn-area-qr').addEventListener('click', function () {
      const area = (BD.state.plant.areas && BD.state.plant.areas[0]) || 'General Assembly';
      const baseUrl = window.location.origin + window.location.pathname;
      const target = baseUrl + '?request=' + encodeURIComponent(area + '|K-14');
      BD.openQrModal('Area Work Request QR', area + ' · Pre-fills new work request', target);
    });

    container.querySelectorAll('[data-rf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        reqFilter = btn.getAttribute('data-rf');
        BD.renderRequests(container);
      });
    });

    container.querySelectorAll('[data-req-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-req-act');
        const id = btn.getAttribute('data-id');
        const r = BD.state.requests.find(function (x) { return x.id === id; });
        if (!r) return;
        if (act === 'edit') BD.openRequestModal(r);
        else if (act === 'advance') advanceRequest(r);
        else if (act === 'signoff') openSignOffModal(r);
        else if (act === 'delete') {
          BD.snapshot();
          BD.state.requests = BD.state.requests.filter(function (x) { return x.id !== id; });
          BD.saveState('Deleted work request.');
          BD.renderAll();
        }
      });
    });

    // Hydrate photo thumbnails from IndexedDB
    list.forEach(function (r) {
      (r.photos || []).forEach(async function (pid) {
        const img = container.querySelector('[data-photo-id="' + pid + '"]');
        if (!img) return;
        const src = await BD.mediaGet(pid);
        if (src) img.src = src;
      });
    });
  };

  function renderReqCard(r) {
    const eq = BD.state.equipment.find(function (e) { return e.id === r.equipmentId; });
    const nextIdx = STATUSES.indexOf(r.status) + 1;
    const nextStatus = nextIdx > 0 && nextIdx < STATUSES.length ? STATUSES[nextIdx] : null;
    const thumbs = (r.photos || []).map(function (pid) {
      return '<img class="photo-thumb" data-photo-id="' + BD.esc(pid) + '" alt="Work request photo">';
    }).join('');

    return (
      '<article class="item-card" data-req-id="' + BD.esc(r.id) + '">' +
        '<div class="item-card-top">' +
          '<div>' +
            '<div class="item-title">' + BD.esc(r.area || 'Plant') + (r.colLine ? ' · Col ' + BD.esc(r.colLine) : '') + '</div>' +
            '<div class="item-meta">' + (eq ? 'Equipment: ' + BD.esc(eq.name) + ' · ' : '') + BD.esc(BD.fmtDateTime(r.createdAt)) + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<span class="badge ' + prioBadge(r.priority) + '">' + BD.esc(r.priority) + '</span>' +
            '<span class="badge ' + statusBadge(r.status) + '">' + BD.esc(r.status) + '</span>' +
          '</div>' +
        '</div>' +
        '<p style="margin:8px 0">' + BD.esc(r.scope) + '</p>' +
        (r.notes ? '<div class="item-meta">Notes: ' + BD.esc(r.notes) + '</div>' : '') +
        (thumbs ? '<div class="photo-strip">' + thumbs + '</div>' : '') +
        (r.signOffName ? '<div class="item-meta" style="color:var(--ok);margin-top:6px">Signed off by <strong>' + BD.esc(r.signOffName) + '</strong>' + (r.signOffSigId ? ' (signature saved)' : '') + '</div>' : '') +
        '<div class="item-actions">' +
          (nextStatus && nextStatus !== 'Signed off'
            ? '<button type="button" class="btn btn-sm btn-primary" data-req-act="advance" data-id="' + BD.esc(r.id) + '">Move to ' + BD.esc(nextStatus) + '</button>'
            : '') +
          (r.status !== 'Signed off'
            ? '<button type="button" class="btn btn-sm btn-ok" data-req-act="signoff" data-id="' + BD.esc(r.id) + '">Sign Off</button>'
            : '') +
          '<button type="button" class="btn btn-sm btn-ghost" data-req-act="edit" data-id="' + BD.esc(r.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-req-act="delete" data-id="' + BD.esc(r.id) + '">Delete</button>' +
        '</div>' +
      '</article>'
    );
  }

  function advanceRequest(r) {
    const idx = STATUSES.indexOf(r.status);
    if (idx < 0 || idx >= STATUSES.length - 2) return;
    BD.snapshot();
    r.status = STATUSES[idx + 1];
    BD.saveState('Moved request to ' + r.status + '.');
    BD.renderAll();
  }

  function openSignOffModal(r) {
    const body =
      '<p style="margin-top:0"><strong>' + BD.esc(r.area) + ' / Col ' + BD.esc(r.colLine) + '</strong>: ' + BD.esc(r.scope) + '</p>' +
      '<div class="field"><label for="so-name">Sign-Off Name</label><input id="so-name" placeholder="Supervisor or plant rep name" value="' + BD.esc(r.signOffName || '') + '"></div>' +
      '<div class="field" style="margin-top:10px"><label>Drawn Signature</label><div class="sig-box"><canvas id="so-canvas" class="sig-canvas"></canvas><div class="sig-bar"><span>Draw completion sign-off</span><button type="button" class="btn btn-sm btn-ghost" id="so-clear">Clear</button></div></div></div>';
    const foot =
      '<button type="button" class="btn" id="so-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-ok" id="so-save">Complete Sign-Off</button>';
    BD.openModal('Work Request Sign-Off', body, foot, function () {
      const pad = BD.initSigPad(BD.$('so-canvas'));
      BD.$('so-clear').addEventListener('click', function () { pad.clear(); });
      BD.$('so-cancel').addEventListener('click', BD.closeModal);
      BD.$('so-save').addEventListener('click', async function () {
        const name = BD.$('so-name').value.trim();
        if (!name) { BD.showToast('Please enter a sign-off name.', false); return; }
        BD.snapshot();
        r.signOffName = name;
        r.status = 'Signed off';
        r.signedOffAt = new Date().toISOString();
        if (!pad.isEmpty()) {
          r.signOffSigId = r.signOffSigId || BD.uid('sig');
          await BD.mediaPut(r.signOffSigId, pad.toDataURL());
        }
        BD.saveState('Signed off work request.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  }

  BD.openRequestModal = function (existing, prefill) {
    if (!existing && !BD.checkLimit('requests')) return;
    const isEdit = !!existing;
    const r = existing || Object.assign({
      area: (BD.state.plant.areas && BD.state.plant.areas[0]) || 'General Assembly',
      colLine: '',
      scope: '',
      priority: 'High',
      status: 'Requested',
      equipmentId: '',
      notes: '',
      photos: []
    }, prefill || {});

    const eqOpts = '<option value="">— None —</option>' + BD.state.equipment.map(function (e) {
      return '<option value="' + BD.esc(e.id) + '"' + (r.equipmentId === e.id ? ' selected' : '') + '>' + BD.esc(e.name) + ' (' + BD.esc(e.colLine || e.area) + ')</option>';
    }).join('');

    const body =
      '<div class="form-grid">' +
        '<div class="field"><label for="rq-area">Plant Area</label><input id="rq-area" value="' + BD.esc(r.area) + '"></div>' +
        '<div class="field"><label for="rq-col">Column Line</label><input id="rq-col" placeholder="e.g. K-14" value="' + BD.esc(r.colLine) + '"></div>' +
        '<div class="field"><label for="rq-prio">Priority</label><select id="rq-prio">' + PRIORITIES.map(function (p) { return '<option' + (r.priority === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="rq-status">Status</label><select id="rq-status">' + STATUSES.map(function (s) { return '<option' + (r.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
        '<div class="field form-full"><label for="rq-eq">Linked Equipment (optional)</label><select id="rq-eq">' + eqOpts + '</select></div>' +
        '<div class="field form-full"><label for="rq-scope">Scope of Work</label><textarea id="rq-scope" rows="2" placeholder="Describe the issue or contractor scope">' + BD.esc(r.scope) + '</textarea></div>' +
        '<div class="field form-full"><label for="rq-notes">Notes</label><textarea id="rq-notes" rows="2" placeholder="Permits needed, parts staged, access notes">' + BD.esc(r.notes || '') + '</textarea></div>' +
        '<div class="field form-full"><label for="rq-photo">Attach Jobsite Photo (stored locally in IndexedDB)</label><input type="file" id="rq-photo" accept="image/*"><div class="photo-strip" id="rq-photo-strip"></div></div>' +
      '</div>';

    const foot =
      '<button type="button" class="btn" id="rq-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="rq-save">' + (isEdit ? 'Save Request' : 'Create Request') + '</button>';

    BD.openModal(isEdit ? 'Edit Work Request' : 'New Work Request', body, foot, function () {
      const photoIds = (r.photos || []).slice();
      const pendingPhotos = [];

      async function renderThumbs() {
        const strip = BD.$('rq-photo-strip');
        strip.innerHTML = '';
        for (let i = 0; i < photoIds.length; i++) {
          const src = await BD.mediaGet(photoIds[i]);
          if (src) {
            const img = document.createElement('img');
            img.className = 'photo-thumb';
            img.src = src;
            strip.appendChild(img);
          }
        }
        pendingPhotos.forEach(function (src) {
          const img = document.createElement('img');
          img.className = 'photo-thumb';
          img.src = src;
          strip.appendChild(img);
        });
      }
      renderThumbs();

      BD.$('rq-photo').addEventListener('change', async function (e) {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const dataUrl = await BD.readImageFile(f);
        pendingPhotos.push(dataUrl);
        renderThumbs();
      });

      BD.$('rq-cancel').addEventListener('click', BD.closeModal);
      BD.$('rq-save').addEventListener('click', async function () {
        const scope = BD.$('rq-scope').value.trim();
        if (!scope) { BD.showToast('Please enter a scope of work.', false); return; }
        BD.snapshot();
        for (let i = 0; i < pendingPhotos.length; i++) {
          const pid = BD.uid('pho');
          await BD.mediaPut(pid, pendingPhotos[i]);
          photoIds.push(pid);
        }
        const rec = isEdit ? existing : { id: BD.uid('rq'), createdAt: new Date().toISOString(), signOffName: '', signOffSigId: '' };
        rec.area = BD.$('rq-area').value.trim();
        rec.colLine = BD.$('rq-col').value.trim();
        rec.priority = BD.$('rq-prio').value;
        rec.status = BD.$('rq-status').value;
        rec.equipmentId = BD.$('rq-eq').value;
        rec.scope = scope;
        rec.notes = BD.$('rq-notes').value.trim();
        rec.photos = photoIds;
        if (!isEdit) BD.state.requests.unshift(rec);
        BD.saveState(isEdit ? 'Updated work request.' : 'Created work request.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };
})();
