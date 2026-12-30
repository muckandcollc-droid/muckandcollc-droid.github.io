/* ============================================================
   CribDesk — Core State, Security/Unlock, CSV, JSON & Helpers
   ============================================================ */
window.CRIBDESK = (function () {
  var STORAGE_KEY = 'cribdesk_state_v1';
  var PRO_KEY = 'cribdesk_pro_unlocked';
  var CODE_KEY = 'cribdesk_unlock_code';
  var THEME_KEY = 'cribdesk_theme';
  var CFG = window.CRIBDESK_CONFIG || {};

  var state = null;
  var undoSnapshot = null;
  var toastTimer = null;

  function defaultState() {
    return {
      settings: {
        shopName: 'My Tool Crib & MRO Storeroom',
        deadStockDays: 90,
        lastBackupAt: null,
        onboardingDismissed: false
      },
      parts: [],
      machines: [],
      checkouts: [],
      transactions: []
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      savedRaw = raw;
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.parts)) {
          state = Object.assign(defaultState(), parsed);
          state.settings = Object.assign(defaultState().settings, parsed.settings || {});
          state.machines = Array.isArray(parsed.machines) ? parsed.machines : [];
          state.checkouts = Array.isArray(parsed.checkouts) ? parsed.checkouts : [];
          state.transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
          return state;
        }
      }
    } catch (e) { /* ignore corrupt storage */ }
    state = defaultState();
    return state;
  }

  var lastSaveOk = true;
  var savedRaw = null;

  function showStorageError() {
    var b = document.getElementById('storage-error-banner');
    if (!b) {
      b = document.createElement('div');
      b.id = 'storage-error-banner';
      b.className = 'storage-error-banner';
      b.setAttribute('role', 'alert');
      b.innerHTML = '<strong>Not saved.</strong> Your browser storage is full or unavailable, so the last change is only on screen and will be lost if you reload. Download a JSON backup now, then free up space or remove old data. <button type="button" class="btn btn-xs" id="storage-error-backup">Download JSON Backup</button>';
      document.body.appendChild(b);
      var btn = document.getElementById('storage-error-backup');
      if (btn) btn.addEventListener('click', function () {
        downloadFile('CribDesk-Backup-' + new Date().toLocaleDateString('en-CA') + '.json', JSON.stringify(state, null, 2), 'application/json');
      });
    }
    b.classList.remove('hidden');
  }

  function hideStorageError() {
    var b = document.getElementById('storage-error-banner');
    if (b) b.classList.add('hidden');
  }

  function saveState(recordUndo) {
    if (recordUndo && state) {
      try { undoSnapshot = JSON.stringify(state); } catch (e) {}
    }
    try {
      var raw = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, raw);
      savedRaw = raw;
      lastSaveOk = true;
      hideStorageError();
      return true;
    } catch (e) {
      lastSaveOk = false;
      showStorageError();
      return false;
    }
  }

  function saveOk() { return lastSaveOk; }

  /* Another tab changed the saved data: reload it here and tell the app. */
  window.addEventListener('storage', function (e) {
    if (e.key !== STORAGE_KEY && e.key !== null) return;
    if (e.key === STORAGE_KEY && e.newValue === savedRaw) return;
    loadState();
    try { window.dispatchEvent(new CustomEvent('cribdesk:external-change')); } catch (err) {
      var ev = document.createEvent('Event'); ev.initEvent('cribdesk:external-change', false, false); window.dispatchEvent(ev);
    }
  });

  function getState() {
    if (!state) loadState();
    return state;
  }

  function setState(next, allowUndo) {
    if (allowUndo && state) {
      try { undoSnapshot = JSON.stringify(state); } catch (e) {}
    }
    state = next;
    return saveState(false);
  }

  function undo() {
    if (!undoSnapshot) return false;
    try {
      state = JSON.parse(undoSnapshot);
      undoSnapshot = null;
      saveState(false);
      return true;
    } catch (e) { return false; }
  }

  /* Pure-JS SHA-256 fallback so unlock works over both HTTPS and local HTTP */
  function sha256Sync(ascii) {
    function rightRotate(value, amount) { return (value >>> amount) | (value << (32 - amount)); }
    var mathPow = Math.pow, maxWord = mathPow(2, 32), result = '', words = [];
    var asciiBitLength = ascii.length * 8;
    var hash = [], k = [], primeCounter = 0, isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (var i2 = 0; i2 < ascii.length; i2++) {
      var j2 = ascii.charCodeAt(i2);
      words[i2 >> 2] |= j2 << (((3 - i2) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (var j = 0; j < words.length;) {
      var w = words.slice(j, (j += 16));
      var oldHash = hash.slice(0);
      for (var i3 = 0; i3 < 64; i3++) {
        var w15 = w[i3 - 15], w2 = w[i3 - 2];
        var a = hash[0], e = hash[4];
        var temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) + k[i3] +
          (w[i3] = i3 < 16 ? w[i3] : (w[i3 - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
            w[i3 - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (var i4 = 0; i4 < 8; i4++) hash[i4] = (hash[i4] + oldHash[i4]) | 0;
    }
    for (var i5 = 0; i5 < 8; i5++) {
      for (var j5 = 3; j5 + 1; j5--) {
        var b = (hash[i5] >> (j5 * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  async function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle && window.isSecureContext) {
      try {
        var buf = new TextEncoder().encode(str);
        var digest = await window.crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest)).map(function (b) {
          return b.toString(16).padStart(2, '0');
        }).join('');
      } catch (e) { /* fall back */ }
    }
    return sha256Sync(str);
  }

  function isPro() {
    try { return localStorage.getItem(PRO_KEY) === '1'; } catch (e) { return false; }
  }

  function getSavedCode() {
    try { return localStorage.getItem(CODE_KEY) || ''; } catch (e) { return ''; }
  }

  async function verifyAndUnlock(rawCode) {
    var clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return { ok: false, error: 'Please enter an unlock code.' };
    var hash = await sha256Hex(clean);
    var hashes = (CFG.PRO_UNLOCK_CODE_HASHES || []).map(function (h) { return String(h).toLowerCase(); });
    if (hashes.indexOf(hash.toLowerCase()) !== -1) {
      try {
        localStorage.setItem(PRO_KEY, '1');
        localStorage.setItem(CODE_KEY, clean);
      } catch (e) {}
      return { ok: true, code: clean };
    }
    return { ok: false, error: 'That code is not valid. Check for typos or email ' + (CFG.SUPPORT_EMAIL || 'support@muckandcollc.com') + '.' };
  }

  function showUnlockBanner(code) {
    var banner = document.getElementById('unlock-code-banner');
    var codeEl = document.getElementById('saved-unlock-code');
    if (banner && codeEl) {
      codeEl.textContent = code || getSavedCode() || '';
      banner.classList.remove('hidden');
    }
  }

  function getRestoreLink(code) {
    var c = code || getSavedCode();
    var base = CFG.APP_URL || (window.location.origin + window.location.pathname);
    return c ? (base + '?unlock=' + encodeURIComponent(c)) : base;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function money(n) {
    var v = Number(n) || 0;
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function uid(prefix) {
    return (prefix || 'ID') + '-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  function shortDate(iso) {
    if (!iso) return '—';
    return String(iso).slice(0, 10);
  }

  function daysSince(iso) {
    if (!iso) return 9999;
    var t = Date.parse(iso);
    if (isNaN(t)) return 9999;
    return Math.floor((Date.now() - t) / 86400000);
  }

  function isOverdue(co) {
    if (!co || co.returnedAt || !co.dueBack) return false;
    var today = new Date().toISOString().slice(0, 10);
    return String(co.dueBack).slice(0, 10) < today;
  }

  function makeQrSvg(text) {
    if (typeof window.qrcode !== 'function') return '';
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(String(text));
      qr.make();
      return qr.createSvgTag({ scalable: true, margin: 1 });
    } catch (e) { return ''; }
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && isNaN(Number(s)))) s = "'" + s;
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCSV(filename, headers, rows) {
    var lines = [headers.map(csvCell).join(',')];
    rows.forEach(function (r) { lines.push(r.map(csvCell).join(',')); });
    downloadFile(filename, lines.join('\r\n'), 'text/csv;charset=utf-8');
  }

  /* RFC-4180 style CSV parser */
  function parseCSV(text) {
    var rows = [], row = [], cur = '', inQ = false;
    var s = String(text || '').replace(/^\uFEFF/, '');
    for (var i = 0; i < s.length; i++) {
      var ch = s[i], next = s[i + 1];
      if (inQ) {
        if (ch === '"' && next === '"') { cur += '"'; i++; }
        else if (ch === '"') { inQ = false; }
        else { cur += ch; }
      } else {
        if (ch === '"') { inQ = true; }
        else if (ch === ',') { row.push(cur.trim()); cur = ''; }
        else if (ch === '\r' && next === '\n') { row.push(cur.trim()); rows.push(row); row = []; cur = ''; i++; }
        else if (ch === '\n' || ch === '\r') { row.push(cur.trim()); rows.push(row); row = []; cur = ''; }
        else { cur += ch; }
      }
    }
    if (cur.length || row.length) { row.push(cur.trim()); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (c) { return c !== ''; }); });
    rows.unclosedQuote = inQ;
    return rows;
  }

  function showToast(msg, withUndo) {
    var toast = document.getElementById('undo-toast');
    var msgEl = document.getElementById('toast-msg');
    var undoBtn = document.getElementById('toast-undo-btn');
    if (!toast || !msgEl) return;
    msgEl.textContent = msg;
    if (undoBtn) undoBtn.classList.toggle('hidden', !withUndo);
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.add('hidden'); }, 4500);
  }

  var modalOpener = null;
  var modalKeyHandler = null;

  function focusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'), function (el) {
      return el.offsetParent !== null || el === document.activeElement;
    });
  }

  function openModal(title, bodyHtml, footHtml) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    if (!document.getElementById('active-modal-backdrop')) modalOpener = document.activeElement;
    root.innerHTML =
      '<div class="modal-backdrop" id="active-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="active-modal-title" tabindex="-1">' +
        '<div class="modal-card">' +
          '<div class="modal-head">' +
            '<h2 id="active-modal-title">' + esc(title) + '</h2>' +
            '<button type="button" class="btn btn-xs" id="modal-close-x" aria-label="Close">✕</button>' +
          '</div>' +
          '<div class="modal-body">' + bodyHtml + '</div>' +
          (footHtml ? '<div class="modal-foot">' + footHtml + '</div>' : '') +
        '</div>' +
      '</div>';
    var bd = document.getElementById('active-modal-backdrop');
    var cx = document.getElementById('modal-close-x');
    if (cx) cx.addEventListener('click', closeModal);
    if (bd) bd.addEventListener('click', function (e) { if (e.target === bd) closeModal(); });
    if (bd) {
      labelControls(bd);
      var first = bd.querySelector('.modal-body input:not([type="hidden"]), .modal-body select, .modal-body textarea') || focusables(bd)[0] || bd;
      try { first.focus(); } catch (e) {}
      if (modalKeyHandler) document.removeEventListener('keydown', modalKeyHandler, true);
      modalKeyHandler = function (e) {
        var dlg = document.getElementById('active-modal-backdrop');
        if (!dlg) return;
        if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); closeModal(); return; }
        if (e.key !== 'Tab') return;
        var f = focusables(dlg);
        if (!f.length) { e.preventDefault(); dlg.focus(); return; }
        var firstEl = f[0], lastEl = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === firstEl || !dlg.contains(document.activeElement))) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && (document.activeElement === lastEl || !dlg.contains(document.activeElement))) { e.preventDefault(); firstEl.focus(); }
      };
      document.addEventListener('keydown', modalKeyHandler, true);
    }
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    var wasOpen = !!document.getElementById('active-modal-backdrop');
    if (root) root.innerHTML = '';
    if (modalKeyHandler) { document.removeEventListener('keydown', modalKeyHandler, true); modalKeyHandler = null; }
    if (wasOpen && modalOpener && document.contains(modalOpener) && typeof modalOpener.focus === 'function') {
      try { modalOpener.focus(); } catch (e) {}
    }
    if (wasOpen) modalOpener = null;
  }

  /* Give every form control a programmatic label. */
  var autoLabelSeq = 0;
  function labelControls(scope) {
    scope = scope || document;
    Array.prototype.forEach.call(scope.querySelectorAll('label:not([for])'), function (lab) {
      if (lab.querySelector('input, select, textarea')) return;
      var holder = lab.closest('.form-field') || lab.parentElement;
      if (!holder) return;
      var ctl = holder.querySelector('input:not([type="hidden"]), select, textarea');
      if (!ctl || (lab.compareDocumentPosition(ctl) & Node.DOCUMENT_POSITION_PRECEDING)) return;
      if (!ctl.id) ctl.id = 'auto-field-' + (++autoLabelSeq);
      lab.setAttribute('for', ctl.id);
    });
    Array.prototype.forEach.call(scope.querySelectorAll('input, select, textarea'), function (ctl) {
      if (ctl.type === 'hidden') return;
      if (ctl.getAttribute('aria-label') || ctl.getAttribute('aria-labelledby')) return;
      if (ctl.id && scope.querySelector('label[for="' + ctl.id + '"]')) return;
      if (ctl.closest('label')) return;
      var hint = ctl.getAttribute('placeholder') || ctl.getAttribute('title');
      if (!hint && ctl.tagName === 'SELECT' && ctl.options.length) hint = 'Filter: ' + ctl.options[0].textContent;
      if (!hint && ctl.id) hint = ctl.id.replace(/[-_]/g, ' ');
      if (hint) ctl.setAttribute('aria-label', hint);
    });
  }

  function applyTheme(dark) {
    document.body.classList.toggle('theme-dark', !!dark);
    try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) {}
    var b1 = document.getElementById('app-theme-btn');
    if (b1) b1.textContent = dark ? 'Light Mode' : 'Dark Mode';
  }

  function initTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark') applyTheme(true);
    } catch (e) {}
  }

  return {
    CFG: CFG,
    loadState: loadState,
    saveState: saveState,
    saveOk: saveOk,
    labelControls: labelControls,
    getState: getState,
    setState: setState,
    defaultState: defaultState,
    undo: undo,
    isPro: isPro,
    getSavedCode: getSavedCode,
    verifyAndUnlock: verifyAndUnlock,
    showUnlockBanner: showUnlockBanner,
    getRestoreLink: getRestoreLink,
    esc: esc,
    money: money,
    uid: uid,
    shortDate: shortDate,
    daysSince: daysSince,
    isOverdue: isOverdue,
    makeQrSvg: makeQrSvg,
    downloadFile: downloadFile,
    exportCSV: exportCSV,
    parseCSV: parseCSV,
    showToast: showToast,
    openModal: openModal,
    closeModal: closeModal,
    applyTheme: applyTheme,
    initTheme: initTheme
  };
})();
