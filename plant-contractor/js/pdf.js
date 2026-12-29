/* BayDesk — pdf.js: jsPDF exports (Permit, Daily Report, Wallet Roster Cards, PO) & QR Label modal */
(function () {
  'use strict';
  const BD = (window.BayDesk = window.BayDesk || {});

  function getJsPDF() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      BD.showToast('PDF library still loading — please try again in a moment.', false);
      return null;
    }
    return window.jspdf.jsPDF;
  }

  function headerBar(doc, title, subtitle) {
    doc.setFillColor(17, 20, 24);
    doc.rect(0, 0, 215.9, 24, 'F');
    doc.setFillColor(232, 89, 12);
    doc.rect(0, 24, 215.9, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(title, 14, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(200, 209, 220);
    doc.text(subtitle || '', 14, 18.5);
    doc.setTextColor(20, 24, 30);
  }

  BD.exportPermitPdf = async function (permit) {
    if (!BD.requirePro('Printable Safety Permit PDF')) return false;
    const JsPDF = getJsPDF();
    if (!JsPDF) return false;
    const doc = new JsPDF({ unit: 'mm', format: 'letter' });
    const plant = (BD.state.plant && BD.state.plant.name) || 'Plant';
    headerBar(doc, 'SAFETY WORK PERMIT — ' + (permit.type || '').toUpperCase(), plant + '  |  Permit #' + (permit.number || permit.id));

    let y = 33;
    doc.setFillColor(254, 244, 226);
    doc.setDrawColor(161, 92, 7);
    doc.rect(14, y, 188, 10, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 62, 4);
    doc.text('GENERAL TEMPLATE — Follow your site\'s permit program and applicable regulations.', 17, y + 6.3);
    doc.setTextColor(20, 24, 30);
    y += 16;

    doc.setFontSize(10);
    const meta = [
      ['Area / Column Line:', (permit.area || '—') + ' / ' + (permit.colLine || '—')],
      ['Status:', permit.status || 'Open'],
      ['Start Time:', BD.fmtDateTime(permit.startTime)],
      ['Expires (Shift End):', BD.fmtDateTime(permit.expiresAt)],
      ['Assigned Crew:', permit.crew || '—'],
      ['Scope of Work:', permit.scope || '—']
    ];
    meta.forEach(function (row) {
      doc.setFont('helvetica', 'bold');
      doc.text(row[0], 14, y);
      doc.setFont('helvetica', 'normal');
      const lines = doc.splitTextToSize(String(row[1]), 140);
      doc.text(lines, 58, y);
      y += Math.max(6.5, lines.length * 5.2 + 1.5);
    });

    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Pre-Work Safety Checklist', 14, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    (permit.checklist || []).forEach(function (item) {
      if (y > 225) { doc.addPage(); y = 20; }
      doc.text((item.done ? '[X]  ' : '[ ]  ') + item.text, 16, y);
      y += 6;
    });

    y = Math.max(y + 8, 185);
    if (y > 230) { doc.addPage(); y = 24; }
    const issuerSig = await BD.mediaGet(permit.issuerSigId);
    const receiverSig = await BD.mediaGet(permit.receiverSigId);

    doc.setDrawColor(180, 188, 198);
    doc.rect(14, y, 88, 38);
    doc.rect(112, y, 88, 38);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Permit Issuer: ' + (permit.issuerName || '—'), 17, y + 6);
    doc.text('Permit Receiver: ' + (permit.receiverName || '—'), 115, y + 6);
    if (issuerSig) {
      try { doc.addImage(issuerSig, 'PNG', 17, y + 9, 80, 24); } catch (_) {}
    }
    if (receiverSig) {
      try { doc.addImage(receiverSig, 'PNG', 115, y + 9, 80, 24); } catch (_) {}
    }

    doc.setFontSize(8);
    doc.setTextColor(100, 110, 122);
    doc.text('Generated locally by BayDesk — ' + new Date().toLocaleString(), 14, 268);
    doc.save('BayDesk-Permit-' + (permit.number || permit.id).replace(/[^a-zA-Z0-9_-]/g, '') + '.pdf');
    return true;
  };

  BD.exportDailyReportPdf = function () {
    if (!BD.requirePro('Daily Plant Report PDF')) return false;
    const JsPDF = getJsPDF();
    if (!JsPDF) return false;
    const doc = new JsPDF({ unit: 'mm', format: 'letter' });
    const plant = (BD.state.plant && BD.state.plant.name) || 'Plant';
    headerBar(doc, 'DAILY CONTRACTOR SHIFT REPORT', plant + '  |  ' + new Date().toLocaleDateString());

    const mttr = BD.plantMttr();
    const openPermits = BD.state.permits.filter(function (p) { return p.status === 'Open'; });
    const openReqs = BD.state.requests.filter(function (r) { return r.status !== 'Signed off'; });
    const lowStock = BD.state.parts.filter(function (p) { return Number(p.qty) <= Number(p.min); });

    let y = 34;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Shift Summary', 14, y);
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('Open Permits: ' + openPermits.length + '   |   Open Requests: ' + openReqs.length + '   |   MTTR: ' + mttr.mttrMin + ' min   |   Low/Out Stock: ' + lowStock.length, 14, y);
    y += 10;

    function section(heading, rows) {
      if (y > 245) { doc.addPage(); y = 20; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(heading, 14, y);
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      if (!rows.length) {
        doc.text('None.', 16, y);
        y += 6;
        return;
      }
      rows.forEach(function (line) {
        if (y > 260) { doc.addPage(); y = 20; }
        const wrapped = doc.splitTextToSize('• ' + line, 184);
        doc.text(wrapped, 16, y);
        y += wrapped.length * 4.8 + 1.5;
      });
      y += 4;
    }

    section('Open Safety Permits (' + openPermits.length + ')', openPermits.map(function (p) {
      const exp = new Date(p.expiresAt).getTime() < Date.now() ? ' [EXPIRED]' : '';
      return (p.number || p.id) + ' · ' + p.type + ' · ' + p.area + ' / ' + p.colLine + ' · Crew: ' + (p.crew || '—') + exp;
    }));

    section('Open Work Requests (' + openReqs.length + ')', openReqs.map(function (r) {
      return '[' + r.priority + ' / ' + r.status + '] ' + r.area + ' / ' + r.colLine + ' — ' + r.scope;
    }));

    section('Low Stock & Out-of-Stock MRO Parts (' + lowStock.length + ')', lowStock.map(function (p) {
      return p.partNo + ' (' + p.desc + ') — On hand: ' + p.qty + ' / Min: ' + p.min + ' (Bin ' + (p.bin || '—') + ')';
    }));

    doc.save('BayDesk-Daily-Report-' + BD.todayIso(0) + '.pdf');
    return true;
  };

  BD.exportRosterCardsPdf = function () {
    if (!BD.requirePro('Wallet-Size Roster Cards PDF')) return false;
    const JsPDF = getJsPDF();
    if (!JsPDF) return false;
    const doc = new JsPDF({ unit: 'mm', format: 'letter' });
    const plant = (BD.state.plant && BD.state.plant.name) || 'Plant';
    const cardW = 88.9; // 3.5 in
    const cardH = 50.8; // 2.0 in
    const startX = 16;
    const startY = 18;
    const gapX = 6;
    const gapY = 6;

    BD.state.roster.forEach(function (person, idx) {
      if (idx > 0 && idx % 8 === 0) doc.addPage();
      const pos = idx % 8;
      const col = pos % 2;
      const row = Math.floor(pos / 2);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);

      doc.setDrawColor(160, 170, 180);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

      doc.setFillColor(17, 20, 24);
      doc.rect(x, y, cardW, 11, 'F');
      doc.setFillColor(232, 89, 12);
      doc.rect(x, y + 11, cardW, 1.2, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(person.name || 'Contractor', x + 3, y + 6.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text('Badge #' + (person.badge || '—'), x + cardW - 3, y + 6.5, { align: 'right' });

      doc.setTextColor(20, 24, 30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text((person.company || '') + ' · ' + (person.trade || ''), x + 3, y + 17);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text(plant + '  |  ' + (person.phone || ''), x + 3, y + 21.5);

      let cy = y + 27;
      (person.certs || []).slice(0, 4).forEach(function (c) {
        const days = BD.daysUntil(c.expiry);
        const flag = days !== null && days < 0 ? ' [EXPIRED]' : (days !== null && days <= 30 ? ' [EXPIRING]' : '');
        doc.text('• ' + c.type + ' — exp ' + (c.expiry || '—') + flag, x + 3, cy);
        cy += 4.6;
      });
    });

    doc.save('BayDesk-Roster-Cards-' + BD.todayIso(0) + '.pdf');
    return true;
  };

  BD.exportPoPdf = function (po) {
    if (!BD.requirePro('Printable Purchase Order PDF')) return false;
    const JsPDF = getJsPDF();
    if (!JsPDF) return false;
    const doc = new JsPDF({ unit: 'mm', format: 'letter' });
    const plant = (BD.state.plant && BD.state.plant.name) || 'Plant';
    headerBar(doc, 'PURCHASE ORDER / REQUISITION — ' + (po.number || po.id), plant + '  |  Status: ' + (po.status || 'Open'));

    let y = 34;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Supplier: ' + (po.supplier || '—'), 14, y);
    doc.text('Date: ' + BD.fmtDate(po.date), 140, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    if (po.notes) { doc.text('Notes: ' + po.notes, 14, y); y += 7; }

    y += 3;
    doc.setFillColor(233, 236, 239);
    doc.rect(14, y - 4, 188, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.text('Part #', 16, y);
    doc.text('Description', 50, y);
    doc.text('Ord', 132, y, { align: 'right' });
    doc.text('Rcv', 148, y, { align: 'right' });
    doc.text('Unit $', 174, y, { align: 'right' });
    doc.text('Ext $', 199, y, { align: 'right' });
    y += 7;

    doc.setFont('helvetica', 'normal');
    let total = 0;
    (po.lines || []).forEach(function (ln) {
      const ext = (Number(ln.qtyOrdered) || 0) * (Number(ln.unitCost) || 0);
      total += ext;
      doc.text(String(ln.partNo || ''), 16, y);
      doc.text(doc.splitTextToSize(String(ln.desc || ''), 72)[0], 50, y);
      doc.text(String(ln.qtyOrdered || 0), 132, y, { align: 'right' });
      doc.text(String(ln.qtyReceived || 0), 148, y, { align: 'right' });
      doc.text(BD.fmtMoney(ln.unitCost), 174, y, { align: 'right' });
      doc.text(BD.fmtMoney(ext), 199, y, { align: 'right' });
      y += 6.5;
    });

    y += 4;
    doc.setDrawColor(180, 188, 198);
    doc.line(130, y - 3, 202, y - 3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Total: ' + BD.fmtMoney(total), 199, y + 3, { align: 'right' });

    doc.save('BayDesk-PO-' + (po.number || po.id).replace(/[^a-zA-Z0-9_-]/g, '') + '.pdf');
    return true;
  };

  BD.openQrModal = function (title, subtitle, targetUrl) {
    if (!BD.requirePro('QR Labels & Quick-Scan Links')) return;
    let qrSrc = '';
    try { qrSrc = BD.makeQrDataUrl(targetUrl, 7); } catch (e) { BD.showToast(e.message, false); return; }
    const body =
      '<div style="text-align:center;padding:8px 0">' +
        '<div style="font-weight:800;font-size:1.05rem;margin-bottom:4px">' + BD.esc(title) + '</div>' +
        '<div style="color:var(--muted);font-size:0.9rem;margin-bottom:14px">' + BD.esc(subtitle) + '</div>' +
        '<img id="qr-preview-img" src="' + qrSrc + '" alt="QR code for ' + BD.esc(title) + '" style="width:220px;height:220px;border:1px solid var(--line);border-radius:10px;background:#fff;padding:8px">' +
        '<div class="mono" style="font-size:0.75rem;color:var(--muted);word-break:break-all;margin-top:10px">' + BD.esc(targetUrl) + '</div>' +
        '<div class="notice-disclaimer" style="margin-top:14px;text-align:left"><strong>Local-device note:</strong> Scans open in the scanning device\'s browser and save locally on that device — no server is involved.</div>' +
      '</div>';
    const foot =
      '<button type="button" class="btn" id="qr-dl-btn">Download PNG</button>' +
      '<button type="button" class="btn btn-primary" id="qr-print-btn">Print Label</button>';
    BD.openModal('QR Label', body, foot, function () {
      BD.$('qr-dl-btn').addEventListener('click', function () {
        const a = document.createElement('a');
        a.href = qrSrc;
        a.download = 'BayDesk-QR-' + title.replace(/[^a-zA-Z0-9_-]/g, '_') + '.png';
        a.click();
      });
      BD.$('qr-print-btn').addEventListener('click', function () {
        const w = window.open('', '_blank', 'width=420,height=520');
        if (!w) return;
        w.document.write('<!doctype html><html><body style="font-family:sans-serif;text-align:center;padding:24px"><h2 style="margin:0 0 6px">' + BD.esc(title) + '</h2><p style="margin:0 0 12px;color:#444">' + BD.esc(subtitle) + '</p><img src="' + qrSrc + '" style="width:240px;height:240px"><p style="font-size:11px;color:#666">BayDesk · Local-device QR</p><script>window.onload=function(){window.print();};</script></body></html>');
        w.document.close();
      });
    });
  };
})();
