/* BayDesk — core.js: state, storage, IndexedDB media, Pro/unlock, modals, signature pad, QR, helpers */
(function () {
  'use strict';

  const BD = (window.BayDesk = window.BayDesk || {});
  const CFG = (BD.CFG = window.BAYDESK_CONFIG || {});

  const STATE_KEY = 'baydesk_state_v1';
  const PRO_KEY = 'baydesk_pro_v1';
  const PRO_CODE_KEY = 'baydesk_pro_code_v1';
  const REVIEW_KEY = 'baydesk_review_prompt_done';
  const THEME_KEY = 'baydesk_theme_v1';
  const DB_NAME = 'BayDeskMediaDB';
  const DB_STORE = 'blobs';

  BD.uid = function (prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  };

  BD.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  BD.$ = function (id) { return document.getElementById(id); };

  BD.fmtMoney = function (n) {
    const v = Number(n) || 0;
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  BD.fmtDate = function (iso) {
    if (!iso) return '—';
    const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  BD.fmtDateTime = function (iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  BD.todayIso = function (offsetDays) {
    const d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  };

  BD.daysUntil = function (dateStr) {
    if (!dateStr) return null;
    const target = new Date(dateStr.length === 10 ? dateStr + 'T23:59:59' : dateStr);
    if (isNaN(target.getTime())) return null;
    const now = new Date();
    return Math.ceil((target.getTime() - now.getTime()) / 86400000);
  };

  BD.shiftEndIso = function (shiftEndHHMM) {
    const parts = String(shiftEndHHMM || (BD.state && BD.state.plant && BD.state.plant.shiftEnd) || '18:00').split(':');
    const hh = parseInt(parts[0], 10);
    const mm = parseInt(parts[1], 10);
    const d = new Date();
    d.setHours(isNaN(hh) ? 18 : hh, isNaN(mm) ? 0 : mm, 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    return d.toISOString();
  };

  BD.toLocalInputVal = function (iso) {
    const d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) return '';
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  };

  /* ---- IndexedDB for photos & signatures ---- */
  const memBlobs = new Map();
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) { resolve(null); return; }
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function (e) {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (_) { resolve(null); }
    });
    return dbPromise;
  }

  BD.mediaPut = async function (id, dataUrl) {
    memBlobs.set(id, dataUrl);
    const db = await openDB();
    if (!db) return id;
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(dataUrl, id);
        tx.oncomplete = function () { resolve(id); };
        tx.onerror = function () { resolve(id); };
      } catch (_) { resolve(id); }
    });
  };

  BD.mediaGet = async function (id) {
    if (!id) return null;
    if (memBlobs.has(id)) return memBlobs.get(id);
    const db = await openDB();
    if (!db) return null;
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(id);
        req.onsuccess = function () {
          if (req.result) memBlobs.set(id, req.result);
          resolve(req.result || null);
        };
        req.onerror = function () { resolve(null); };
      } catch (_) { resolve(null); }
    });
  };

  BD.mediaGetAll = async function () {
    const out = {};
    memBlobs.forEach(function (v, k) { out[k] = v; });
    const db = await openDB();
    if (!db) return out;
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(DB_STORE, 'readonly');
        const store = tx.objectStore(DB_STORE);
        const req = store.openCursor();
        req.onsuccess = function (e) {
          const cur = e.target.result;
          if (cur) {
            out[cur.key] = cur.value;
            memBlobs.set(cur.key, cur.value);
            cur.continue();
          } else {
            resolve(out);
          }
        };
        req.onerror = function () { resolve(out); };
      } catch (_) { resolve(out); }
    });
  };

  BD.mediaClear = async function () {
    memBlobs.clear();
    const db = await openDB();
    if (!db) return;
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      } catch (_) { resolve(); }
    });
  };

  BD.readImageFile = function (file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read image')); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { resolve(reader.result); };
        img.onload = function () {
          const max = 1024;
          let w = img.width, h = img.height;
          if (w > max || h > max) {
            const ratio = Math.min(max / w, max / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          try {
            resolve(c.toDataURL('image/jpeg', 0.82));
          } catch (_) {
            resolve(reader.result);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  /* ---- State & Undo ---- */
  BD.defaultState = function () {
    return {
      plant: {
        name: '',
        shiftEnd: '18:00',
        areas: ['Body Shop', 'Paint Shop', 'General Assembly', 'Stamping', 'Tool Crib']
      },
      onboarded: false,
      permits: [],
      requests: [],
      roster: [],
      equipment: [],
      parts: [],
      pos: [],
      usages: [],
      cycleCounts: [],
      toolCrib: []
    };
  };

  BD.loadState = function () {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return BD.defaultState();
      const parsed = JSON.parse(raw);
      const def = BD.defaultState();
      return Object.assign(def, parsed, {
        plant: Object.assign(def.plant, parsed.plant || {})
      });
    } catch (_) {
      return BD.defaultState();
    }
  };

  BD.state = BD.loadState();
  BD.activeTab = 'dashboard';
  BD.mroSubtab = 'parts';
  const undoStack = [];
  let toastTimer = null;

  BD.snapshot = function () {
    undoStack.push(JSON.stringify(BD.state));
    if (undoStack.length > 15) undoStack.shift();
  };

  BD.saveState = function (undoLabel) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(BD.state));
    } catch (e) {
      console.warn('localStorage save warning:', e);
    }
    const ind = BD.$('save-indicator');
    if (ind) {
      ind.textContent = 'Saved';
      ind.classList.add('saved');
      clearTimeout(ind._t);
      ind._t = setTimeout(function () { ind.classList.remove('saved'); }, 1400);
    }
    if (BD.updateChrome) BD.updateChrome();
    if (undoLabel) BD.showToast(undoLabel, true);
  };

  BD.showToast = function (msg, allowUndo) {
    const el = BD.$('undo-toast');
    const txt = BD.$('toast-msg');
    const btn = BD.$('toast-undo-btn');
    if (!el || !txt || !btn) return;
    txt.textContent = msg;
    btn.classList.toggle('hidden', !allowUndo || undoStack.length === 0);
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 6000);
  };

  BD.undoLast = function () {
    if (!undoStack.length) return;
    const prev = undoStack.pop();
    try {
      BD.state = JSON.parse(prev);
      localStorage.setItem(STATE_KEY, prev);
      const el = BD.$('undo-toast');
      if (el) el.classList.add('hidden');
      if (BD.renderAll) BD.renderAll();
      BD.showToast('Action undone.', false);
    } catch (_) {}
  };

  /* ---- Pro & Unlock ---- */
  BD.isPro = function () {
    return localStorage.getItem(PRO_KEY) === '1';
  };

  async function sha256Hex(str) {
    const bytes = new TextEncoder().encode(str);
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    return '';
  }

  BD.tryUnlockCode = async function (raw) {
    const clean = String(raw || '').trim();
    if (!clean) return false;
    const hashes = (CFG.PRO_UNLOCK_CODE_HASHES || []).map(function (h) { return h.toLowerCase(); });
    const hUpper = await sha256Hex(clean.toUpperCase());
    const hLower = await sha256Hex(clean.toLowerCase());
    if (hashes.indexOf(hUpper) !== -1 || hashes.indexOf(hLower) !== -1) {
      localStorage.setItem(PRO_KEY, '1');
      localStorage.setItem(PRO_CODE_KEY, clean.toUpperCase());
      if (BD.updateChrome) BD.updateChrome();
      return true;
    }
    return false;
  };

  BD.getSavedUnlockCode = function () {
    return localStorage.getItem(PRO_CODE_KEY) || '';
  };

  BD.shouldShowReviewPrompt = function () {
    return BD.isPro() && localStorage.getItem(REVIEW_KEY) !== '1';
  };

  BD.dismissReviewPrompt = function () {
    localStorage.setItem(REVIEW_KEY, '1');
    const el = BD.$('review-prompt');
    if (el) el.classList.add('hidden');
  };

  BD.checkLimit = function (kind) {
    if (BD.isPro()) return true;
    const map = {
      people: { cur: BD.state.roster.length, max: CFG.FREE_MAX_PEOPLE || 10, label: 'contractor roster entries' },
      permits: { cur: BD.state.permits.length, max: CFG.FREE_MAX_PERMITS || 5, label: 'safety permits' },
      requests: { cur: BD.state.requests.length, max: CFG.FREE_MAX_REQUESTS || 10, label: 'work requests' },
      equipment: { cur: BD.state.equipment.length, max: CFG.FREE_MAX_EQUIPMENT || 5, label: 'equipment items' },
      parts: { cur: BD.state.parts.length, max: CFG.FREE_MAX_PARTS || 25, label: 'MRO parts' },
      pos: { cur: BD.state.pos.length, max: CFG.FREE_MAX_POS || 2, label: 'purchase orders' }
    };
    const info = map[kind];
    if (!info || info.cur < info.max) return true;
    if (BD.openProModal) {
      BD.openProModal('Free tier includes up to ' + info.max + ' ' + info.label + '. Unlock BayDesk Pro (' + (CFG.PRICE_DISPLAY || '$49') + ' once) for unlimited records, PDFs, CSV export, and QR labels.');
    }
    return false;
  };

  BD.requirePro = function (featureName) {
    if (BD.isPro()) return true;
    if (BD.openProModal) {
      BD.openProModal(featureName + ' is included in BayDesk Pro (' + (CFG.PRICE_DISPLAY || '$49') + ' one-time, no subscription).');
    }
    return false;
  };

  /* ---- Theme ---- */
  BD.applyTheme = function (theme) {
    const t = theme || localStorage.getItem(THEME_KEY) || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(THEME_KEY, t);
    const label = t === 'dark' ? 'Light Mode' : 'Dark Mode';
    const b1 = BD.$('landing-theme-btn');
    const b2 = BD.$('app-theme-btn');
    if (b1) b1.textContent = label;
    if (b2) b2.textContent = label;
  };

  BD.toggleTheme = function () {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    BD.applyTheme(cur === 'dark' ? 'light' : 'dark');
  };

  /* ---- Modal ---- */
  BD.openModal = function (title, bodyHtml, footHtml, onMount) {
    const root = BD.$('modal-root');
    if (!root) return;
    root.innerHTML =
      '<div class="modal-backdrop" id="active-modal-backdrop">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-label="' + BD.esc(title) + '">' +
          '<div class="modal-head">' +
            '<h3>' + BD.esc(title) + '</h3>' +
            '<button type="button" class="btn btn-sm btn-ghost" id="modal-close-x" aria-label="Close">✕</button>' +
          '</div>' +
          '<div class="modal-body">' + bodyHtml + '</div>' +
          (footHtml ? '<div class="modal-foot">' + footHtml + '</div>' : '') +
        '</div>' +
      '</div>';
    const close = function () { BD.closeModal(); };
    BD.$('modal-close-x').addEventListener('click', close);
    BD.$('active-modal-backdrop').addEventListener('click', function (e) {
      if (e.target && e.target.id === 'active-modal-backdrop') close();
    });
    if (onMount) onMount(root);
  };

  BD.closeModal = function () {
    const root = BD.$('modal-root');
    if (root) root.innerHTML = '';
  };

  /* ---- Pointer Events Signature Pad ---- */
  BD.initSigPad = function (canvas, existingDataUrl) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(rect.width || 420, 260);
    const h = Math.max(rect.height || 130, 110);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#111418';

    let drawing = false;
    let hasStroke = false;

    function fillWhite() {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    fillWhite();

    if (existingDataUrl) {
      const img = new Image();
      img.onload = function () {
        ctx.drawImage(img, 0, 0, w, h);
        hasStroke = true;
      };
      img.src = existingDataUrl;
    }

    function pt(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', function (e) {
      drawing = true;
      hasStroke = true;
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
      const p = pt(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 0.1, p.y + 0.1);
      ctx.stroke();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      const p = pt(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    function endDraw() { drawing = false; }
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);

    return {
      clear: function () { fillWhite(); hasStroke = false; },
      isEmpty: function () { return !hasStroke; },
      toDataURL: function () { return canvas.toDataURL('image/png'); }
    };
  };

  /* ---- QR helper (vendored qrcode-generator) ---- */
  BD.makeQrDataUrl = function (text, cellSize) {
    if (typeof window.qrcode !== 'function') throw new Error('QR library not loaded');
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const size = cellSize || 6;
    const margin = size * 3;
    const dim = count * size + margin * 2;
    const c = document.createElement('canvas');
    c.width = dim;
    c.height = dim;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#111418';
    for (let r = 0; r < count; r++) {
      for (let col = 0; col < count; col++) {
        if (qr.isDark(r, col)) ctx.fillRect(margin + col * size, margin + r * size, size, size);
      }
    }
    return c.toDataURL('image/png');
  };

  /* ---- CSV helpers ---- */
  BD.csvCell = function (v) {
    const s = String(v == null ? '' : v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };

  BD.downloadText = function (filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  };

  BD.parseCsv = function (text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') inQ = false;
        else field += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(field.trim()); field = ''; }
        else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && text[i + 1] === '\n') i++;
          row.push(field.trim());
          if (row.some(function (x) { return x !== ''; })) rows.push(row);
          row = [];
          field = '';
        } else field += ch;
      }
    }
    row.push(field.trim());
    if (row.some(function (x) { return x !== ''; })) rows.push(row);
    return rows;
  };

  /* ---- Equipment parts cost & MTTR helpers ---- */
  BD.equipmentPartsCost = function (eqId) {
    return BD.state.usages
      .filter(function (u) { return u.equipmentId === eqId; })
      .reduce(function (sum, u) { return sum + (Number(u.totalCost) || 0); }, 0);
  };

  BD.equipmentDowntimeStats = function (eq) {
    const events = (eq && eq.downtime) || [];
    let totalMin = 0;
    let count = 0;
    events.forEach(function (ev) {
      if (ev.start && ev.stop) {
        const mins = Math.max(0, (new Date(ev.stop).getTime() - new Date(ev.start).getTime()) / 60000);
        if (!isNaN(mins)) { totalMin += mins; count++; }
      }
    });
    return { count: count, totalMin: Math.round(totalMin), mttrMin: count ? Math.round(totalMin / count) : 0 };
  };

  BD.plantMttr = function () {
    let totalMin = 0;
    let count = 0;
    let weekMin = 0;
    const weekAgo = Date.now() - 7 * 86400000;
    BD.state.equipment.forEach(function (eq) {
      (eq.downtime || []).forEach(function (ev) {
        if (ev.start && ev.stop) {
          const s = new Date(ev.start).getTime();
          const e = new Date(ev.stop).getTime();
          const mins = Math.max(0, (e - s) / 60000);
          if (!isNaN(mins)) {
            totalMin += mins;
            count++;
            if (s >= weekAgo) weekMin += mins;
          }
        }
      });
    });
    return { count: count, totalMin: Math.round(totalMin), weekMin: Math.round(weekMin), mttrMin: count ? Math.round(totalMin / count) : 0 };
  };
})();
