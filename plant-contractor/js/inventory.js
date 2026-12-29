/* BayDesk — inventory.js: MRO Supply, Reorder, POs & Partial Receiving, Usage, Cycle Counts, Tool Crib, CSV & QR */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  let partSearch = '';

  BD.getMroAlerts = function () {
    const out = [];
    const low = [];
    const critLow = [];
    BD.state.parts.forEach(function (p) {
      const q = Number(p.qty) || 0;
      const mn = Number(p.min) || 0;
      if (q <= 0) out.push(p);
      else if (q <= mn) low.push(p);
      if (p.criticalEquipmentId && q < mn) critLow.push(p);
    });
    return { out: out, low: low, critLow: critLow };
  };

  BD.renderMro = function (container) {
    const alerts = BD.getMroAlerts();
    const sub = BD.mroSubtab || 'parts';
    const overdueTools = BD.state.toolCrib.filter(function (t) {
      return t.status === 'Out' && t.dueAt && new Date(t.dueAt).getTime() < Date.now();
    }).length;

    container.innerHTML =
      '<div class="view-header">' +
        '<div><h2>MRO Supply &amp; Tool Crib</h2><p class="muted">Parts catalog, bin locations, reorder &amp; PO receiving, equipment usage, cycle counts, and tool crib.</p></div>' +
        '<div class="view-actions">' +
          '<button type="button" class="btn btn-sm" id="btn-csv-import">Import CSV</button>' +
          '<button type="button" class="btn btn-sm" id="btn-csv-export">Export CSV</button>' +
          '<button type="button" class="btn btn-primary" id="btn-new-part">+ Add Part</button>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">Catalog Parts</div><div class="kpi-val">' + BD.state.parts.length + '</div><div class="kpi-sub">Tracked across stockrooms &amp; bins</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Low / Stock-Out</div><div class="kpi-val" style="color:var(--danger)">' + (alerts.out.length + alerts.low.length) + '</div><div class="kpi-sub">' + alerts.out.length + ' out · ' + alerts.low.length + ' at/below min</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Critical Spares Low</div><div class="kpi-val" style="color:var(--warn)">' + alerts.critLow.length + '</div><div class="kpi-sub">Equipment-flagged spares below min</div></div>' +
        '<div class="kpi-card"><div class="kpi-label">Open / Partial POs</div><div class="kpi-val">' + BD.state.pos.filter(function (x) { return x.status !== 'Received'; }).length + '</div><div class="kpi-sub">' + overdueTools + ' overdue crib tools</div></div>' +
      '</div>' +
      '<div class="subtabs" role="tablist">' +
        subtabBtn('parts', 'Parts (' + BD.state.parts.length + ')', sub) +
        subtabBtn('reorder', 'Reorder (' + (alerts.out.length + alerts.low.length) + ')', sub) +
        subtabBtn('pos', 'POs (' + BD.state.pos.length + ')', sub) +
        subtabBtn('usage', 'Usage & Top', sub) +
        subtabBtn('counts', 'Cycle Counts', sub) +
        subtabBtn('crib', 'Tool Crib (' + BD.state.toolCrib.filter(function (t) { return t.status === 'Out'; }).length + ' out)', sub) +
      '</div>' +
      '<div id="mro-sub-body"></div>' +
      '<input type="file" id="csv-file-input" accept=".csv,text/csv" class="hidden">';

    BD.$('btn-new-part').addEventListener('click', function () { BD.openPartModal(null); });
    BD.$('btn-csv-export').addEventListener('click', exportPartsCsv);
    BD.$('btn-csv-import').addEventListener('click', function () { BD.$('csv-file-input').click(); });
    BD.$('csv-file-input').addEventListener('change', handleCsvImport);

    container.querySelectorAll('[data-mro-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        BD.mroSubtab = btn.getAttribute('data-mro-sub');
        BD.renderMro(container);
      });
    });

    const body = BD.$('mro-sub-body');
    if (sub === 'parts') renderPartsView(body);
    else if (sub === 'reorder') renderReorderView(body);
    else if (sub === 'pos') renderPosView(body);
    else if (sub === 'usage') renderUsageView(body);
    else if (sub === 'counts') renderCountsView(body);
    else if (sub === 'crib') renderCribView(body);
  };

  function subtabBtn(key, label, active) {
    return '<button type="button" class="subtab-btn ' + (active === key ? 'active' : '') + '" data-mro-sub="' + key + '">' + BD.esc(label) + '</button>';
  }

  /* ---- 1. Parts Catalog ---- */
  function renderPartsView(el) {
    const q = partSearch.toLowerCase();
    const list = BD.state.parts.filter(function (p) {
      if (!q) return true;
      return (p.partNo + ' ' + p.desc + ' ' + p.mfr + ' ' + p.mfrPartNo + ' ' + p.supplier + ' ' + p.bin + ' ' + p.stockroom).toLowerCase().indexOf(q) !== -1;
    });

    el.innerHTML =
      '<div class="filter-bar">' +
        '<input id="mro-part-search" placeholder="Search part #, description, mfr, bin, supplier..." value="' + BD.esc(partSearch) + '" style="flex:1;min-width:220px;min-height:48px;padding:0 12px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink)">' +
      '</div>' +
      (list.length === 0
        ? '<div class="empty-state"><h3>No parts match</h3><p>Add MRO parts or import a CSV parts list.</p></div>'
        : '<div class="table-wrap"><table><thead><tr><th>Part # / Mfr</th><th>Description</th><th>Location</th><th>On Hand</th><th>Min/Max</th><th>Unit $</th><th>Actions</th></tr></thead><tbody>' +
            list.map(function (p) {
              const qty = Number(p.qty) || 0;
              const min = Number(p.min) || 0;
              const eq = p.criticalEquipmentId ? BD.state.equipment.find(function (e) { return e.id === p.criticalEquipmentId; }) : null;
              const stockCls = qty <= 0 ? 'badge-danger' : (qty <= min ? 'badge-warn' : 'badge-ok');
              const stockLbl = qty <= 0 ? 'OUT' : (qty <= min ? 'LOW' : 'OK');
              return '<tr data-part-row="' + BD.esc(p.id) + '">' +
                '<td><strong class="mono">' + BD.esc(p.partNo) + '</strong><div class="item-meta">' + BD.esc(p.mfr || '') + (p.mfrPartNo ? ' · ' + BD.esc(p.mfrPartNo) : '') + '</div></td>' +
                '<td>' + BD.esc(p.desc) + (eq ? '<div><span class="badge ' + (qty < min ? 'badge-danger' : 'badge-info') + '">Critical: ' + BD.esc(eq.name) + '</span></div>' : '') + '<div class="item-meta">' + BD.esc(p.supplier || '') + '</div></td>' +
                '<td>' + BD.esc(p.stockroom || '—') + '<div class="item-meta mono">Bin ' + BD.esc(p.bin || '—') + (p.cage ? ' · ' + BD.esc(p.cage) : '') + '</div></td>' +
                '<td><span class="badge ' + stockCls + ' mono">' + qty + ' ' + BD.esc(p.unit || 'ea') + ' · ' + stockLbl + '</span></td>' +
                '<td class="mono">' + min + ' / ' + (p.max || 0) + '</td>' +
                '<td class="mono">' + BD.fmtMoney(p.unitCost) + '</td>' +
                '<td><div style="display:flex;gap:4px;flex-wrap:wrap">' +
                  '<button type="button" class="btn btn-sm btn-primary" data-pt-act="issue" data-id="' + BD.esc(p.id) + '">Issue</button>' +
                  '<button type="button" class="btn btn-sm" data-pt-act="count" data-id="' + BD.esc(p.id) + '">Count</button>' +
                  '<button type="button" class="btn btn-sm" data-pt-act="qr" data-id="' + BD.esc(p.id) + '">QR</button>' +
                  '<button type="button" class="btn btn-sm btn-ghost" data-pt-act="edit" data-id="' + BD.esc(p.id) + '">Edit</button>' +
                  '<button type="button" class="btn btn-sm btn-ghost" data-pt-act="del" data-id="' + BD.esc(p.id) + '">✕</button>' +
                '</div></td>' +
              '</tr>';
            }).join('') +
          '</tbody></table></div>');

    BD.$('mro-part-search').addEventListener('input', function (e) {
      partSearch = e.target.value;
      renderPartsView(el);
    });
    el.querySelectorAll('[data-pt-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-pt-act');
        const p = BD.state.parts.find(function (x) { return x.id === btn.getAttribute('data-id'); });
        if (!p) return;
        if (act === 'issue') BD.openIssuePartModal(p);
        else if (act === 'count') BD.openCycleCountModal(p);
        else if (act === 'qr') {
          const baseUrl = window.location.origin + window.location.pathname;
          const target = baseUrl + '?part=' + encodeURIComponent(p.partNo);
          BD.openQrModal(p.partNo + ' · Bin ' + (p.bin || '—'), p.desc + ' (' + (p.stockroom || '') + ')', target);
        }
        else if (act === 'edit') BD.openPartModal(p);
        else if (act === 'del') {
          BD.snapshot();
          BD.state.parts = BD.state.parts.filter(function (x) { return x.id !== p.id; });
          BD.saveState('Deleted part ' + p.partNo + '.');
          BD.renderAll();
        }
      });
    });
  }

  /* ---- 2. Suggested Reorder List ---- */
  function renderReorderView(el) {
    const lowParts = BD.state.parts.filter(function (p) { return (Number(p.qty) || 0) <= (Number(p.min) || 0); });
    if (!lowParts.length) {
      el.innerHTML = '<div class="empty-state"><h3>All stock above minimum</h3><p>No parts currently need reordering.</p></div>';
      return;
    }
    const estTotal = lowParts.reduce(function (s, p) {
      const sug = Math.max(1, (Number(p.max) || Number(p.min) || 1) - (Number(p.qty) || 0));
      return s + sug * (Number(p.unitCost) || 0);
    }, 0);

    el.innerHTML =
      '<div class="panel">' +
        '<div class="panel-head"><h3>Suggested Reorder List (Bring Qty to Max)</h3><div style="display:flex;gap:8px;align-items:center"><span class="mono"><strong>Est. ' + BD.fmtMoney(estTotal) + '</strong></span><button type="button" class="btn btn-primary btn-sm" id="btn-reorder-to-po">Create PO from Reorder List</button></div></div>' +
        '<div class="table-wrap"><table><thead><tr><th>Part #</th><th>Description</th><th>Supplier</th><th>On Hand</th><th>Min / Max</th><th>Suggested Order</th><th>Est. Cost</th></tr></thead><tbody>' +
          lowParts.map(function (p) {
            const sug = Math.max(1, (Number(p.max) || Number(p.min) || 1) - (Number(p.qty) || 0));
            return '<tr><td class="mono"><strong>' + BD.esc(p.partNo) + '</strong></td><td>' + BD.esc(p.desc) + '</td><td>' + BD.esc(p.supplier || '—') + '</td>' +
              '<td><span class="badge ' + ((Number(p.qty) || 0) <= 0 ? 'badge-danger' : 'badge-warn') + ' mono">' + (p.qty || 0) + '</span></td>' +
              '<td class="mono">' + (p.min || 0) + ' / ' + (p.max || 0) + '</td>' +
              '<td class="mono"><strong>+' + sug + ' ' + BD.esc(p.unit || 'ea') + '</strong></td>' +
              '<td class="mono">' + BD.fmtMoney(sug * (Number(p.unitCost) || 0)) + '</td></tr>';
          }).join('') +
        '</tbody></table></div>' +
      '</div>';

    BD.$('btn-reorder-to-po').addEventListener('click', function () {
      if (!BD.checkLimit('pos')) return;
      BD.snapshot();
      const supplier = lowParts[0].supplier || 'Primary Supplier';
      const po = {
        id: BD.uid('po'),
        number: 'PO-' + new Date().getFullYear() + '-' + String(410 + BD.state.pos.length + 1),
        supplier: supplier,
        date: BD.todayIso(0),
        status: 'Open',
        notes: 'Generated from suggested reorder list',
        lines: lowParts.map(function (p) {
          const sug = Math.max(1, (Number(p.max) || Number(p.min) || 1) - (Number(p.qty) || 0));
          return { partId: p.id, partNo: p.partNo, desc: p.desc, qtyOrdered: sug, qtyReceived: 0, unitCost: Number(p.unitCost) || 0 };
        })
      };
      BD.state.pos.unshift(po);
      BD.mroSubtab = 'pos';
      BD.saveState('Created ' + po.number + ' from reorder list.');
      BD.renderAll();
    });
  }

  /* ---- 3. Purchase Orders & Receiving ---- */
  function renderPosView(el) {
    el.innerHTML =
      '<div style="display:flex;justify-content:flex-end;margin-bottom:12px"><button type="button" class="btn btn-primary" id="btn-new-po">+ New Purchase Order</button></div>' +
      (BD.state.pos.length === 0
        ? '<div class="empty-state"><h3>No purchase orders yet</h3><p>Create a PO manually or from the Suggested Reorder list.</p></div>'
        : '<div class="cards-grid">' + BD.state.pos.map(renderPoCard).join('') + '</div>');

    BD.$('btn-new-po').addEventListener('click', openNewPoModal);
    el.querySelectorAll('[data-po-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-po-act');
        const po = BD.state.pos.find(function (x) { return x.id === btn.getAttribute('data-id'); });
        if (!po) return;
        if (act === 'receive') openReceivePoModal(po);
        else if (act === 'pdf') BD.exportPoPdf(po);
        else if (act === 'del') {
          BD.snapshot();
          BD.state.pos = BD.state.pos.filter(function (x) { return x.id !== po.id; });
          BD.saveState('Deleted ' + po.number + '.');
          BD.renderAll();
        }
      });
    });
  }

  function renderPoCard(po) {
    const total = (po.lines || []).reduce(function (s, l) { return s + (Number(l.qtyOrdered) || 0) * (Number(l.unitCost) || 0); }, 0);
    const cls = po.status === 'Received' ? 'badge-ok' : (po.status === 'Partial' ? 'badge-warn' : 'badge-info');
    return (
      '<article class="item-card" data-po-id="' + BD.esc(po.id) + '">' +
        '<div class="item-card-top">' +
          '<div><div class="item-title mono">' + BD.esc(po.number) + '</div><div class="item-meta">' + BD.esc(po.supplier) + ' · ' + BD.esc(BD.fmtDate(po.date)) + '</div></div>' +
          '<span class="badge ' + cls + '" data-po-status="' + BD.esc(po.id) + '">' + BD.esc(po.status) + '</span>' +
        '</div>' +
        '<div style="margin:8px 0">' +
          (po.lines || []).map(function (l) {
            return '<div class="item-meta mono">' + BD.esc(l.partNo) + ' — Rcv ' + (l.qtyReceived || 0) + '/' + (l.qtyOrdered || 0) + ' @ ' + BD.fmtMoney(l.unitCost) + '</div>';
          }).join('') +
        '</div>' +
        '<div class="item-meta">Total: <strong class="mono">' + BD.fmtMoney(total) + '</strong></div>' +
        '<div class="item-actions">' +
          (po.status !== 'Received' ? '<button type="button" class="btn btn-sm btn-primary" data-po-act="receive" data-id="' + BD.esc(po.id) + '">Receive Items</button>' : '') +
          '<button type="button" class="btn btn-sm" data-po-act="pdf" data-id="' + BD.esc(po.id) + '">PO PDF</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-po-act="del" data-id="' + BD.esc(po.id) + '">Delete</button>' +
        '</div>' +
      '</article>'
    );
  }

  function openNewPoModal() {
    if (!BD.checkLimit('pos')) return;
    if (!BD.state.parts.length) { BD.showToast('Add at least one part to the catalog first.', false); return; }
    const partOpts = BD.state.parts.map(function (p) {
      return '<option value="' + BD.esc(p.id) + '">' + BD.esc(p.partNo) + ' — ' + BD.esc(p.desc) + ' (' + BD.fmtMoney(p.unitCost) + ')</option>';
    }).join('');
    const body =
      '<div class="form-grid">' +
        '<div class="field"><label for="po-num">PO #</label><input id="po-num" value="PO-' + new Date().getFullYear() + '-' + String(410 + BD.state.pos.length + 1) + '"></div>' +
        '<div class="field"><label for="po-sup">Supplier</label><input id="po-sup" value="' + BD.esc(BD.state.parts[0].supplier || 'Lakeshore Industrial Supply') + '"></div>' +
        '<div class="field"><label for="po-part">Part</label><select id="po-part">' + partOpts + '</select></div>' +
        '<div class="field"><label for="po-qty">Order Qty</label><input type="number" min="1" id="po-qty" value="10"></div>' +
        '<div class="field form-full"><label for="po-notes">Notes</label><input id="po-notes" placeholder="Optional rush or delivery notes"></div>' +
      '</div>';
    const foot = '<button type="button" class="btn" id="po-cancel">Cancel</button><button type="button" class="btn btn-primary" id="po-save">Create PO</button>';
    BD.openModal('New Purchase Order', body, foot, function () {
      BD.$('po-cancel').addEventListener('click', BD.closeModal);
      BD.$('po-save').addEventListener('click', function () {
        const part = BD.state.parts.find(function (x) { return x.id === BD.$('po-part').value; });
        const qty = Math.max(1, parseInt(BD.$('po-qty').value, 10) || 1);
        if (!part) return;
        BD.snapshot();
        BD.state.pos.unshift({
          id: BD.uid('po'),
          number: BD.$('po-num').value.trim() || BD.uid('PO'),
          supplier: BD.$('po-sup').value.trim() || part.supplier || 'Supplier',
          date: BD.todayIso(0),
          status: 'Open',
          notes: BD.$('po-notes').value.trim(),
          lines: [{ partId: part.id, partNo: part.partNo, desc: part.desc, qtyOrdered: qty, qtyReceived: 0, unitCost: Number(part.unitCost) || 0 }]
        });
        BD.saveState('Created purchase order.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  }

  function openReceivePoModal(po) {
    const body =
      '<p style="margin-top:0">Enter quantity received now for each line on <strong class="mono">' + BD.esc(po.number) + '</strong>. Partial receipts are supported and update stock on hand immediately.</p>' +
      (po.lines || []).map(function (ln, idx) {
        const rem = Math.max(0, (Number(ln.qtyOrdered) || 0) - (Number(ln.qtyReceived) || 0));
        return '<div class="field" style="margin-bottom:10px">' +
          '<label for="rcv-' + idx + '">' + BD.esc(ln.partNo) + ' — ' + BD.esc(ln.desc) + ' (Remaining: ' + rem + ')</label>' +
          '<input type="number" min="0" max="' + rem + '" id="rcv-' + idx + '" value="' + rem + '">' +
        '</div>';
      }).join('');
    const foot = '<button type="button" class="btn" id="rcv-cancel">Cancel</button><button type="button" class="btn btn-ok" id="rcv-save">Post Receipt</button>';
    BD.openModal('Receive Against ' + po.number, body, foot, function () {
      BD.$('rcv-cancel').addEventListener('click', BD.closeModal);
      BD.$('rcv-save').addEventListener('click', function () {
        BD.snapshot();
        let anyReceived = false;
        let allComplete = true;
        (po.lines || []).forEach(function (ln, idx) {
          const add = Math.max(0, parseInt(BD.$('rcv-' + idx).value, 10) || 0);
          if (add > 0) {
            anyReceived = true;
            ln.qtyReceived = Math.min(Number(ln.qtyOrdered) || 0, (Number(ln.qtyReceived) || 0) + add);
            const part = BD.state.parts.find(function (p) { return p.id === ln.partId || p.partNo === ln.partNo; });
            if (part) part.qty = (Number(part.qty) || 0) + add;
          }
          if ((Number(ln.qtyReceived) || 0) < (Number(ln.qtyOrdered) || 0)) allComplete = false;
        });
        if (!anyReceived) { BD.showToast('Enter at least 1 item to receive.', false); return; }
        po.status = allComplete ? 'Received' : 'Partial';
        BD.saveState('Received items on ' + po.number + ' (' + po.status + ').');
        BD.closeModal();
        BD.renderAll();
      });
    });
  }

  /* ---- 4. Usage History & Top Consumed ---- */
  function renderUsageView(el) {
    const byPart = {};
    BD.state.usages.forEach(function (u) {
      const k = u.partNo || u.partId;
      if (!byPart[k]) byPart[k] = { partNo: u.partNo, desc: u.desc, qty: 0, cost: 0 };
      byPart[k].qty += Number(u.qty) || 0;
      byPart[k].cost += Number(u.totalCost) || 0;
    });
    const top = Object.values(byPart).sort(function (a, b) { return b.cost - a.cost; }).slice(0, 8);

    el.innerHTML =
      '<div class="panel"><div class="panel-head"><h3>Top Consumed Parts</h3></div>' +
        (top.length ? '<div class="table-wrap"><table><thead><tr><th>Part #</th><th>Description</th><th>Total Qty Issued</th><th>Total Cost</th></tr></thead><tbody>' +
          top.map(function (t) { return '<tr><td class="mono"><strong>' + BD.esc(t.partNo) + '</strong></td><td>' + BD.esc(t.desc) + '</td><td class="mono">' + t.qty + '</td><td class="mono"><strong>' + BD.fmtMoney(t.cost) + '</strong></td></tr>'; }).join('') +
        '</tbody></table></div>' : '<p class="muted">No parts issued yet.</p>') +
      '</div>' +
      '<div class="panel"><div class="panel-head"><h3>Usage History</h3></div>' +
        (BD.state.usages.length ? '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Part #</th><th>Qty</th><th>Cost</th><th>Equipment / Request</th><th>Issued To</th></tr></thead><tbody>' +
          BD.state.usages.map(function (u) {
            const eq = BD.state.equipment.find(function (e) { return e.id === u.equipmentId; });
            return '<tr><td class="mono">' + BD.esc(BD.fmtDateTime(u.date)) + '</td><td class="mono"><strong>' + BD.esc(u.partNo) + '</strong></td><td class="mono">' + u.qty + '</td><td class="mono">' + BD.fmtMoney(u.totalCost) + '</td><td>' + BD.esc(eq ? eq.name : (u.requestId || '—')) + '</td><td>' + BD.esc(u.issuedTo || '—') + '</td></tr>';
          }).join('') +
        '</tbody></table></div>' : '<p class="muted">Issue a part from the Parts tab to record usage.</p>') +
      '</div>';
  }

  /* ---- 5. Cycle Counts ---- */
  function renderCountsView(el) {
    el.innerHTML =
      '<div class="panel"><div class="panel-head"><h3>Cycle Count Adjustments</h3><span class="muted">Count any part from the Parts tab</span></div>' +
        (BD.state.cycleCounts.length ? '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Part #</th><th>Expected</th><th>Counted</th><th>Qty Variance</th><th>$ Variance</th><th>By</th></tr></thead><tbody>' +
          BD.state.cycleCounts.map(function (c) {
            const cls = c.varianceQty < 0 ? 'badge-danger' : (c.varianceQty > 0 ? 'badge-info' : 'badge-ok');
            return '<tr><td class="mono">' + BD.esc(c.date) + '</td><td class="mono"><strong>' + BD.esc(c.partNo) + '</strong></td><td class="mono">' + c.expectedQty + '</td><td class="mono">' + c.countedQty + '</td><td><span class="badge ' + cls + ' mono">' + (c.varianceQty > 0 ? '+' : '') + c.varianceQty + '</span></td><td class="mono">' + BD.fmtMoney(c.varianceCost) + '</td><td>' + BD.esc(c.countedBy || '—') + '</td></tr>';
          }).join('') +
        '</tbody></table></div>' : '<p class="muted">No cycle counts recorded yet.</p>') +
      '</div>';
  }

  /* ---- 6. Tool Crib ---- */
  function renderCribView(el) {
    el.innerHTML =
      '<div style="display:flex;justify-content:flex-end;margin-bottom:12px"><button type="button" class="btn btn-primary" id="btn-crib-out">+ Check Out Tool</button></div>' +
      (BD.state.toolCrib.length === 0
        ? '<div class="empty-state"><h3>Tool crib is empty</h3><p>Check out torque wrenches, gas monitors, or meters to roster personnel.</p></div>'
        : '<div class="table-wrap"><table><thead><tr><th>Tool / Serial</th><th>Checked Out To</th><th>Out / Due</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
            BD.state.toolCrib.map(function (t) {
              const overdue = t.status === 'Out' && t.dueAt && new Date(t.dueAt).getTime() < Date.now();
              const cls = t.status === 'Returned' ? 'badge-ok' : (overdue ? 'badge-danger' : 'badge-warn');
              const lbl = t.status === 'Returned' ? 'Returned' : (overdue ? 'OVERDUE' : 'Checked Out');
              return '<tr data-crib-id="' + BD.esc(t.id) + '"><td><strong>' + BD.esc(t.toolName) + '</strong><div class="item-meta mono">' + BD.esc(t.serial || '') + '</div></td>' +
                '<td>' + BD.esc(t.personName || '—') + '</td>' +
                '<td class="mono">' + BD.esc(BD.fmtDateTime(t.checkedOutAt)) + '<div class="item-meta">Due ' + BD.esc(BD.fmtDateTime(t.dueAt)) + '</div></td>' +
                '<td><span class="badge ' + cls + '">' + lbl + '</span></td>' +
                '<td>' + (t.status === 'Out' ? '<button type="button" class="btn btn-sm btn-ok" data-crib-in="' + BD.esc(t.id) + '">Check In</button>' : '<span class="muted">' + BD.esc(BD.fmtDateTime(t.returnedAt)) + '</span>') + '</td></tr>';
            }).join('') +
          '</tbody></table></div>');

    BD.$('btn-crib-out').addEventListener('click', openToolCheckoutModal);
    el.querySelectorAll('[data-crib-in]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const rec = BD.state.toolCrib.find(function (x) { return x.id === btn.getAttribute('data-crib-in'); });
        if (!rec) return;
        BD.snapshot();
        rec.status = 'Returned';
        rec.returnedAt = new Date().toISOString();
        BD.saveState('Checked in ' + rec.toolName + '.');
        BD.renderAll();
      });
    });
  }

  function openToolCheckoutModal() {
    const peopleOpts = BD.state.roster.map(function (p) {
      return '<option value="' + BD.esc(p.id) + '">' + BD.esc(p.name) + ' (' + BD.esc(p.company || p.badge) + ')</option>';
    }).join('');
    const body =
      '<div class="form-grid">' +
        '<div class="field"><label for="tc-name">Tool Name</label><input id="tc-name" placeholder="e.g. 4-Gas Monitor #2"></div>' +
        '<div class="field"><label for="tc-ser">Serial / Tag #</label><input id="tc-ser" placeholder="GAS-402"></div>' +
        '<div class="field"><label for="tc-person">Roster Person</label>' +
          (peopleOpts ? '<select id="tc-person">' + peopleOpts + '</select>' : '<input id="tc-person-free" placeholder="Contractor name">') +
        '</div>' +
        '<div class="field"><label for="tc-due">Due Back</label><input type="datetime-local" id="tc-due" value="' + BD.toLocalInputVal(BD.shiftEndIso()) + '"></div>' +
      '</div>';
    const foot = '<button type="button" class="btn" id="tc-cancel">Cancel</button><button type="button" class="btn btn-primary" id="tc-save">Check Out</button>';
    BD.openModal('Tool Crib Check-Out', body, foot, function () {
      BD.$('tc-cancel').addEventListener('click', BD.closeModal);
      BD.$('tc-save').addEventListener('click', function () {
        const toolName = BD.$('tc-name').value.trim();
        if (!toolName) { BD.showToast('Enter a tool name.', false); return; }
        let personId = '', personName = '';
        if (BD.$('tc-person')) {
          personId = BD.$('tc-person').value;
          const p = BD.state.roster.find(function (x) { return x.id === personId; });
          personName = p ? p.name : '';
        } else {
          personName = BD.$('tc-person-free').value.trim();
        }
        BD.snapshot();
        BD.state.toolCrib.unshift({
          id: BD.uid('tc'),
          toolName: toolName,
          serial: BD.$('tc-ser').value.trim(),
          personId: personId,
          personName: personName,
          checkedOutAt: new Date().toISOString(),
          dueAt: new Date(BD.$('tc-due').value).toISOString(),
          returnedAt: '',
          status: 'Out'
        });
        BD.saveState('Checked out ' + toolName + ' to ' + (personName || 'crew') + '.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  }

  /* ---- Modals: Add/Edit Part, Issue Part, Cycle Count, Quick QR Part ---- */
  BD.openPartModal = function (existing) {
    if (!existing && !BD.checkLimit('parts')) return;
    const isEdit = !!existing;
    const p = existing || { partNo: '', desc: '', mfr: '', mfrPartNo: '', unit: 'ea', unitCost: 0, supplier: '', stockroom: 'Main Crib', bin: '', cage: '', qty: 0, min: 2, max: 10, criticalEquipmentId: '' };
    const eqOpts = '<option value="">— Not a critical spare —</option>' + BD.state.equipment.map(function (e) {
      return '<option value="' + BD.esc(e.id) + '"' + (p.criticalEquipmentId === e.id ? ' selected' : '') + '>' + BD.esc(e.name) + '</option>';
    }).join('');
    const body =
      '<div class="form-grid">' +
        '<div class="field"><label for="pt-no">Part #</label><input id="pt-no" value="' + BD.esc(p.partNo) + '"></div>' +
        '<div class="field"><label for="pt-unit">Unit</label><input id="pt-unit" value="' + BD.esc(p.unit) + '"></div>' +
        '<div class="field form-full"><label for="pt-desc">Description</label><input id="pt-desc" value="' + BD.esc(p.desc) + '"></div>' +
        '<div class="field"><label for="pt-mfr">Manufacturer</label><input id="pt-mfr" value="' + BD.esc(p.mfr) + '"></div>' +
        '<div class="field"><label for="pt-mfrno">Mfr Part #</label><input id="pt-mfrno" value="' + BD.esc(p.mfrPartNo) + '"></div>' +
        '<div class="field"><label for="pt-cost">Unit Cost ($)</label><input type="number" step="0.01" id="pt-cost" value="' + (p.unitCost || 0) + '"></div>' +
        '<div class="field"><label for="pt-sup">Supplier</label><input id="pt-sup" value="' + BD.esc(p.supplier) + '"></div>' +
        '<div class="field"><label for="pt-room">Stockroom</label><input id="pt-room" value="' + BD.esc(p.stockroom) + '"></div>' +
        '<div class="field"><label for="pt-bin">Bin</label><input id="pt-bin" value="' + BD.esc(p.bin) + '"></div>' +
        '<div class="field"><label for="pt-cage">Cage</label><input id="pt-cage" value="' + BD.esc(p.cage) + '"></div>' +
        '<div class="field"><label for="pt-qty">Qty on Hand</label><input type="number" id="pt-qty" value="' + (p.qty || 0) + '"></div>' +
        '<div class="field"><label for="pt-min">Min (Reorder Point)</label><input type="number" id="pt-min" value="' + (p.min || 0) + '"></div>' +
        '<div class="field"><label for="pt-max">Max</label><input type="number" id="pt-max" value="' + (p.max || 0) + '"></div>' +
        '<div class="field form-full"><label for="pt-crit">Critical Spare For Equipment (optional)</label><select id="pt-crit">' + eqOpts + '</select></div>' +
      '</div>';
    const foot = '<button type="button" class="btn" id="pt-cancel">Cancel</button><button type="button" class="btn btn-primary" id="pt-save">' + (isEdit ? 'Save Part' : 'Add Part') + '</button>';
    BD.openModal(isEdit ? 'Edit MRO Part' : 'Add MRO Part', body, foot, function () {
      BD.$('pt-cancel').addEventListener('click', BD.closeModal);
      BD.$('pt-save').addEventListener('click', function () {
        const partNo = BD.$('pt-no').value.trim();
        if (!partNo) { BD.showToast('Please enter a Part #.', false); return; }
        BD.snapshot();
        const rec = isEdit ? existing : { id: BD.uid('pt') };
        rec.partNo = partNo;
        rec.desc = BD.$('pt-desc').value.trim();
        rec.mfr = BD.$('pt-mfr').value.trim();
        rec.mfrPartNo = BD.$('pt-mfrno').value.trim();
        rec.unit = BD.$('pt-unit').value.trim() || 'ea';
        rec.unitCost = parseFloat(BD.$('pt-cost').value) || 0;
        rec.supplier = BD.$('pt-sup').value.trim();
        rec.stockroom = BD.$('pt-room').value.trim();
        rec.bin = BD.$('pt-bin').value.trim();
        rec.cage = BD.$('pt-cage').value.trim();
        rec.qty = parseInt(BD.$('pt-qty').value, 10) || 0;
        rec.min = parseInt(BD.$('pt-min').value, 10) || 0;
        rec.max = parseInt(BD.$('pt-max').value, 10) || 0;
        rec.criticalEquipmentId = BD.$('pt-crit').value;
        if (!isEdit) BD.state.parts.unshift(rec);
        BD.saveState(isEdit ? 'Updated part ' + rec.partNo + '.' : 'Added part ' + rec.partNo + '.');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };

  BD.openIssuePartModal = function (part) {
    const eqOpts = '<option value="">— None —</option>' + BD.state.equipment.map(function (e) {
      return '<option value="' + BD.esc(e.id) + '"' + (part.criticalEquipmentId === e.id ? ' selected' : '') + '>' + BD.esc(e.name) + '</option>';
    }).join('');
    const reqOpts = '<option value="">— None —</option>' + BD.state.requests.map(function (r) {
      return '<option value="' + BD.esc(r.id) + '">' + BD.esc(r.area) + ' / ' + BD.esc(r.colLine) + ' — ' + BD.esc(r.scope.slice(0, 42)) + '</option>';
    }).join('');
    const body =
      '<p style="margin-top:0"><strong class="mono">' + BD.esc(part.partNo) + '</strong> · ' + BD.esc(part.desc) + '<br><span class="muted">On hand: ' + part.qty + ' ' + BD.esc(part.unit) + ' @ ' + BD.fmtMoney(part.unitCost) + '</span></p>' +
      '<div class="form-grid">' +
        '<div class="field"><label for="is-qty">Qty to Issue</label><input type="number" min="1" id="is-qty" value="1"></div>' +
        '<div class="field"><label for="is-who">Issued To</label><input id="is-who" placeholder="Tech / contractor name"></div>' +
        '<div class="field form-full"><label for="is-eq">Charge to Equipment</label><select id="is-eq">' + eqOpts + '</select></div>' +
        '<div class="field form-full"><label for="is-req">Link to Work Request (optional)</label><select id="is-req">' + reqOpts + '</select></div>' +
      '</div>';
    const foot = '<button type="button" class="btn" id="is-cancel">Cancel</button><button type="button" class="btn btn-primary" id="is-save">Issue Part</button>';
    BD.openModal('Issue MRO Part', body, foot, function () {
      BD.$('is-cancel').addEventListener('click', BD.closeModal);
      BD.$('is-save').addEventListener('click', function () {
        const qty = Math.max(1, parseInt(BD.$('is-qty').value, 10) || 1);
        BD.snapshot();
        part.qty = Math.max(0, (Number(part.qty) || 0) - qty);
        const totalCost = qty * (Number(part.unitCost) || 0);
        BD.state.usages.unshift({
          id: BD.uid('us'),
          date: new Date().toISOString(),
          partId: part.id,
          partNo: part.partNo,
          desc: part.desc,
          qty: qty,
          unitCost: Number(part.unitCost) || 0,
          totalCost: totalCost,
          equipmentId: BD.$('is-eq').value,
          requestId: BD.$('is-req').value,
          issuedTo: BD.$('is-who').value.trim()
        });
        BD.saveState('Issued ' + qty + ' × ' + part.partNo + ' (' + BD.fmtMoney(totalCost) + ').');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };

  BD.openCycleCountModal = function (part) {
    const body =
      '<p style="margin-top:0"><strong class="mono">' + BD.esc(part.partNo) + '</strong> · ' + BD.esc(part.desc) + '<br><span class="muted">System qty on hand: <strong>' + part.qty + '</strong> · Unit cost: ' + BD.fmtMoney(part.unitCost) + '</span></p>' +
      '<div class="form-grid">' +
        '<div class="field"><label for="cc-qty">Physical Counted Qty</label><input type="number" min="0" id="cc-qty" value="' + (part.qty || 0) + '"></div>' +
        '<div class="field"><label for="cc-by">Counted By</label><input id="cc-by" placeholder="Your name"></div>' +
      '</div>' +
      '<div id="cc-var-preview" class="banner banner-accent" style="margin-top:10px">Variance: 0 ($0.00)</div>';
    const foot = '<button type="button" class="btn" id="cc-cancel">Cancel</button><button type="button" class="btn btn-primary" id="cc-save">Post Adjustment</button>';
    BD.openModal('Cycle Count — ' + part.partNo, body, foot, function () {
      function upd() {
        const cnt = parseInt(BD.$('cc-qty').value, 10) || 0;
        const vq = cnt - (Number(part.qty) || 0);
        const vc = vq * (Number(part.unitCost) || 0);
        BD.$('cc-var-preview').textContent = 'Variance: ' + (vq > 0 ? '+' : '') + vq + ' ' + (part.unit || 'ea') + ' (' + BD.fmtMoney(vc) + ')';
      }
      BD.$('cc-qty').addEventListener('input', upd);
      BD.$('cc-cancel').addEventListener('click', BD.closeModal);
      BD.$('cc-save').addEventListener('click', function () {
        const cnt = Math.max(0, parseInt(BD.$('cc-qty').value, 10) || 0);
        const exp = Number(part.qty) || 0;
        const vq = cnt - exp;
        const vc = vq * (Number(part.unitCost) || 0);
        BD.snapshot();
        part.qty = cnt;
        BD.state.cycleCounts.unshift({
          id: BD.uid('cc'),
          date: BD.todayIso(0),
          partId: part.id,
          partNo: part.partNo,
          desc: part.desc,
          expectedQty: exp,
          countedQty: cnt,
          varianceQty: vq,
          varianceCost: vc,
          countedBy: BD.$('cc-by').value.trim()
        });
        BD.saveState('Recorded cycle count for ' + part.partNo + ' (variance ' + vq + ').');
        BD.closeModal();
        BD.renderAll();
      });
    });
  };

  BD.openPartQuickModal = function (part) {
    const body =
      '<div style="padding:4px 0"><strong class="mono" style="font-size:1.1rem">' + BD.esc(part.partNo) + '</strong>' +
      '<p style="margin:6px 0">' + BD.esc(part.desc) + '</p>' +
      '<div class="item-meta">Location: ' + BD.esc(part.stockroom) + ' / Bin ' + BD.esc(part.bin) + ' · On hand: <strong>' + part.qty + ' ' + BD.esc(part.unit) + '</strong> (Min ' + part.min + ')</div></div>';
    const foot =
      '<button type="button" class="btn" id="qp-count">Cycle Count</button>' +
      '<button type="button" class="btn btn-primary" id="qp-issue">Issue Part</button>';
    BD.openModal('QR Bin Scan — ' + part.partNo, body, foot, function () {
      BD.$('qp-issue').addEventListener('click', function () { BD.openIssuePartModal(part); });
      BD.$('qp-count').addEventListener('click', function () { BD.openCycleCountModal(part); });
    });
  };

  /* ---- CSV Export & Import ---- */
  function exportPartsCsv() {
    if (!BD.requirePro('CSV Parts Export')) return;
    const header = ['PartNumber', 'Description', 'Manufacturer', 'MfrPartNumber', 'Unit', 'UnitCost', 'Supplier', 'Stockroom', 'Bin', 'Cage', 'QtyOnHand', 'Min', 'Max'];
    const lines = [header.join(',')].concat(BD.state.parts.map(function (p) {
      return [p.partNo, p.desc, p.mfr, p.mfrPartNo, p.unit, p.unitCost, p.supplier, p.stockroom, p.bin, p.cage, p.qty, p.min, p.max].map(BD.csvCell).join(',');
    }));
    BD.downloadText('BayDesk-MRO-Parts-' + BD.todayIso(0) + '.csv', lines.join('\n'), 'text/csv;charset=utf-8');
    BD.showToast('Exported ' + BD.state.parts.length + ' parts to CSV.', false);
  }

  function handleCsvImport(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      const rows = BD.parseCsv(String(reader.result || ''));
      if (rows.length < 2) { BD.showToast('CSV needs a header row and at least one part row.', false); return; }
      const max = BD.isPro() ? Infinity : (BD.CFG.FREE_MAX_PARTS || 25);
      let added = 0;
      let skippedLimit = 0;
      BD.snapshot();
      for (let i = 1; i < rows.length; i++) {
        if (BD.state.parts.length >= max) { skippedLimit++; continue; }
        const r = rows[i];
        if (!r[0]) continue;
        BD.state.parts.push({
          id: BD.uid('pt'),
          partNo: r[0] || '',
          desc: r[1] || '',
          mfr: r[2] || '',
          mfrPartNo: r[3] || '',
          unit: r[4] || 'ea',
          unitCost: parseFloat(r[5]) || 0,
          supplier: r[6] || '',
          stockroom: r[7] || 'Main Crib',
          bin: r[8] || '',
          cage: r[9] || '',
          qty: parseInt(r[10], 10) || 0,
          min: parseInt(r[11], 10) || 0,
          max: parseInt(r[12], 10) || 0,
          criticalEquipmentId: ''
        });
        added++;
      }
      BD.saveState('Imported ' + added + ' parts from CSV' + (skippedLimit ? ' (' + skippedLimit + ' skipped at free limit)' : '') + '.');
      if (skippedLimit) BD.openProModal('Free tier includes up to ' + max + ' MRO parts. Unlock Pro for unlimited CSV imports.');
      BD.renderAll();
    };
    reader.readAsText(file);
  }
})();
