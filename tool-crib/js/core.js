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

  function saveState(recordUndo) {
    if (recordUndo && state) {
      try { undoSnapshot = JSON.stringify(state); } catch (e) {}
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Browser storage is full — export a JSON backup now.');
    }
  }

  function getState() {
    if (!state) loadState();
    return state;
  }

  function setState(next, allowUndo) {
    if (allowUndo && state) {
      try { undoSnapshot = JSON.stringify(state); } catch (e) {}
    }
    state = next;
    saveState(false);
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
    return { ok: false, error: 'That code is not valid. Check for typos or email ' + (CFG.SUPPORT_EMAIL || 'muckandcollc@gmail.com') + '.' };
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
    return rows.filter(function (r) { return r.some(function (c) { return c !== ''; }); });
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

  function openModal(title, bodyHtml, footHtml) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML =
      '<div class="modal-backdrop" id="active-modal-backdrop" role="dialog" aria-modal="true">' +
        '<div class="modal-card">' +
          '<div class="modal-head">' +
            '<h2>' + esc(title) + '</h2>' +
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
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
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
