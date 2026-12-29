/* BayDesk — roster.js: Contractor Access Roster, training/certs & expiry dashboard */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  const CERT_TYPES = [
    'Site Orientation',
    'LOTO',
    'Confined Space Entry',
    'Fall Protection',
    'Forklift / PIT',
    'NFPA 70E',
    'Aerial Lift',
    'Crane / Rigging',
    'Custom'
  ];

  let companyFilter = 'all';
  let statusFilter = 'all';

  BD.getCertAlerts = function () {
    const expired = [];
    const expiring = [];
    BD.state.roster.forEach(function (person) {
      (person.certs || []).forEach(function (c) {
        const d = BD.daysUntil(c.expiry);
        if (d === null) return;
        if (d < 0) expired.push({ person: person, cert: c, days: d });
        else if (d <= 30) expiring.push({ person: person, cert: c, days: d });
      });
    });
    return { expired: expired, expiring: expiring };
  };

  function exportRosterCsv() {
    if (!BD.requirePro('CSV Roster Export')) return;
    const header = ['Name', 'Company', 'Trade', 'Role', 'BadgeNo', 'Phone', 'Email', 'Certifications'];
    const lines = [header.join(',')].concat(BD.state.roster.map(function (p) {
      const certs = (p.certs || []).map(function (c) { return c.name + (c.expiry ? ' (exp ' + c.expiry + ')' : ''); }).join('; ');
      return [p.name, p.company, p.trade, p.role, p.badgeNo, p.phone, p.email, certs].map(BD.csvCell).join(',');
    }));
    BD.downloadText('BayDesk-Roster-' + BD.todayIso(0) + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
    BD.showToast('Exported ' + BD.state.roster.length + ' roster records to CSV.', false);
  }

  BD.renderRoster = function (container) {
    const people = BD.state.roster;
    const companies = Array.from(new Set(people.map(function (p) { return p.company; }).filter(Boolean))).sort();
    const alerts = BD.getCertAlerts();

    const filteredAlertsExpired = alerts.expired.filter(function (a) { return companyFilter === 'all' || a.person.company === companyFilter; });
    const filteredAlertsExpiring = alerts.expiring.filter(function (a) { return companyFilter === 'all' || a.person.company === companyFilter; });

    const list = people.filter(function (p) {
      if (companyFilter !== 'all' && p.company !== companyFilter) return false;
      if (statusFilter === 'expired') {
        return (p.certs || []).some(function (c) { const d = BD.daysUntil(c.expiry); return d !== null && d < 0; });
      }
      if (statusFilter === 'expiring') {
        return (p.certs || []).some(function (c) { const d = BD.daysUntil(c.expiry); return d !== null && d >= 0 && d <= 30; });
      }
      return true;
    });

    container.innerHTML =
      '<div class="view-header">' +
        '<div><h2>Contractor Access Roster</h2><p class="muted">Track badges, trades, and training expirations by company.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="btn-roster-csv">Export CSV</button>' +
          '<button type="button" class="btn btn-sm" id="btn-roster-pdf">Roster Cards PDF</button>' +
          '<button type="button" class="btn btn-primary" id="btn-new-person">+ Add Contractor</button>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">Active Personnel</div><div class="kpi-val">' + people.length + '</div><div class="kpi-sub">' + companies.length + ' companies</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Expired Certs</div><div class="kpi-val" style="color:var(--danger)" id="kpi-expired-certs">' + filteredAlertsExpired.length + '</div><div class="kpi-sub">Action required before site work</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Expiring ≤ 30 Days</div><div class="kpi-val" style="color:var(--warn)" id="kpi-expiring-certs">' + filteredAlertsExpiring.length + '</div><div class="kpi-sub">Schedule renewal</div></div>' +
      '</div>' +
      ((filteredAlertsExpired.length || filteredAlertsExpiring.length)
        ? '<div class="panel"><div class="panel-head"><h3>Cert Expiry Alerts</h3><span class="badge badge-danger">' + filteredAlertsExpired.length + ' expired · ' + filteredAlertsExpiring.length + ' expiring</span></div>' +
            '<div class="table-wrap"><table><thead><tr><th>Person</th><th>Company</th><th>Cert</th><th>Expiry</th><th>Status</th></tr></thead><tbody>' +
              filteredAlertsExpired.map(function (a) {
                return '<tr><td><strong>' + BD.esc(a.person.name) + '</strong></td><td>' + BD.esc(a.person.company) + '</td><td>' + BD.esc(a.cert.type) + '</td><td class="mono">' + BD.esc(a.cert.expiry) + '</td><td><span class="badge badge-danger">Expired ' + Math.abs(a.days) + 'd ago</span></td></tr>';
              }).join('') +
              filteredAlertsExpiring.map(function (a) {
                return '<tr><td><strong>' + BD.esc(a.person.name) + '</strong></td><td>' + BD.esc(a.person.company) + '</td><td>' + BD.esc(a.cert.type) + '</td><td class="mono">' + BD.esc(a.cert.expiry) + '</td><td><span class="badge badge-warn">Expires in ' + a.days + 'd</span></td></tr>';
              }).join('') +
            '</tbody></table></div></div>'
        : '') +
      '<div class="filter-bar">' +
        '<select id="roster-company-filter" aria-label="Filter by company" style="min-height:48px;padding:0 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink)">' +
          '<option value="all">All Companies (' + companies.length + ')</option>' +
          companies.map(function (c) { return '<option value="' + BD.esc(c) + '"' + (companyFilter === c ? ' selected' : '') + '>' + BD.esc(c) + '</option>'; }).join('') +
        '</select>' +
        '<button type="button" class="btn btn-sm ' + (statusFilter === 'all' ? 'btn-primary' : '') + '" data-rsf="all">All (' + people.length + ')</button>' +
        '<button type="button" class="btn btn-sm ' + (statusFilter === 'expired' ? 'btn-danger' : '') + '" data-rsf="expired">Has Expired</button>' +
        '<button type="button" class="btn btn-sm ' + (statusFilter === 'expiring' ? 'btn-primary' : '') + '" data-rsf="expiring">Expiring ≤ 30d</button>' +
      '</div>' +
      (list.length === 0
        ? '<div class="empty-state"><h3>No contractors in this view</h3><p>Add crew members with badge numbers and safety certifications.</p><button type="button" class="btn btn-primary" id="empty-new-person">+ Add Contractor</button></div>'
        : '<div class="cards-grid">' + list.map(renderPersonCard).join('') + '</div>');

    BD.$('btn-new-person').addEventListener('click', function () { BD.openPersonModal(null); });
    const emp = BD.$('empty-new-person');
    if (emp) emp.addEventListener('click', function () { BD.openPersonModal(null); });
    BD.$('btn-roster-pdf').addEventListener('click', function () { BD.exportRosterCardsPdf(); });
    BD.$('btn-roster-csv').addEventListener('click', exportRosterCsv);

    BD.$('roster-company-filter').addEventListener('change', function (e) {
      companyFilter = e.target.value;
      BD.renderRoster(container);
    });
    container.querySelectorAll('[data-rsf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        statusFilter = btn.getAttribute('data-rsf');
        BD.renderRoster(container);
      });
    });
    container.querySelectorAll('[data-person-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-person-act');
        const id = btn.getAttribute('data-id');
        const p = BD.state.roster.find(function (x) { return x.id === id; });
        if (!p) return;
        if (act === 'edit') BD.openPersonModal(p);
        else if (act === 'delete') {
          BD.snapshot();
          BD.state.roster = BD.state.roster.filter(function (x) { return x.id !== id; });
          BD.saveState('Removed ' + p.name + ' from roster.');
          BD.renderAll();
        }
      });
    });
  };

  function renderPersonCard(p) {
    const certsHtml = (p.certs || []).map(function (c) {
      const d = BD.daysUntil(c.expiry);
      const cls = d !== null && d < 0 ? 'badge-danger' : (d !== null && d <= 30 ? 'badge-warn' : 'badge-ok');
      const lbl = d !== null && d < 0 ? 'EXPIRED' : (d !== null && d <= 30 ? d + 'd left' : 'OK');
      return '<span class="badge ' + cls + '" style="margin:2px 4px 2px 0">' + BD.esc(c.type) + ' · ' + BD.esc(lbl) + '</span>';
    }).join('');

    return (
      '<article class="item-card" data-person-id="' + BD.esc(p.id) + '">' +
        '<div class="item-card-top">' +
          '<div>' +
            '<div class="item-title">' + BD.esc(p.name) + '</div>' +
            '<div class="item-meta">' + BD.esc(p.company || '—') + ' · ' + BD.esc(p.trade || '—') + '</div>' +
          '</div>' +
          '<span class="badge badge-info mono">#' + BD.esc(p.badge || '—') + '</span>' +
        '</div>' +
        '<div class="item-meta" style="margin:6px 0">Phone: ' + BD.esc(p.phone || '—') + '</div>' +
        '<div style="margin:8px 0">' + (certsHtml || '<span class="muted">No certs recorded</span>') + '</div>' +
        '<div class="item-actions">' +
          '<button type="button" class="btn btn-sm" data-person-act="edit" data-id="' + BD.esc(p.id) + '">Edit / Certs</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-person-act="delete" data-id="' + BD.esc(p.id) + '">Remove</button>' +
        '</div>' +
      '</article>'
    );
  }

  BD.openPersonModal = function (existing) {
    if (!existing && !BD.checkLimit('people')) return;
    const isEdit = !!existing;
    const p = existing || { name: '', company: '', badge: '', trade: '', phone: '', certs: [] };
    const certs = (p.certs || []).map(function (c) { return Object.assign({}, c); });

    const body =
      '<div class="form-grid">' +
        '<div class="field"><label for="rp-name">Full Name</label><input id="rp-name" value="' + BD.esc(p.name) + '"></div>' +
        '<div class="field"><label for="rp-company">Company</label><input id="rp-company" value="' + BD.esc(p.company) + '"></div>' +
        '<div class="field"><label for="rp-badge">Badge #</label><input id="rp-badge" value="' + BD.esc(p.badge) + '"></div>' +
        '<div class="field"><label for="rp-trade">Trade / Role</label><input id="rp-trade" placeholder="Millwright, Electrician, Welder" value="' + BD.esc(p.trade) + '"></div>' +
        '<div class="field form-full"><label for="rp-phone">Phone</label><input id="rp-phone" value="' + BD.esc(p.phone) + '"></div>' +
        '<div class="field form-full"><label>Training &amp; Certifications</label><div id="rp-certs-list"></div>' +
          '<div class="form-grid" style="margin-top:8px;align-items:end">' +
            '<div class="field"><label for="new-cert-type">Cert Type</label><select id="new-cert-type">' + CERT_TYPES.map(function (t) { return '<option>' + BD.esc(t) + '</option>'; }).join('') + '</select></div>' +
            '<div class="field"><label for="new-cert-custom">Custom Name (if Custom)</label><input id="new-cert-custom" placeholder="e.g. Arc Flash Level 2"></div>' +
            '<div class="field"><label for="new-cert-date">Completed</label><input type="date" id="new-cert-date" value="' + BD.todayIso(0) + '"></div>' +
            '<div class="field"><label for="new-cert-exp">Expires</label><input type="date" id="new-cert-exp" value="' + BD.todayIso(365) + '"></div>' +
          '</div>' +
          '<button type="button" class="btn btn-sm" id="btn-add-cert" style="margin-top:8px">+ Add Cert</button>' +
        '</div>' +
      '</div>';

    const foot =
      '<button type="button" class="btn" id="rp-cancel">Cancel</button>' +
      '<button type="button" class="btn btn-primary" id="rp-save">' + (isEdit ? 'Save Contractor' : 'Add Contractor') + '</button>';

    BD.openModal(isEdit ? 'Edit Contractor' : 'Add Contractor', body, foot, function () {
      function drawCerts() {
        const box = BD.$('rp-certs-list');
        if (!certs.length) {
          box.innerHTML = '<div class="muted" style="font-size:0.88rem">No certifications added yet.</div>';
          return;
        }
        box.innerHTML = certs.map(function (c, idx) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;margin-bottom:6px">' +
            '<span><strong>' + BD.esc(c.type) + '</strong> · Issued ' + BD.esc(c.date || '—') + ' · Exp <span class="mono">' + BD.esc(c.expiry || '—') + '</span></span>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-del-cert="' + idx + '">✕</button>' +
          '</div>';
        }).join('');
        box.querySelectorAll('[data-del-cert]').forEach(function (b) {
          b.addEventListener('click', function () {
            certs.splice(Number(b.getAttribute('data-del-cert')), 1);
            drawCerts();
          });
        });
      }
      drawCerts();

      BD.$('btn-add-cert').addEventListener('click', function () {
        const sel = BD.$('new-cert-type').value;
        const type = sel === 'Custom' ? (BD.$('new-cert-custom').value.trim() || 'Custom Cert') : sel;
        certs.push({ type: type, date: BD.$('new-cert-date').value, expiry: BD.$('new-cert-exp').value });
        BD.$('new-cert-custom').value = '';
        drawCerts();
      });

      BD.$('rp-cancel').addEventListener('click', BD.closeModal);
      BD.$('rp-save').addEventListener('click', function () {
        const name = BD.$('rp-name').value.trim();
        if (!name) { BD.showToast('Please enter a name.', false); return; }
        BD.snapshot();
        const rec = isEdit ? existing : { id: BD.uid('p') };
        rec.name = name;
        rec.company = BD.$('rp-company').value.trim();
        rec.badge = BD.$('rp-badge').value.trim();
        rec.trade = BD.$('rp-trade').value.trim();
        rec.phone = BD.$('rp-phone').value.trim();
        rec.certs = certs;
        if (!isEdit) BD.state.roster.unshift(rec);
        BD.saveState(isEdit ? 'Updated ' + rec.name + '.' : 'Added ' + rec.name + ' to roster.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };
})();
