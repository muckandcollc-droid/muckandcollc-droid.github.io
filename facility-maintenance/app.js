/* ============================================================
   FacilityDesk — Client-Side Commercial Maintenance Manager
   Zero server, localStorage + IndexedDB photos, jsPDF + vendored QR
   ============================================================ */
(function () {
  'use strict';

  const CFG = window.FACILITYDESK_CONFIG || {
    APP_NAME: 'FacilityDesk',
    APP_URL: 'https://muckandcollc.com/facility-maintenance/',
    PRICE_DISPLAY: '$29',
    STRIPE_PAYMENT_LINK: 'https://buy.stripe.com/REPLACE_WITH_LIVE_PAYMENT_LINK',
    PRO_UNLOCK_CODE_HASHES: [],
    FREE_MAX_BUILDINGS: 1,
    FREE_MAX_ASSETS: 15,
    FREE_MAX_WORK_ORDERS: 25,
    REVIEW_URL: 'mailto:support@muckandcollc.com?subject=Review%3A%20FacilityDesk%20Pro'
  };

  const STORAGE_KEY = 'facilitydesk_data_v1';
  const PRO_KEY = 'facilitydesk_pro_v1';
  const REVIEW_KEY = 'facilitydesk_review_prompt_done';
  const DB_NAME = 'facilitydesk_db';
  const PHOTO_STORE = 'photos';

  const PM_TEMPLATES = [
    { title: 'HVAC air filter replacement & belt check', type: 'HVAC', val: 3, unit: 'months', note: 'Typical — check local code and your manufacturer. Inspect MERV rating, drain pan, and drive belt tension.' },
    { title: 'Fire extinguisher monthly visual inspection', type: 'Fire & Life Safety', val: 1, unit: 'months', note: 'Typical — check local code and your manufacturer. Verify pressure gauge, tamper seal, pin, and clear access.' },
    { title: 'Backflow preventer annual test reminder', type: 'Plumbing', val: 1, unit: 'years', note: 'Typical — check local code and your manufacturer. Schedule certified tester and file report with local utility.' },
    { title: 'Roof membrane, flashing & drain inspection', type: 'Roofing & Envelope', val: 6, unit: 'months', note: 'Typical — check local code and your manufacturer. Clear roof drains, scuppers, and check pitch pockets.' },
    { title: 'Standby generator exercise run & fluid check', type: 'Generator', val: 1, unit: 'months', note: 'Typical — check local code and your manufacturer. Check oil, coolant, battery voltage, and transfer switch log.' },
    { title: 'Emergency & exit lighting 30-second test', type: 'Lighting', val: 1, unit: 'months', note: 'Typical — check local code and your manufacturer. Press test buttons and replace weak backup batteries.' },
    { title: 'Commercial water heater flush & anode check', type: 'Plumbing', val: 1, unit: 'years', note: 'Typical — check local code and your manufacturer. Drain sediment, test T&P relief valve, inspect flue.' },
    { title: 'Elevator / lift periodic inspection reminder', type: 'Elevator & Lift', val: 1, unit: 'years', note: 'Typical — check local code and your manufacturer. Coordinate licensed elevator contractor and state certificate.' },
    { title: 'Gutter, downspout & storm basin cleaning', type: 'Roofing & Envelope', val: 6, unit: 'months', note: 'Typical — check local code and your manufacturer. Clear leaves and debris before winter freeze and spring rains.' },
    { title: 'Parking lot & exterior security lighting check', type: 'Lighting', val: 1, unit: 'months', note: 'Typical — check local code and your manufacturer. Dusk walk-through for burned-out pole lights, photocells, and timers.' },
    { title: 'Fire alarm system annual inspection reminder', type: 'Fire & Life Safety', val: 1, unit: 'years', note: 'Typical — check local code and your manufacturer. Schedule licensed alarm vendor for panel, horn/strobe, and detector testing.' },
    { title: 'Sprinkler riser, gauges & control valve check', type: 'Fire & Life Safety', val: 3, unit: 'months', note: 'Typical — check local code and your manufacturer. Verify valves are open/tamper-sealed and gauges read normal.' },
    { title: 'Electrical panel visual & clearance check', type: 'Electrical', val: 6, unit: 'months', note: 'Typical — check local code and your manufacturer. Confirm 36-inch clearance, panel schedule accuracy, and no unusual heat.' },
    { title: 'Overhead & loading dock door safety check', type: 'Doors & Security', val: 3, unit: 'months', note: 'Typical — check local code and your manufacturer. Lubricate rollers, test photo-eyes, check cables and weather seals.' },
    { title: 'Boiler / chiller seasonal startup & service', type: 'HVAC', val: 6, unit: 'months', note: 'Typical — check local code and your manufacturer. Pre-heating and pre-cooling season check with mechanical vendor.' },
    { title: 'Sump pump & grease trap service check', type: 'Plumbing', val: 3, unit: 'months', note: 'Typical — check local code and your manufacturer. Test float switch, high-water alarm, and check valve.' },
    { title: 'Air compressor tank drain & intake filter', type: 'General Equipment', val: 1, unit: 'months', note: 'Typical — check local code and your manufacturer. Drain condensate, inspect belts, and check oil level.' },
    { title: 'Entry doors, closers & panic hardware check', type: 'Doors & Security', val: 3, unit: 'months', note: 'Typical — check local code and your manufacturer. Confirm smooth latch, closer speed, and unobstructed egress.' }
  ];

  let state = emptyState();
  let currentTab = 'dashboard';
  let undoSnapshot = null;
  let toastTimer = null;
  let saveTimer = null;
  let dbPromise = null;
  let photoCache = new Map();
  let currentModalPhoto = null;
  let currentModalNotes = [];
  let wizardStep = 1;
  let activeQrAssetId = null;

  function emptyState() {
    return { buildings: [], assets: [], workOrders: [], pmTasks: [], pmHistory: [], vendors: [], isSample: false, wizardDone: false };
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function parseISO(iso) {
    if (!iso) return new Date();
    const parts = iso.split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }

  function toISO(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function addDaysISO(iso, days) {
    const d = parseISO(iso || todayISO());
    d.setDate(d.getDate() + days);
    return toISO(d);
  }

  function addIntervalISO(iso, val, unit) {
    const d = parseISO(iso || todayISO());
    const n = Math.max(1, parseInt(val, 10) || 1);
    if (unit === 'days') d.setDate(d.getDate() + n);
    else if (unit === 'weeks') d.setDate(d.getDate() + n * 7);
    else if (unit === 'months') d.setMonth(d.getMonth() + n);
    else if (unit === 'years') d.setFullYear(d.getFullYear() + n);
    return toISO(d);
  }

  function daysBetween(isoA, isoB) {
    return Math.round((parseISO(isoB) - parseISO(isoA)) / 86400000);
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    return parseISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function fmtMoney(n) {
    const num = Number(n) || 0;
    return '$' + num.toLocaleString('en-US', { minimumFractionDigits: num % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function $(id) { return document.getElementById(id); }

  async function sha256Hex(str) {
    const enc = new TextEncoder().encode(str);
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
    }
    throw new Error('WebCrypto unavailable');
  }

  /* ==================== INDEXEDDB PHOTOS ==================== */
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!window.indexedDB) { resolve(null); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return dbPromise;
  }

  async function savePhotoIDB(id, dataUrl) {
    photoCache.set(id, dataUrl);
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      tx.objectStore(PHOTO_STORE).put({ id, dataUrl });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function deletePhotoIDB(id) {
    photoCache.delete(id);
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      tx.objectStore(PHOTO_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function clearAllPhotosIDB() {
    photoCache.clear();
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      tx.objectStore(PHOTO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function loadAllPhotosIDB() {
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(PHOTO_STORE, 'readonly');
      const req = tx.objectStore(PHOTO_STORE).getAll();
      req.onsuccess = () => {
        photoCache.clear();
        (req.result || []).forEach(row => { if (row && row.id && row.dataUrl) photoCache.set(row.id, row.dataUrl); });
        resolve();
      };
      req.onerror = () => resolve();
    });
  }

  function compressImageFile(file, maxDim, quality) {
    maxDim = maxDim || 1280; quality = quality || 0.8;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
            else { w = Math.round(w * (maxDim / h)); h = maxDim; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => reject(new Error('Could not decode image'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
  }

  /* ==================== PERSISTENCE & PRO ==================== */
  function isPro() {
    try { return localStorage.getItem(PRO_KEY) === '1'; } catch (e) { return false; }
  }

  function setProUnlocked(codeShown) {
    try { localStorage.setItem(PRO_KEY, '1'); } catch (e) {}
    updateProUI();
    if (codeShown) {
      $('saved-code-display').textContent = codeShown;
      $('save-code-banner').classList.remove('hidden');
    }
    maybeShowReviewPrompt();
  }

  function maybeShowReviewPrompt() {
    const el = $('review-prompt');
    if (!el) return;
    if (!isPro()) { el.classList.add('hidden'); return; }
    let done = false;
    try { done = localStorage.getItem(REVIEW_KEY) === '1'; } catch (e) {}
    if (done) el.classList.add('hidden');
    else { $('review-link').href = CFG.REVIEW_URL; el.classList.remove('hidden'); }
  }

  function updateProUI() {
    const pro = isPro();
    const pill = $('pro-pill');
    const btn = $('btn-unlock');
    if (pro) { pill.textContent = 'Pro unlocked'; pill.classList.add('pro'); btn.classList.add('hidden'); }
    else { pill.textContent = 'Free plan'; pill.classList.remove('pro'); btn.classList.remove('hidden'); }
    document.querySelectorAll('.pro-tag').forEach(el => el.classList.toggle('hidden', pro));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state = Object.assign(emptyState(), JSON.parse(raw));
    } catch (e) { state = emptyState(); }
  }

  function saveState() {
    const ind = $('save-indicator'), txt = $('save-text');
    if (ind && txt) { ind.classList.add('saving'); txt.textContent = 'Saving…'; }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { console.error(e); }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (ind && txt) { ind.classList.remove('saving'); txt.textContent = 'Saved'; } }, 320);
  }

  function snapshotForUndo() { undoSnapshot = JSON.parse(JSON.stringify(state)); }

  function showToast(msg, withUndo) {
    const t = $('toast');
    $('toast-msg').textContent = msg;
    $('toast-undo').classList.toggle('hidden', !withUndo);
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), withUndo ? 7000 : 3800);
  }

  /* ==================== SAMPLE FACILITY ==================== */
  function buildSampleFacility() {
    const t = todayISO();
    const b1 = 'bldg_oakridge';
    const buildings = [{
      id: b1, name: 'Oakridge Commerce Center', address: '420 Industrial Pkwy, White Lake, MI',
      floors: ['Floor 1', 'Floor 2', 'Warehouse', 'Roof'],
      rooms: ['Mechanical Room 101', 'Main Lobby', 'Suite 200', 'Loading Dock 1-3', 'Roof West']
    }];
    const assets = [
      { id: 'ast_rtu1', buildingId: b1, name: 'RTU-1 Main Office HVAC', type: 'HVAC', make: 'Carrier 48TC-08', serial: '3122C88412', location: 'Roof West', installDate: '2022-05-14', warrantyExpiry: addDaysISO(t, 28), notes: '4x 20x25x2 MERV-11 filters; belt A48.' },
      { id: 'ast_rtu2', buildingId: b1, name: 'RTU-2 Suite 200 HVAC', type: 'HVAC', make: 'Trane YSC072', serial: '2140K11904', location: 'Roof East', installDate: '2021-09-10', warrantyExpiry: addDaysISO(t, -12), notes: 'Check drive pulley alignment each quarter.' },
      { id: 'ast_gen1', buildingId: b1, name: 'Standby Generator 60kW', type: 'Generator', make: 'Generac RG060', serial: 'GN-609412', location: 'Mechanical Room 101', installDate: '2023-04-02', warrantyExpiry: addDaysISO(t, 420), notes: 'Natural gas; monthly 30-min exercise run.' },
      { id: 'ast_bf1', buildingId: b1, name: 'Main Backflow Preventer', type: 'Plumbing', make: 'Watts 009RPZ 2"', serial: 'WT-99201', location: 'Mechanical Room 101', installDate: '2020-08-19', warrantyExpiry: '', notes: 'Annual certified test required by township.' },
      { id: 'ast_fap1', buildingId: b1, name: 'Fire Alarm Control Panel', type: 'Fire & Life Safety', make: 'Notifier NFS-320', serial: 'NF-44108', location: 'Main Lobby Closet', installDate: '2022-11-01', warrantyExpiry: addDaysISO(t, 45), notes: 'Monitored by Great Lakes Fire.' },
      { id: 'ast_ext1', buildingId: b1, name: 'Fire Extinguishers (12 units)', type: 'Fire & Life Safety', make: 'Amerex 10lb ABC', serial: 'LOT-2023A', location: 'All Floors', installDate: '2023-01-15', warrantyExpiry: addDaysISO(t, 700), notes: 'Tags inspected monthly; 6-yr maintenance due 2029.' },
      { id: 'ast_dock3', buildingId: b1, name: 'Dock 3 Overhead Door', type: 'Doors & Security', make: 'Clopay 3720 / LiftMaster', serial: 'LM-77412', location: 'Loading Dock 3', installDate: '2021-06-20', warrantyExpiry: '', notes: 'High-cycle torsion springs.' },
      { id: 'ast_wh1', buildingId: b1, name: 'Commercial Water Heater', type: 'Plumbing', make: 'AO Smith BTH-199', serial: 'AO-88321', location: 'Mechanical Room 101', installDate: '2023-07-11', warrantyExpiry: addDaysISO(t, 520), notes: 'Flush sediment annually.' },
      { id: 'ast_roof1', buildingId: b1, name: 'TPO Flat Roof & Drains', type: 'Roofing & Envelope', make: 'Carlisle 60-mil TPO', serial: 'ROOF-2019', location: 'Roof', installDate: '2019-10-05', warrantyExpiry: addDaysISO(t, 1200), notes: '6 roof drains; check scuppers after storms.' },
      { id: 'ast_ltg1', buildingId: b1, name: 'Parking Lot LED Pole Lights', type: 'Lighting', make: 'Lithonia DSX1', serial: 'LT-100-112', location: 'Exterior Lot', installDate: '2022-03-18', warrantyExpiry: addDaysISO(t, 190), notes: '12 fixtures on astronomical timer.' }
    ];
    const vendors = [
      { id: 'vnd_1', name: 'NorthStar Mechanical', trade: 'HVAC', phone: '(248) 555-0142', email: 'dispatch@northstar-example.com', notes: 'Account #4418 · 24/7 emergency line.' },
      { id: 'vnd_2', name: 'Great Lakes Fire & Safety', trade: 'Fire & Life Safety', phone: '(248) 555-0198', email: 'service@glfire-example.com', notes: 'Annual alarm & extinguisher inspections.' },
      { id: 'vnd_3', name: 'Huron Valley Electric', trade: 'Electrical', phone: '(248) 555-0165', email: 'ops@hvelectric-example.com', notes: 'Generator & exterior lighting.' },
      { id: 'vnd_4', name: 'Lakeside Overhead Door', trade: 'Doors & Security', phone: '(248) 555-0117', email: 'repairs@lakesidedoor-example.com', notes: 'Dock doors and levelers.' }
    ];
    const workOrders = [
      { id: 'wo_101', buildingId: b1, assetId: 'ast_rtu2', title: 'RTU-2 drive belt squealing on startup', location: 'Roof East', requester: 'Suite 200 Tenant', assignee: 'NorthStar Mechanical', priority: 'High', status: 'Open', dueDate: addDaysISO(t, 2), description: 'Loud squeal each morning when heating stage kicks in. Likely worn belt or loose motor mount.', laborHours: 0, laborRate: 95, partsCost: 0, closeNote: '', notes: [{ at: addDaysISO(t, -1) + ' 09:15', text: 'Called NorthStar; tech scheduled for morning visit.' }], createdAt: addDaysISO(t, -2), completedAt: '', hasPhoto: false },
      { id: 'wo_102', buildingId: b1, assetId: 'ast_dock3', title: 'Dock 3 safety photo-eye misaligned', location: 'Loading Dock 3', requester: 'Warehouse Lead', assignee: 'Lakeside Overhead Door', priority: 'Emergency', status: 'In progress', dueDate: addDaysISO(t, -2), description: 'Door reverses halfway down unless button is held. Forklift clipped bracket.', laborHours: 0, laborRate: 110, partsCost: 0, closeNote: '', notes: [{ at: addDaysISO(t, -2) + ' 14:30', text: 'Bracket straightened temporarily; replacement sensor ordered.' }], createdAt: addDaysISO(t, -3), completedAt: '', hasPhoto: false },
      { id: 'wo_103', buildingId: b1, assetId: 'ast_ltg1', title: 'Replace exit sign backup battery — Main Lobby', location: 'Main Lobby', requester: 'M. Ortiz (In-house)', assignee: 'M. Ortiz', priority: 'Normal', status: 'Open', dueDate: addDaysISO(t, 5), description: 'Failed 30-second push test during monthly walk-through.', laborHours: 0, laborRate: 45, partsCost: 0, closeNote: '', notes: [], createdAt: addDaysISO(t, -1), completedAt: '', hasPhoto: false },
      { id: 'wo_104', buildingId: b1, assetId: 'ast_rtu1', title: 'RTU-1 condensate drain cleared & filters replaced', location: 'Roof West', requester: 'PM Schedule', assignee: 'NorthStar Mechanical', priority: 'Normal', status: 'Completed', dueDate: addDaysISO(t, -6), description: 'Quarterly filter change plus cleared algae buildup in pan line.', laborHours: 2.5, laborRate: 95, partsCost: 168, closeNote: 'Installed 4 new MERV-11 filters and pan tablets.', notes: [{ at: addDaysISO(t, -6) + ' 11:40', text: 'Unit running at spec delta-T.' }], createdAt: addDaysISO(t, -8), completedAt: addDaysISO(t, -6), hasPhoto: false },
      { id: 'wo_105', buildingId: b1, assetId: 'ast_wh1', title: 'Replaced leaking T&P relief valve on water heater', location: 'Mechanical Room 101', requester: 'M. Ortiz', assignee: 'M. Ortiz', priority: 'High', status: 'Completed', dueDate: addDaysISO(t, -10), description: 'Slow drip into floor drain noticed during morning round.', laborHours: 1.5, laborRate: 55, partsCost: 84, closeNote: 'New Watts T&P valve installed and pressure tested.', notes: [], createdAt: addDaysISO(t, -11), completedAt: addDaysISO(t, -10), hasPhoto: false },
      { id: 'wo_106', buildingId: b1, assetId: 'ast_gen1', title: 'Generator block heater cord replaced', location: 'Mechanical Room 101', requester: 'PM Schedule', assignee: 'Huron Valley Electric', priority: 'Normal', status: 'Completed', dueDate: addDaysISO(t, -4), description: 'Worn plug end replaced before cold snap.', laborHours: 2, laborRate: 105, partsCost: 62, closeNote: 'Tested at 120V; block temp holding steady.', notes: [], createdAt: addDaysISO(t, -5), completedAt: addDaysISO(t, -4), hasPhoto: false }
    ];
    const pmTasks = [
      { id: 'pm_1', assetId: 'ast_rtu1', title: 'HVAC MERV-11 filter change & belt check', intervalVal: 3, intervalUnit: 'months', lastDone: addDaysISO(t, -87), nextDue: addDaysISO(t, 3), assignee: 'NorthStar Mechanical', notes: '4x 20x25x2 filters.' },
      { id: 'pm_2', assetId: 'ast_ext1', title: 'Fire extinguisher monthly visual check', intervalVal: 1, intervalUnit: 'months', lastDone: addDaysISO(t, -24), nextDue: addDaysISO(t, 6), assignee: 'M. Ortiz', notes: 'Check all 12 units and sign tags.' },
      { id: 'pm_3', assetId: 'ast_gen1', title: 'Generator 30-minute exercise run', intervalVal: 1, intervalUnit: 'months', lastDone: addDaysISO(t, -34), nextDue: addDaysISO(t, -3), assignee: 'Huron Valley Electric', notes: 'Log oil pressure, coolant temp, battery V.' },
      { id: 'pm_4', assetId: 'ast_roof1', title: 'Roof drains & membrane walk-through', intervalVal: 6, intervalUnit: 'months', lastDone: addDaysISO(t, -170), nextDue: addDaysISO(t, 10), assignee: 'M. Ortiz', notes: 'Clear leaves around all 6 drains.' },
      { id: 'pm_5', assetId: 'ast_bf1', title: 'Backflow preventer annual certified test', intervalVal: 1, intervalUnit: 'years', lastDone: addDaysISO(t, -320), nextDue: addDaysISO(t, 45), assignee: 'NorthStar Mechanical', notes: 'Submit report to township.' },
      { id: 'pm_6', assetId: 'ast_dock3', title: 'Loading dock door rollers & photo-eye check', intervalVal: 3, intervalUnit: 'months', lastDone: addDaysISO(t, -78), nextDue: addDaysISO(t, 12), assignee: 'Lakeside Overhead Door', notes: 'Lube hinges and verify reversal.' },
      { id: 'pm_7', assetId: 'ast_wh1', title: 'Water heater sediment flush', intervalVal: 1, intervalUnit: 'years', lastDone: addDaysISO(t, -200), nextDue: addDaysISO(t, 165), assignee: 'M. Ortiz', notes: 'Drain 5 gal until clear.' },
      { id: 'pm_8', assetId: 'ast_ltg1', title: 'Parking lot lighting dusk walk-through', intervalVal: 1, intervalUnit: 'months', lastDone: addDaysISO(t, -18), nextDue: addDaysISO(t, 13), assignee: 'M. Ortiz', notes: 'Verify timer and all 12 LED heads.' }
    ];
    const pmHistory = [
      { pmId: 'pm_2', title: 'Fire extinguisher monthly visual check', dueDate: addDaysISO(t, -24), completedDate: addDaysISO(t, -24), onTime: true },
      { pmId: 'pm_8', title: 'Parking lot lighting dusk walk-through', dueDate: addDaysISO(t, -17), completedDate: addDaysISO(t, -18), onTime: true },
      { pmId: 'pm_1', title: 'RTU-2 filter & belt check', dueDate: addDaysISO(t, -12), completedDate: addDaysISO(t, -12), onTime: true },
      { pmId: 'pm_6', title: 'Emergency lighting 30-sec test', dueDate: addDaysISO(t, -8), completedDate: addDaysISO(t, -8), onTime: true },
      { pmId: 'pm_4', title: 'Sprinkler riser gauge check', dueDate: addDaysISO(t, -5), completedDate: addDaysISO(t, -5), onTime: true }
    ];
    return { buildings, assets, workOrders, pmTasks, pmHistory, vendors, isSample: true, wizardDone: true };
  }

  /* ==================== HELPERS ==================== */
  function getBuilding(id) { return state.buildings.find(b => b.id === id); }
  function getAsset(id) { return state.assets.find(a => a.id === id); }

  function woCost(wo) {
    const labor = (Number(wo.laborHours) || 0) * (Number(wo.laborRate) || 0);
    const parts = Number(wo.partsCost) || 0;
    return Math.round((labor + parts) * 100) / 100;
  }

  function isWoOverdue(wo) {
    return wo.status !== 'Completed' && wo.dueDate && wo.dueDate < todayISO();
  }

  function pmStatus(pm) {
    const diff = daysBetween(todayISO(), pm.nextDue);
    if (diff < 0) return { code: 'overdue', label: 'Overdue ' + Math.abs(diff) + 'd', cls: 'b-overdue', diff: diff };
    if (diff <= 14) return { code: 'soon', label: diff === 0 ? 'Due today' : 'Due in ' + diff + 'd', cls: 'b-soon', diff: diff };
    return { code: 'ok', label: 'In ' + diff + 'd', cls: 'b-ok', diff: diff };
  }

  function warrantyStatus(asset) {
    if (!asset.warrantyExpiry) return null;
    const diff = daysBetween(todayISO(), asset.warrantyExpiry);
    if (diff < 0) return { code: 'expired', label: 'Warranty expired', cls: 'b-overdue', diff: diff };
    if (diff <= 60) return { code: 'soon', label: 'Warranty ends in ' + diff + 'd', cls: 'b-soon', diff: diff };
    return { code: 'ok', label: 'Warranty thru ' + fmtDate(asset.warrantyExpiry), cls: 'b-ok', diff: diff };
  }

  function computePMCompliance30d() {
    const t = todayISO();
    const cutoff = addDaysISO(t, -30);
    const completedInWindow = (state.pmHistory || []).filter(h => h.dueDate && h.dueDate >= cutoff && h.dueDate <= t);
    const overdueInWindow = (state.pmTasks || []).filter(pm => pm.nextDue && pm.nextDue >= cutoff && pm.nextDue < t);
    const totalDue = completedInWindow.length + overdueInWindow.length;
    if (totalDue === 0) return { pct: null, onTime: 0, total: 0 };
    const onTime = completedInWindow.filter(h => h.onTime).length;
    return { pct: Math.round((onTime / totalDue) * 100), onTime: onTime, total: totalDue };
  }

  function computeCostThisMonth() {
    const ym = todayISO().slice(0, 7);
    let total = 0, count = 0;
    for (const wo of state.workOrders) {
      const refDate = wo.completedAt || (wo.status === 'Completed' ? (wo.dueDate || wo.createdAt) : '');
      if (wo.status === 'Completed' && refDate && refDate.startsWith(ym)) {
        total += woCost(wo);
        count++;
      }
    }
    return { total: Math.round(total * 100) / 100, count: count };
  }

  function buildQrRequestUrl(asset) {
    const bldg = getBuilding(asset.buildingId);
    const loc = [bldg ? bldg.name : '', asset.location || ''].filter(Boolean).join(' · ');
    const payload = JSON.stringify({ id: asset.id, name: asset.name, loc: loc });
    return CFG.APP_URL + '?request=' + encodeURIComponent(payload);
  }

  /* ==================== MODALS & VIEW SWITCHING ==================== */
  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('hidden');
    const first = el.querySelector('input:not([type=hidden]), select, textarea, button');
    if (first) setTimeout(() => first.focus(), 30);
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.add('hidden');
  }

  function showLanding() {
    document.body.classList.remove('mode-app');
    document.body.classList.add('mode-landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function showApp(tab) {
    document.body.classList.remove('mode-landing');
    document.body.classList.add('mode-app');
    if (tab) switchTab(tab);
    renderAll();
    maybeShowReviewPrompt();
  }

  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
      panel.classList.toggle('hidden', panel.id !== 'tab-' + tab);
    });
  }

  function openProModal(reason) {
    $('pro-upsell-reason').textContent = reason || 'Unlock unlimited buildings, assets, work orders, PDFs, CSV exports and QR asset labels for a single $29 payment.';
    $('pro-code-msg').textContent = '';
    $('pro-code-input').value = '';
    const link = CFG.STRIPE_PAYMENT_LINK || '';
    const isLive = link && !link.includes('REPLACE_WITH_LIVE_PAYMENT_LINK');
    $('pro-stripe-wrap').classList.toggle('hidden', !isLive);
    if (isLive) $('pro-stripe-link').href = link;
    openModal('modal-pro');
  }

  function requirePro(featureName) {
    if (isPro()) return true;
    openProModal(featureName + ' is a FacilityDesk Pro feature ($29 once, no subscription).');
    return false;
  }

  /* ==================== RENDERING ==================== */
  function renderAll() {
    updateProUI();
    $('sample-banner').classList.toggle('hidden', !state.isSample);
    $('count-wo').textContent = String(state.workOrders.length);
    $('count-pm').textContent = String(state.pmTasks.length);
    $('count-assets').textContent = String(state.assets.length);
    $('count-vendors').textContent = String(state.vendors.length);
    populateBuildingFilters();
    populateVendorDatalist();
    renderDashboard();
    renderWorkOrders();
    renderPM();
    renderAssetsAndBuildings();
    renderVendors();
  }

  function populateBuildingFilters() {
    const opts = '<option value="">All buildings</option>' + state.buildings.map(b => '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>').join('');
    ['wo-filter-building', 'asset-filter-building'].forEach(id => {
      const sel = $(id);
      if (!sel) return;
      const cur = sel.value;
      sel.innerHTML = opts;
      sel.value = cur;
    });
  }

  function populateVendorDatalist() {
    const dl = $('vendor-datalist');
    if (!dl) return;
    dl.innerHTML = state.vendors.map(v => '<option value="' + esc(v.name) + '">' + esc(v.trade) + '</option>').join('');
  }

  function renderDashboard() {
    const hasAnything = state.buildings.length || state.assets.length || state.workOrders.length || state.pmTasks.length;
    $('dash-empty').classList.toggle('hidden', Boolean(hasAnything));
    $('dash-content').classList.toggle('hidden', !hasAnything);
    if (!hasAnything) return;

    const openWOs = state.workOrders.filter(w => w.status !== 'Completed');
    const overdueWOs = openWOs.filter(isWoOverdue);
    $('kpi-open-wo').textContent = String(openWOs.length);
    const ovEl = $('kpi-overdue-wo');
    ovEl.textContent = overdueWOs.length + ' overdue';
    ovEl.className = 'kpi-sub ' + (overdueWOs.length > 0 ? 'danger' : 'ok');

    const comp = computePMCompliance30d();
    $('kpi-pm-pct').textContent = comp.pct === null ? '—' : comp.pct + '%';
    $('kpi-pm-detail').textContent = comp.total === 0 ? 'No PMs due in last 30d' : comp.onTime + ' of ' + comp.total + ' on time (30d)';

    const mc = computeCostThisMonth();
    $('kpi-month-cost').textContent = fmtMoney(mc.total);
    $('kpi-month-detail').textContent = mc.count + ' closed WO' + (mc.count === 1 ? '' : 's') + ' this month';

    const upcomingPMs = state.pmTasks.map(pm => ({ pm: pm, st: pmStatus(pm) })).filter(x => x.st.diff <= 14).sort((a, b) => a.st.diff - b.st.diff);
    const expiringWarranties = state.assets.map(a => ({ a: a, ws: warrantyStatus(a) })).filter(x => x.ws && (x.ws.code === 'soon' || x.ws.code === 'expired')).sort((a, b) => a.ws.diff - b.ws.diff);

    $('kpi-upcoming-count').textContent = String(upcomingPMs.length);
    $('kpi-warranty-detail').textContent = expiringWarranties.length + ' warranty alert' + (expiringWarranties.length === 1 ? '' : 's');

    const pmWrap = $('dash-pm-list');
    if (!upcomingPMs.length) {
      pmWrap.innerHTML = '<div style="color:var(--muted);font-size:14px;">No preventive maintenance due in the next 14 days.</div>';
    } else {
      pmWrap.innerHTML = upcomingPMs.slice(0, 6).map(x => {
        const asset = getAsset(x.pm.assetId);
        return '<div class="row-card"><div class="row-main"><div class="row-title">' + esc(x.pm.title) + ' <span class="badge ' + x.st.cls + '">' + esc(x.st.label) + '</span></div><div class="row-meta"><span>' + esc(asset ? asset.name : 'General') + '</span><span>Due ' + fmtDate(x.pm.nextDue) + '</span></div></div><div class="row-actions"><button type="button" class="btn btn-ok btn-sm" data-mark-pm="' + esc(x.pm.id) + '">Mark done</button></div></div>';
      }).join('');
    }

    const prioRank = { Emergency: 0, High: 1, Normal: 2, Low: 3 };
    const topWOs = openWOs.slice().sort((a, b) => (isWoOverdue(b) - isWoOverdue(a)) || ((prioRank[a.priority] != null ? prioRank[a.priority] : 9) - (prioRank[b.priority] != null ? prioRank[b.priority] : 9)));
    const woWrap = $('dash-wo-list');
    if (!topWOs.length) {
      woWrap.innerHTML = '<div style="color:var(--muted);font-size:14px;">All work orders are completed.</div>';
    } else {
      woWrap.innerHTML = topWOs.slice(0, 6).map(wo => {
        const asset = getAsset(wo.assetId);
        const ov = isWoOverdue(wo);
        return '<div class="row-card"><div class="row-main"><div class="row-title">' + esc(wo.title) + ' <span class="badge b-' + wo.priority.toLowerCase() + '">' + esc(wo.priority) + '</span>' + (ov ? ' <span class="badge b-overdue">Overdue</span>' : '') + '</div><div class="row-meta"><span>' + esc(asset ? asset.name : (wo.location || 'Unassigned location')) + '</span><span>' + esc(wo.assignee || 'Unassigned') + '</span><span>Due ' + fmtDate(wo.dueDate) + '</span></div></div><div class="row-actions"><button type="button" class="btn btn-secondary btn-sm" data-edit-wo="' + esc(wo.id) + '">Open</button></div></div>';
      }).join('');
    }

    const wWrap = $('dash-warranty-list');
    if (!expiringWarranties.length) {
      wWrap.innerHTML = '<div style="color:var(--muted);font-size:14px;">No equipment warranties expiring within 60 days.</div>';
    } else {
      wWrap.innerHTML = expiringWarranties.map(x => {
        const b = getBuilding(x.a.buildingId);
        return '<div class="row-card"><div class="row-main"><div class="row-title">' + esc(x.a.name) + ' <span class="badge ' + x.ws.cls + '">' + esc(x.ws.label) + '</span></div><div class="row-meta"><span>' + esc(x.a.make || x.a.type) + '</span><span>' + esc(b ? b.name : '') + (x.a.location ? ' · ' + esc(x.a.location) : '') + '</span><span>Expires ' + fmtDate(x.a.warrantyExpiry) + '</span></div></div><div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-edit-asset="' + esc(x.a.id) + '">View asset</button></div></div>';
      }).join('');
    }
  }

  function renderWorkOrders() {
    const q = ($('wo-search').value || '').trim().toLowerCase();
    const fStatus = $('wo-filter-status').value;
    const fPrio = $('wo-filter-priority').value;
    const fBldg = $('wo-filter-building').value;

    const list = state.workOrders.filter(wo => {
      if (fStatus && wo.status !== fStatus) return false;
      if (fPrio && wo.priority !== fPrio) return false;
      if (fBldg && wo.buildingId !== fBldg) return false;
      if (q) {
        const asset = getAsset(wo.assetId);
        const hay = [wo.title, wo.description, wo.location, wo.assignee, wo.requester, asset ? asset.name : ''].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => (a.status === 'Completed') - (b.status === 'Completed') || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

    const wrap = $('wo-list');
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state"><h3>No work orders found</h3><p>Create a work order to track repairs, vendor visits, job photos and close-out costs.</p><div class="empty-actions"><button type="button" class="btn btn-primary" id="wo-empty-add">+ New Work Order</button></div></div>';
      const btn = $('wo-empty-add');
      if (btn) btn.addEventListener('click', () => openWoModal(null));
      return;
    }

    wrap.innerHTML = list.map(wo => {
      const asset = getAsset(wo.assetId);
      const bldg = getBuilding(wo.buildingId);
      const ov = isWoOverdue(wo);
      const cost = woCost(wo);
      const stCls = wo.status === 'Completed' ? 'b-completed' : wo.status === 'In progress' ? 'b-progress' : wo.status === 'On hold' ? 'b-hold' : 'b-open';
      const photo = photoCache.get(wo.id);
      const locStr = [bldg ? bldg.name : '', wo.location || (asset ? asset.location : '')].filter(Boolean).join(' · ') || 'No location';
      return '<div class="row-card">' + (photo ? '<img class="photo-thumb-mini" src="' + photo + '" alt="Attached job photo">' : '') + '<div class="row-main"><div class="row-title">' + esc(wo.title) + ' <span class="badge b-' + wo.priority.toLowerCase() + '">' + esc(wo.priority) + '</span> <span class="badge ' + stCls + '">' + esc(wo.status) + '</span>' + (ov ? ' <span class="badge b-overdue">Overdue</span>' : '') + '</div><div class="row-meta"><span>' + esc(locStr) + '</span>' + (asset ? '<span>Asset: ' + esc(asset.name) + '</span>' : '') + '<span>Assigned: ' + esc(wo.assignee || 'Unassigned') + '</span><span>Due: ' + fmtDate(wo.dueDate) + '</span>' + (cost > 0 ? '<span><strong>Cost: ' + fmtMoney(cost) + '</strong></span>' : '') + (wo.notes && wo.notes.length ? '<span>' + wo.notes.length + ' note' + (wo.notes.length === 1 ? '' : 's') + '</span>' : '') + '</div></div><div class="row-actions"><button type="button" class="btn btn-secondary btn-sm" data-edit-wo="' + esc(wo.id) + '">Manage</button></div></div>';
    }).join('');
  }

  function renderPM() {
    const q = ($('pm-search').value || '').trim().toLowerCase();
    const fState = $('pm-filter-state').value;
    const list = state.pmTasks.map(pm => ({ pm: pm, st: pmStatus(pm) })).filter(x => {
      if (fState && x.st.code !== fState) return false;
      if (q) {
        const asset = getAsset(x.pm.assetId);
        const hay = [x.pm.title, x.pm.assignee, x.pm.notes, asset ? asset.name : ''].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.st.diff - b.st.diff);

    const wrap = $('pm-list');
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state"><h3>No preventive maintenance tasks</h3><p>Add recurring tasks per asset or pick from the 18-item Commercial PM Templates library.</p></div>';
      return;
    }
    wrap.innerHTML = list.map(x => {
      const asset = getAsset(x.pm.assetId);
      return '<div class="row-card"><div class="row-main"><div class="row-title">' + esc(x.pm.title) + ' <span class="badge ' + x.st.cls + '">' + esc(x.st.label) + '</span></div><div class="row-meta"><span>Asset: ' + esc(asset ? asset.name : 'Unassigned') + '</span><span>Every ' + x.pm.intervalVal + ' ' + esc(x.pm.intervalUnit) + '</span><span>Last done: ' + fmtDate(x.pm.lastDone) + '</span><span>Next due: <strong>' + fmtDate(x.pm.nextDue) + '</strong></span>' + (x.pm.assignee ? '<span>Assignee: ' + esc(x.pm.assignee) + '</span>' : '') + '</div></div><div class="row-actions"><button type="button" class="btn btn-ok btn-sm" data-mark-pm="' + esc(x.pm.id) + '">Mark done</button><button type="button" class="btn btn-ghost btn-sm" data-edit-pm="' + esc(x.pm.id) + '">Edit</button></div></div>';
    }).join('');
  }

  function renderAssetsAndBuildings() {
    const bWrap = $('buildings-grid');
    if (!state.buildings.length) {
      bWrap.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><h3>No buildings added yet</h3><p>Add your first commercial building to organize floors, rooms and assets.</p></div>';
    } else {
      bWrap.innerHTML = state.buildings.map(b => {
        const count = state.assets.filter(a => a.buildingId === b.id).length;
        const chips = (b.floors || []).concat((b.rooms || []).slice(0, 6)).map(c => '<span class="floor-chip">' + esc(c) + '</span>').join('');
        return '<div class="bldg-card"><div class="panel-head" style="margin-bottom:6px;"><h3>' + esc(b.name) + '</h3><button type="button" class="btn btn-ghost btn-sm" data-edit-bldg="' + esc(b.id) + '">Edit</button></div><div style="font-size:13px;color:var(--muted);">' + esc(b.address || 'No address listed') + ' · <strong>' + count + ' asset' + (count === 1 ? '' : 's') + '</strong></div><div class="floor-chip-list">' + chips + '</div></div>';
      }).join('');
    }

    const q = ($('asset-search').value || '').trim().toLowerCase();
    const fBldg = $('asset-filter-building').value;
    const list = state.assets.filter(a => {
      if (fBldg && a.buildingId !== fBldg) return false;
      if (q && ![a.name, a.type, a.make, a.serial, a.location, a.notes].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });

    const aWrap = $('asset-list');
    if (!list.length) {
      aWrap.innerHTML = '<div class="empty-state"><h3>No assets in register</h3><p>Track HVAC units, generators, fire panels, roofs, and equipment warranties.</p></div>';
      return;
    }
    const proHidden = isPro() ? ' hidden' : '';
    aWrap.innerHTML = list.map(a => {
      const b = getBuilding(a.buildingId);
      const ws = warrantyStatus(a);
      return '<div class="row-card"><div class="row-main"><div class="row-title">' + esc(a.name) + ' <span class="badge b-normal">' + esc(a.type) + '</span>' + (ws && ws.code !== 'ok' ? ' <span class="badge ' + ws.cls + '">' + esc(ws.label) + '</span>' : '') + '</div><div class="row-meta"><span>' + esc(b ? b.name : 'No building') + (a.location ? ' · ' + esc(a.location) : '') + '</span>' + (a.make ? '<span>' + esc(a.make) + '</span>' : '') + (a.serial ? '<span>S/N: ' + esc(a.serial) + '</span>' : '') + (a.installDate ? '<span>Installed: ' + fmtDate(a.installDate) + '</span>' : '') + (a.warrantyExpiry ? '<span>Warranty: ' + fmtDate(a.warrantyExpiry) + '</span>' : '') + '</div></div><div class="row-actions"><button type="button" class="btn btn-secondary btn-sm" data-qr-asset="' + esc(a.id) + '">QR Label <span class="pro-tag' + proHidden + '">Pro</span></button><button type="button" class="btn btn-ghost btn-sm" data-edit-asset="' + esc(a.id) + '">Edit</button></div></div>';
    }).join('');
  }

  function renderVendors() {
    const q = ($('vendor-search').value || '').trim().toLowerCase();
    const list = state.vendors.filter(v => !q || [v.name, v.trade, v.phone, v.email, v.notes].join(' ').toLowerCase().includes(q));
    const wrap = $('vendor-list');
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state"><h3>No vendor contacts saved</h3><p>Keep your HVAC, electrical, plumbing, fire and door contractors handy in this browser.</p></div>';
      return;
    }
    wrap.innerHTML = list.map(v => '<div class="row-card"><div class="row-main"><div class="row-title">' + esc(v.name) + ' <span class="badge b-normal">' + esc(v.trade) + '</span></div><div class="row-meta">' + (v.phone ? '<span>' + esc(v.phone) + '</span>' : '') + (v.email ? '<span>' + esc(v.email) + '</span>' : '') + (v.notes ? '<span>' + esc(v.notes) + '</span>' : '') + '</div></div><div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-edit-vendor="' + esc(v.id) + '">Edit</button></div></div>').join('');
  }

  /* ==================== WORK ORDER MODAL ==================== */
  function updateWoTotalDisplay() {
    const hrs = Number($('wo-labor-hrs').value) || 0;
    const rate = Number($('wo-labor-rate').value) || 0;
    const parts = Number($('wo-parts-cost').value) || 0;
    $('wo-total-cost').textContent = '$' + (hrs * rate + parts).toFixed(2);
  }

  function renderWoNotes() {
    const list = $('wo-notes-list');
    if (!currentModalNotes.length) {
      list.innerHTML = '<div style="font-size:13px;color:var(--muted);">No notes logged yet.</div>';
      return;
    }
    list.innerHTML = currentModalNotes.map(n => '<div class="note-item"><div class="note-time">' + esc(n.at) + '</div><div>' + esc(n.text) + '</div></div>').join('');
  }

  function openWoModal(id, qrPrefill) {
    if (!id && !isPro() && state.workOrders.length >= CFG.FREE_MAX_WORK_ORDERS) {
      openProModal('Free tier supports up to ' + CFG.FREE_MAX_WORK_ORDERS + ' work orders. Upgrade to FacilityDesk Pro ($29 once) for unlimited work orders.');
      return;
    }
    const wo = id ? state.workOrders.find(w => w.id === id) : null;
    $('modal-wo-title').textContent = wo ? 'Manage Work Order' : 'New Work Order';
    $('wo-qr-banner').classList.toggle('hidden', !qrPrefill);

    $('wo-building').innerHTML = '<option value="">— Select building —</option>' + state.buildings.map(b => '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>').join('');
    $('wo-asset').innerHTML = '<option value="">— General / No specific asset —</option>' + state.assets.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('');

    $('wo-id').value = wo ? wo.id : '';
    $('wo-title').value = wo ? wo.title : (qrPrefill ? 'Service request: ' + qrPrefill.name : '');
    $('wo-building').value = wo ? (wo.buildingId || '') : (state.buildings[0] ? state.buildings[0].id : '');
    $('wo-asset').value = wo ? (wo.assetId || '') : '';
    $('wo-location').value = wo ? (wo.location || '') : (qrPrefill ? (qrPrefill.loc || '') : '');
    $('wo-requester').value = wo ? (wo.requester || '') : (qrPrefill ? 'QR Label Scan' : '');
    $('wo-assignee').value = wo ? (wo.assignee || '') : '';
    $('wo-due').value = wo ? (wo.dueDate || '') : addDaysISO(todayISO(), 3);
    $('wo-priority').value = wo ? wo.priority : 'Normal';
    $('wo-status').value = wo ? wo.status : 'Open';
    $('wo-desc').value = wo ? (wo.description || '') : '';
    $('wo-labor-hrs').value = wo ? (wo.laborHours || '') : '';
    $('wo-labor-rate').value = wo ? (wo.laborRate || '') : '';
    $('wo-parts-cost').value = wo ? (wo.partsCost || '') : '';
    $('wo-close-note').value = wo ? (wo.closeNote || '') : '';

    if (qrPrefill && qrPrefill.id) {
      const matched = getAsset(qrPrefill.id);
      if (matched) { $('wo-asset').value = matched.id; $('wo-building').value = matched.buildingId || ''; }
    }

    currentModalNotes = wo ? JSON.parse(JSON.stringify(wo.notes || [])) : [];
    renderWoNotes();
    updateWoTotalDisplay();

    currentModalPhoto = null;
    $('wo-photo-input').value = '';
    const existingPhoto = wo ? photoCache.get(wo.id) : null;
    if (existingPhoto) {
      $('wo-photo-preview').src = existingPhoto;
      $('wo-photo-preview-wrap').classList.remove('hidden');
      $('wo-photo-remove').classList.remove('hidden');
    } else {
      $('wo-photo-preview').removeAttribute('src');
      $('wo-photo-preview-wrap').classList.add('hidden');
      $('wo-photo-remove').classList.add('hidden');
    }

    $('btn-delete-wo').classList.toggle('hidden', !wo);
    $('btn-print-wo-pdf').classList.toggle('hidden', !wo);
    openModal('modal-wo');
  }

  async function saveWoFromForm(forceComplete) {
    const title = $('wo-title').value.trim();
    if (!title) return;
    const id = $('wo-id').value || uid('wo');
    const existing = state.workOrders.find(w => w.id === id);
    const status = forceComplete ? 'Completed' : $('wo-status').value;
    const now = todayISO();
    const record = {
      id: id, buildingId: $('wo-building').value, assetId: $('wo-asset').value, title: title,
      location: $('wo-location').value.trim(), requester: $('wo-requester').value.trim(),
      assignee: $('wo-assignee').value.trim(), dueDate: $('wo-due').value,
      priority: $('wo-priority').value, status: status, description: $('wo-desc').value.trim(),
      laborHours: Number($('wo-labor-hrs').value) || 0, laborRate: Number($('wo-labor-rate').value) || 0,
      partsCost: Number($('wo-parts-cost').value) || 0, closeNote: $('wo-close-note').value.trim(),
      notes: currentModalNotes, createdAt: existing ? existing.createdAt : now,
      completedAt: status === 'Completed' ? (existing && existing.completedAt ? existing.completedAt : now) : '',
      hasPhoto: existing ? Boolean(existing.hasPhoto) : false
    };
    if (currentModalPhoto === '') { await deletePhotoIDB(id); record.hasPhoto = false; }
    else if (typeof currentModalPhoto === 'string' && currentModalPhoto.startsWith('data:')) { await savePhotoIDB(id, currentModalPhoto); record.hasPhoto = true; }

    if (existing) Object.assign(existing, record); else state.workOrders.unshift(record);
    saveState(); closeModal('modal-wo'); renderAll();
    showToast(forceComplete ? 'Work order closed out & completed.' : 'Work order saved.', false);
  }

  /* ==================== PM MODALS ==================== */
  function openPmModal(id) {
    if (!state.assets.length) { showToast('Add at least one asset first before scheduling PM.', false); switchTab('assets'); return; }
    const pm = id ? state.pmTasks.find(p => p.id === id) : null;
    $('modal-pm-title').textContent = pm ? 'Edit PM Task' : 'Add Preventive Maintenance Task';
    $('pm-asset').innerHTML = state.assets.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('');
    $('pm-id').value = pm ? pm.id : '';
    $('pm-title').value = pm ? pm.title : '';
    $('pm-asset').value = pm ? pm.assetId : state.assets[0].id;
    $('pm-interval-val').value = pm ? pm.intervalVal : 3;
    $('pm-interval-unit').value = pm ? pm.intervalUnit : 'months';
    $('pm-last-done').value = pm ? (pm.lastDone || '') : '';
    $('pm-next-due').value = pm ? pm.nextDue : addDaysISO(todayISO(), 14);
    $('pm-assignee').value = pm ? (pm.assignee || '') : '';
    $('pm-notes').value = pm ? (pm.notes || '') : '';
    $('btn-delete-pm').classList.toggle('hidden', !pm);
    openModal('modal-pm');
  }

  function openPmDoneModal(id) {
    const pm = state.pmTasks.find(p => p.id === id);
    if (!pm) return;
    const asset = getAsset(pm.assetId);
    $('pm-done-id').value = pm.id;
    $('pm-done-summary').textContent = pm.title + (asset ? ' — ' + asset.name : '');
    $('pm-done-date').value = todayISO();
    $('pm-done-note').value = '';
    $('pm-done-create-wo').checked = false;
    openModal('modal-pm-done');
  }

  function openPmTemplatesModal() {
    if (!requirePro('Commercial PM Templates Library')) return;
    if (!state.assets.length) { showToast('Add an asset first to attach a PM template.', false); return; }
    $('pm-tpl-asset').innerHTML = state.assets.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + ' (' + esc(a.type) + ')</option>').join('');
    $('pm-tpl-list').innerHTML = PM_TEMPLATES.map((tpl, idx) => '<div class="row-card"><div class="row-main"><div class="row-title">' + esc(tpl.title) + ' <span class="badge b-normal">Every ' + tpl.val + ' ' + esc(tpl.unit) + '</span></div><div class="row-meta"><span>' + esc(tpl.type) + '</span><span>' + esc(tpl.note) + '</span></div></div><div class="row-actions"><button type="button" class="btn btn-primary btn-sm" data-add-tpl="' + idx + '">Add task</button></div></div>').join('');
    openModal('modal-pm-templates');
  }

  /* ==================== BUILDING, ASSET, VENDOR MODALS ==================== */
  function openBuildingModal(id) {
    if (!id && !isPro() && state.buildings.length >= CFG.FREE_MAX_BUILDINGS) {
      openProModal('Free tier supports ' + CFG.FREE_MAX_BUILDINGS + ' building. Upgrade to FacilityDesk Pro ($29 once) for unlimited buildings.');
      return;
    }
    const b = id ? getBuilding(id) : null;
    $('modal-bldg-title').textContent = b ? 'Edit Building' : 'Add Building';
    $('bldg-id').value = b ? b.id : '';
    $('bldg-name').value = b ? b.name : '';
    $('bldg-address').value = b ? (b.address || '') : '';
    $('bldg-floors').value = b ? (b.floors || []).join(', ') : 'Floor 1, Floor 2, Roof';
    $('bldg-rooms').value = b ? (b.rooms || []).join(', ') : 'Mechanical Room, Main Lobby';
    $('btn-delete-bldg').classList.toggle('hidden', !b);
    openModal('modal-building');
  }

  function openAssetModal(id) {
    if (!id && !isPro() && state.assets.length >= CFG.FREE_MAX_ASSETS) {
      openProModal('Free tier supports up to ' + CFG.FREE_MAX_ASSETS + ' assets. Upgrade to FacilityDesk Pro ($29 once) for unlimited assets.');
      return;
    }
    if (!state.buildings.length) { showToast('Add a building first before adding assets.', false); openBuildingModal(null); return; }
    const a = id ? getAsset(id) : null;
    $('modal-asset-title').textContent = a ? 'Edit Asset' : 'Add Asset';
    $('asset-building').innerHTML = state.buildings.map(b => '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>').join('');
    $('asset-id').value = a ? a.id : '';
    $('asset-name').value = a ? a.name : '';
    $('asset-type').value = a ? a.type : 'HVAC';
    $('asset-building').value = a ? a.buildingId : state.buildings[0].id;
    $('asset-location').value = a ? (a.location || '') : '';
    $('asset-make').value = a ? (a.make || '') : '';
    $('asset-serial').value = a ? (a.serial || '') : '';
    $('asset-install').value = a ? (a.installDate || '') : '';
    $('asset-warranty').value = a ? (a.warrantyExpiry || '') : '';
    $('asset-notes').value = a ? (a.notes || '') : '';
    $('btn-delete-asset').classList.toggle('hidden', !a);
    openModal('modal-asset');
  }

  function openVendorModal(id) {
    const v = id ? state.vendors.find(x => x.id === id) : null;
    $('modal-vendor-title').textContent = v ? 'Edit Vendor' : 'Add Vendor Contact';
    $('vendor-id').value = v ? v.id : '';
    $('vendor-name').value = v ? v.name : '';
    $('vendor-trade').value = v ? v.trade : '';
    $('vendor-phone').value = v ? (v.phone || '') : '';
    $('vendor-email').value = v ? (v.email || '') : '';
    $('vendor-notes').value = v ? (v.notes || '') : '';
    $('btn-delete-vendor').classList.toggle('hidden', !v);
    openModal('modal-vendor');
  }

  /* ==================== QR CODE GENERATION ==================== */
  function drawQrToCanvas(canvas, text, size) {
    if (typeof window.qrcode !== 'function') throw new Error('QR library not loaded');
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const quiet = 4;
    const totalMods = count + quiet * 2;
    const scale = Math.max(2, Math.floor(size / totalMods));
    const dim = totalMods * scale;
    canvas.width = dim; canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#111827';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
    return canvas.toDataURL('image/png');
  }

  function openQrModal(assetId) {
    if (!requirePro('Asset QR Request Labels')) return;
    const asset = getAsset(assetId);
    if (!asset) return;
    activeQrAssetId = asset.id;
    const bldg = getBuilding(asset.buildingId);
    const url = buildQrRequestUrl(asset);
    drawQrToCanvas($('qr-preview-canvas'), url, 220);
    $('qr-asset-label').textContent = asset.name;
    $('qr-asset-loc').textContent = [bldg ? bldg.name : '', asset.location || ''].filter(Boolean).join(' · ');
    $('qr-url-preview').textContent = url;
    openModal('modal-qr');
  }

  /* ==================== PDF GENERATORS (PRO) ==================== */
  function getJsPDF() {
    if (!window.jspdf || !window.jspdf.jsPDF) { showToast('PDF library still loading — please try again in a moment.', false); return null; }
    return window.jspdf.jsPDF;
  }

  function downloadWorkOrderPdf(woId) {
    if (!requirePro('Printable Work Order Sheet PDF')) return;
    const JsPDF = getJsPDF(); if (!JsPDF) return;
    const wo = state.workOrders.find(w => w.id === woId); if (!wo) return;
    const bldg = getBuilding(wo.buildingId), asset = getAsset(wo.assetId);
    const doc = new JsPDF({ unit: 'pt', format: 'letter' });
    doc.setFillColor(31, 92, 110); doc.rect(0, 0, 612, 68, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
    doc.text('WORK ORDER SHEET', 40, 34);
    doc.setFontSize(10); doc.setFont('helvetica', 'normal');
    doc.text('FacilityDesk · ' + (bldg ? bldg.name : 'Commercial Facility'), 40, 52);
    doc.text('ID: ' + wo.id.toUpperCase() + '  |  Printed: ' + fmtDate(todayISO()), 355, 52);

    doc.setTextColor(23, 33, 43); let y = 96;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(wo.title, 40, y); y += 22;
    doc.setFontSize(10);
    [['Priority', wo.priority, 'Status', wo.status],
     ['Building', bldg ? bldg.name : '—', 'Due Date', fmtDate(wo.dueDate)],
     ['Asset', asset ? asset.name : '—', 'Location', wo.location || (asset ? asset.location : '—')],
     ['Assigned To', wo.assignee || 'Unassigned', 'Requester', wo.requester || '—']
    ].forEach(row => {
      doc.setFont('helvetica', 'bold'); doc.text(row[0] + ':', 40, y);
      doc.setFont('helvetica', 'normal'); doc.text(String(row[1]), 115, y);
      doc.setFont('helvetica', 'bold'); doc.text(row[2] + ':', 320, y);
      doc.setFont('helvetica', 'normal'); doc.text(String(row[3]), 390, y);
      y += 18;
    });
    y += 8; doc.setDrawColor(210, 205, 195); doc.line(40, y, 572, y); y += 18;
    doc.setFont('helvetica', 'bold'); doc.text('Description:', 40, y); y += 14;
    doc.setFont('helvetica', 'normal');
    const descLines = doc.splitTextToSize(wo.description || 'No description provided.', 532);
    doc.text(descLines, 40, y); y += descLines.length * 14 + 14;

    if (wo.notes && wo.notes.length) {
      doc.setFont('helvetica', 'bold'); doc.text('Progress Notes:', 40, y); y += 14;
      doc.setFont('helvetica', 'normal');
      wo.notes.slice(0, 8).forEach(n => {
        const lines = doc.splitTextToSize('[' + n.at + '] ' + n.text, 532);
        doc.text(lines, 40, y); y += lines.length * 13 + 4;
      });
      y += 10;
    }
    doc.setFillColor(246, 244, 239); doc.roundedRect(40, y, 532, 92, 6, 6, 'F');
    doc.setFont('helvetica', 'bold'); doc.text('Close-Out & Cost Summary', 54, y + 20);
    doc.setFont('helvetica', 'normal');
    doc.text('Labor: ' + (wo.laborHours || 0) + ' hrs x ' + fmtMoney(wo.laborRate || 0) + '/hr', 54, y + 40);
    doc.text('Parts & Materials: ' + fmtMoney(wo.partsCost || 0), 250, y + 40);
    doc.setFont('helvetica', 'bold'); doc.text('Total Cost: ' + fmtMoney(woCost(wo)), 430, y + 40);
    doc.setFont('helvetica', 'normal');
    const closeLines = doc.splitTextToSize('Completion note: ' + (wo.closeNote || '__________________________________________'), 504);
    doc.text(closeLines, 54, y + 60);
    y += 126;
    doc.text('Technician Signature: ___________________________    Date: _______________', 40, Math.min(730, y));
    doc.save('work-order-' + wo.id + '.pdf');
    showToast('Work Order PDF downloaded.', false);
  }

  function downloadMonthlyReportPdf() {
    if (!requirePro('Monthly Maintenance Report PDF')) return;
    const JsPDF = getJsPDF(); if (!JsPDF) return;
    const doc = new JsPDF({ unit: 'pt', format: 'letter' });
    const ym = todayISO().slice(0, 7);
    const mc = computeCostThisMonth();
    const comp = computePMCompliance30d();
    const openWOs = state.workOrders.filter(w => w.status !== 'Completed');
    const overdueWOs = openWOs.filter(isWoOverdue);
    const overduePMs = state.pmTasks.filter(p => pmStatus(p).code === 'overdue');
    const closedThisMonth = state.workOrders.filter(w => w.status === 'Completed' && (w.completedAt || '').startsWith(ym));

    doc.setFillColor(31, 92, 110); doc.rect(0, 0, 612, 74, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
    doc.text('MONTHLY MAINTENANCE REPORT', 40, 34);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
    doc.text('Period: ' + ym + '  ·  Generated: ' + fmtDate(todayISO()) + '  ·  FacilityDesk', 40, 54);

    doc.setTextColor(23, 33, 43); let y = 104;
    [['Open WOs', openWOs.length + ' (' + overdueWOs.length + ' overdue)'],
     ['Closed This Month', closedThisMonth.length + ' WOs'],
     ['Month Cost', fmtMoney(mc.total)],
     ['PM Compliance (30d)', comp.pct === null ? 'N/A' : comp.pct + '% (' + comp.onTime + '/' + comp.total + ')']
    ].forEach((k, i) => {
      const x = 40 + i * 135;
      doc.setFillColor(246, 244, 239); doc.roundedRect(x, y, 126, 54, 6, 6, 'F');
      doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(82, 96, 113);
      doc.text(k[0].toUpperCase(), x + 10, y + 18);
      doc.setFontSize(12); doc.setTextColor(23, 33, 43);
      doc.text(k[1], x + 10, y + 39);
    });
    y += 78;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Work Orders Closed This Month', 40, y); y += 16;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    if (!closedThisMonth.length) { doc.text('No work orders closed in ' + ym + '.', 40, y); y += 18; }
    else closedThisMonth.slice(0, 15).forEach(w => { doc.text('• ' + w.title + ' (' + (w.assignee || 'Unassigned') + ') — ' + fmtDate(w.completedAt) + ' — ' + fmtMoney(woCost(w)), 44, y); y += 15; });

    y += 12;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Overdue Work Orders & Preventive Maintenance', 40, y); y += 16;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    if (!overdueWOs.length && !overduePMs.length) { doc.text('No overdue items.', 40, y); }
    else {
      overdueWOs.forEach(w => { doc.text('• [WO Overdue] ' + w.title + ' — Due ' + fmtDate(w.dueDate) + ' (' + w.priority + ')', 44, y); y += 15; });
      overduePMs.forEach(p => { const a = getAsset(p.assetId); doc.text('• [PM Overdue] ' + p.title + ' (' + (a ? a.name : 'Asset') + ') — Due ' + fmtDate(p.nextDue), 44, y); y += 15; });
    }
    doc.save('facilitydesk-monthly-report-' + ym + '.pdf');
    showToast('Monthly Maintenance Report PDF downloaded.', false);
  }

  function downloadQrLabelSheetPdf() {
    if (!requirePro('Asset QR Label Sheet PDF')) return;
    const JsPDF = getJsPDF(); if (!JsPDF) return;
    if (!state.assets.length) { showToast('Add at least one asset before printing QR labels.', false); return; }
    const doc = new JsPDF({ unit: 'pt', format: 'letter' });
    const tmpCanvas = document.createElement('canvas');
    const cols = 2, rows = 4, cardW = 256, cardH = 160, startX = 40, startY = 58, gapX = 20, gapY = 16;
    const drawHeader = () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(31, 92, 110);
      doc.text('FacilityDesk — Asset QR Request Labels', 40, 32);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(82, 96, 113);
      doc.text('Scan any label to open a pre-filled maintenance request. Saved on the scanning device (no server).', 40, 46);
    };
    drawHeader();
    state.assets.forEach((asset, idx) => {
      const slot = idx % (cols * rows);
      if (idx > 0 && slot === 0) { doc.addPage(); drawHeader(); }
      const c = slot % cols, r = Math.floor(slot / cols);
      const x = startX + c * (cardW + gapX), y = startY + r * (cardH + gapY);
      doc.setDrawColor(198, 191, 178); doc.roundedRect(x, y, cardW, cardH, 8, 8, 'S');
      const qrImg = drawQrToCanvas(tmpCanvas, buildQrRequestUrl(asset), 180);
      doc.addImage(qrImg, 'PNG', x + 12, y + 20, 110, 110);
      const bldg = getBuilding(asset.buildingId);
      doc.setTextColor(23, 33, 43); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
      doc.text(doc.splitTextToSize(asset.name, 118).slice(0, 3), x + 130, y + 34);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(82, 96, 113);
      const locText = [bldg ? bldg.name : '', asset.location || ''].filter(Boolean).join(' · ');
      doc.text(doc.splitTextToSize(locText || asset.type, 118).slice(0, 2), x + 130, y + 78);
      if (asset.serial) doc.text('S/N: ' + asset.serial.slice(0, 16), x + 130, y + 106);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(31, 92, 110);
      doc.text('SCAN TO LOG WORK ORDER', x + 130, y + 128);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(100, 116, 139);
      doc.text('FacilityDesk · Local device only', x + 12, y + 146);
    });
    doc.save('facilitydesk-asset-qr-labels.pdf');
    showToast('Asset QR Label Sheet PDF downloaded.', false);
  }

  /* ==================== CSV & JSON BACKUP ==================== */
  function csvEsc(v) {
    const s = String(v == null ? '' : v);
    return /[,"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv(kind) {
    if (!requirePro('CSV Export')) return;
    const rows = [];
    if (kind === 'wo') {
      rows.push(['ID', 'Title', 'Building', 'Asset', 'Location', 'Priority', 'Status', 'Assignee', 'Requester', 'Due Date', 'Completed Date', 'Labor Hours', 'Labor Rate', 'Parts Cost', 'Total Cost', 'Completion Note']);
      state.workOrders.forEach(w => { const b = getBuilding(w.buildingId), a = getAsset(w.assetId); rows.push([w.id, w.title, b ? b.name : '', a ? a.name : '', w.location, w.priority, w.status, w.assignee, w.requester, w.dueDate, w.completedAt, w.laborHours, w.laborRate, w.partsCost, woCost(w), w.closeNote]); });
    } else if (kind === 'assets') {
      rows.push(['ID', 'Name', 'Type', 'Building', 'Location', 'Make/Model', 'Serial', 'Install Date', 'Warranty Expiry', 'Notes']);
      state.assets.forEach(a => { const b = getBuilding(a.buildingId); rows.push([a.id, a.name, a.type, b ? b.name : '', a.location, a.make, a.serial, a.installDate, a.warrantyExpiry, a.notes]); });
    } else if (kind === 'pm') {
      rows.push(['ID', 'Task', 'Asset', 'Interval', 'Unit', 'Last Done', 'Next Due', 'Status', 'Assignee', 'Notes']);
      state.pmTasks.forEach(p => { const a = getAsset(p.assetId); rows.push([p.id, p.title, a ? a.name : '', p.intervalVal, p.intervalUnit, p.lastDone, p.nextDue, pmStatus(p).label, p.assignee, p.notes]); });
    }
    const csv = rows.map(r => r.map(csvEsc).join(',')).join('\r\n');
    downloadFile('facilitydesk-' + kind + '-' + todayISO() + '.csv', csv, 'text/csv;charset=utf-8');
    showToast('Exported ' + kind.toUpperCase() + ' CSV.', false);
  }

  async function exportJsonBackup() {
    const photos = {};
    photoCache.forEach((dataUrl, id) => { photos[id] = dataUrl; });
    const payload = { app: 'FacilityDesk', version: 1, exportedAt: new Date().toISOString(), data: state, photos: photos };
    downloadFile('facilitydesk-backup-' + todayISO() + '.json', JSON.stringify(payload, null, 2), 'application/json');
    showToast('JSON backup downloaded (includes photos; excludes Pro status).', false);
  }

  async function restoreJsonBackup(file) {
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || !parsed.data || !Array.isArray(parsed.data.buildings)) throw new Error('Invalid FacilityDesk backup file');
      snapshotForUndo();
      state = Object.assign(emptyState(), parsed.data);
      await clearAllPhotosIDB();
      if (parsed.photos && typeof parsed.photos === 'object') {
        for (const entry of Object.entries(parsed.photos)) {
          if (typeof entry[1] === 'string' && entry[1].startsWith('data:')) await savePhotoIDB(entry[0], entry[1]);
        }
      }
      saveState(); renderAll();
      showToast('Backup restored successfully.', true);
    } catch (e) { showToast('Could not restore backup: ' + e.message, false); }
  }

  /* ==================== 3-STEP SETUP WIZARD ==================== */
  const WIZARD_ASSET_OPTIONS = [
    { name: 'RTU-1 Main Rooftop HVAC', type: 'HVAC', loc: 'Roof' },
    { name: 'Fire Extinguishers (Building Set)', type: 'Fire & Life Safety', loc: 'All Floors' },
    { name: 'Main Electrical Panel', type: 'Electrical', loc: 'Mechanical Room' },
    { name: 'Commercial Water Heater', type: 'Plumbing', loc: 'Mechanical Room' },
    { name: 'Flat Roof & Drains', type: 'Roofing & Envelope', loc: 'Roof' }
  ];

  function openWizard() {
    wizardStep = 1;
    $('wiz-bldg-name').value = state.buildings[0] ? state.buildings[0].name : '';
    $('wiz-bldg-addr').value = state.buildings[0] ? (state.buildings[0].address || '') : '';
    $('wiz-first-due').value = addDaysISO(todayISO(), 7);
    $('wiz-asset-picks').innerHTML = WIZARD_ASSET_OPTIONS.map((o, i) => '<label class="row-card" style="cursor:pointer;padding:10px 14px;"><span style="display:flex;align-items:center;gap:10px;"><input type="checkbox" class="wiz-asset-cb" value="' + i + '"' + (i < 2 ? ' checked' : '') + ' style="width:20px;height:20px;"><span><strong>' + esc(o.name) + '</strong><br><small style="color:var(--muted)">' + esc(o.type) + ' · ' + esc(o.loc) + '</small></span></span></label>').join('');
    renderWizardStep();
    openModal('modal-wizard');
  }

  function renderWizardStep() {
    [1, 2, 3].forEach(s => {
      $('wiz-step-' + s).classList.toggle('hidden', s !== wizardStep);
      const ind = $('wiz-ind-' + s);
      ind.classList.remove('active', 'done');
      if (s < wizardStep) ind.classList.add('done');
      else if (s === wizardStep) ind.classList.add('active');
    });
    $('wiz-back').classList.toggle('hidden', wizardStep === 1);
    $('wiz-next').textContent = wizardStep === 3 ? 'Finish setup' : 'Continue';
  }

  function finishWizard() {
    const bName = $('wiz-bldg-name').value.trim() || 'Main Commercial Building';
    const bAddr = $('wiz-bldg-addr').value.trim();
    const floors = ($('wiz-bldg-floors').value || '').split(',').map(s => s.trim()).filter(Boolean);
    let bldg = state.buildings[0];
    if (!bldg) { bldg = { id: uid('bldg'), name: bName, address: bAddr, floors: floors, rooms: ['Mechanical Room', 'Main Lobby'] }; state.buildings.push(bldg); }
    else { bldg.name = bName; bldg.address = bAddr; if (floors.length) bldg.floors = floors; }

    const picked = Array.from(document.querySelectorAll('.wiz-asset-cb:checked')).map(cb => WIZARD_ASSET_OPTIONS[Number(cb.value)]);
    const customName = $('wiz-custom-asset').value.trim();
    if (customName) picked.push({ name: customName, type: 'General Equipment', loc: floors[0] || 'Floor 1' });

    let firstAsset = state.assets[0];
    for (const p of picked) {
      if (!isPro() && state.assets.length >= CFG.FREE_MAX_ASSETS) break;
      const a = { id: uid('ast'), buildingId: bldg.id, name: p.name, type: p.type, make: '', serial: '', location: p.loc, installDate: '', warrantyExpiry: '', notes: '' };
      state.assets.push(a);
      if (!firstAsset) firstAsset = a;
    }

    const firstType = $('wiz-first-type').value;
    const firstTitle = $('wiz-first-title').value.trim();
    const firstDue = $('wiz-first-due').value || addDaysISO(todayISO(), 7);
    if (firstTitle) {
      if (firstType === 'pm' && firstAsset) {
        state.pmTasks.push({ id: uid('pm'), assetId: firstAsset.id, title: firstTitle, intervalVal: 3, intervalUnit: 'months', lastDone: '', nextDue: firstDue, assignee: '', notes: '' });
      } else if (isPro() || state.workOrders.length < CFG.FREE_MAX_WORK_ORDERS) {
        state.workOrders.unshift({ id: uid('wo'), buildingId: bldg.id, assetId: firstAsset ? firstAsset.id : '', title: firstTitle, location: firstAsset ? firstAsset.location : '', requester: 'Setup', assignee: '', priority: 'Normal', status: 'Open', dueDate: firstDue, description: '', laborHours: 0, laborRate: 0, partsCost: 0, closeNote: '', notes: [], createdAt: todayISO(), completedAt: '', hasPhoto: false });
      }
    }
    state.wizardDone = true; state.isSample = false;
    saveState(); closeModal('modal-wizard'); renderAll();
    showToast('Setup complete! Your facility dashboard is ready.', false);
  }

  /* ==================== UNLOCK & URL PARAMS ==================== */
  async function tryUnlockCode(rawCode) {
    const clean = String(rawCode || '').trim();
    if (!clean) return false;
    try {
      const h = await sha256Hex(clean.toLowerCase());
      if ((CFG.PRO_UNLOCK_CODE_HASHES || []).includes(h)) {
        setProUnlocked(clean.toUpperCase());
        return true;
      }
    } catch (e) {}
    return false;
  }

  async function handleUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const unlock = window.__MC_PENDING_UNLOCK || params.get('unlock'); window.__MC_PENDING_UNLOCK = null;
    const reqRaw = params.get('request');
    let enteredApp = false;
    if (unlock) {
      const ok = await tryUnlockCode(unlock);
      params.delete('unlock');
      const nextUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
      try { history.replaceState(null, '', nextUrl); } catch (e) {}
      showApp('dashboard'); enteredApp = true;
      showToast(ok ? 'FacilityDesk Pro unlocked!' : 'Unlock code in link was not recognized.', false);
    }
    if (reqRaw) {
      let prefill = null;
      try { prefill = JSON.parse(reqRaw); } catch (e) { prefill = { id: '', name: reqRaw, loc: '' }; }
      showApp('workorders'); enteredApp = true;
      openWoModal(null, prefill);
    }
    if (!enteredApp && window.location.hash === '#app') showApp('dashboard');
  }

  /* ==================== EVENT BINDING ==================== */
  function bindEvents() {
    $('brand-link').addEventListener('click', (e) => { if (document.body.classList.contains('mode-app')) { e.preventDefault(); switchTab('dashboard'); } });
    $('btn-back-landing').addEventListener('click', showLanding);
    const openAppHandler = () => {
      showApp('dashboard');
      if (!state.buildings.length && !state.assets.length && !state.workOrders.length && !state.wizardDone) openWizard();
    };
    ['btn-open-app', 'hero-start-btn', 'pricing-free-btn'].forEach(id => $(id).addEventListener('click', openAppHandler));

    const loadSampleHandler = async () => {
      snapshotForUndo(); await clearAllPhotosIDB(); state = buildSampleFacility(); saveState(); showApp('dashboard');
      showToast('Loaded sample facility (Oakridge Commerce Center).', true);
    };
    ['hero-sample-btn', 'empty-sample-btn', 'btn-load-sample-reports'].forEach(id => $(id).addEventListener('click', loadSampleHandler));
    $('wiz-load-sample').addEventListener('click', () => { closeModal('modal-wizard'); loadSampleHandler(); });
    $('btn-clear-sample').addEventListener('click', async () => {
      snapshotForUndo(); await clearAllPhotosIDB(); state = emptyState(); state.wizardDone = true; saveState(); renderAll();
      showToast('Sample data cleared.', true);
    });

    ['btn-unlock', 'pricing-pro-btn'].forEach(id => $(id).addEventListener('click', () => openProModal()));
    $('btn-apply-code').addEventListener('click', async () => {
      const ok = await tryUnlockCode($('pro-code-input').value.trim());
      if (ok) {
        closeModal('modal-pro');
        if (!document.body.classList.contains('mode-app')) showApp('dashboard');
        else renderAll();
        showToast('FacilityDesk Pro unlocked!', false);
      }
      else { $('pro-code-msg').textContent = 'Code not recognized. Check spelling and try again.'; $('pro-code-msg').style.color = 'var(--danger)'; }
    });
    $('btn-copy-code').addEventListener('click', () => {
      if (navigator.clipboard) navigator.clipboard.writeText($('saved-code-display').textContent).catch(() => {});
      showToast('Unlock code copied.', false);
    });
    if ($('btn-copy-restore-link')) $('btn-copy-restore-link').addEventListener('click', () => {
      const c = ($('saved-code-display').textContent || '').trim();
      if (c && navigator.clipboard) {
        const url = location.origin + location.pathname + '?unlock=' + encodeURIComponent(c);
        navigator.clipboard.writeText(url).catch(() => {});
        showToast('Restore link copied — bookmark it for another device.', false);
      }
    });
    if ($('btn-help')) $('btn-help').addEventListener('click', () => openModal('modal-help'));
    $('btn-dismiss-code').addEventListener('click', () => $('save-code-banner').classList.add('hidden'));
    const markReviewDone = () => { try { localStorage.setItem(REVIEW_KEY, '1'); } catch (e) {} $('review-prompt').classList.add('hidden'); };
    $('btn-dismiss-review').addEventListener('click', markReviewDone);
    $('review-link').addEventListener('click', markReviewDone);

    $('btn-open-guide').addEventListener('click', openWizard);
    $('empty-guide-btn').addEventListener('click', openWizard);
    $('wizard-skip').addEventListener('click', () => { state.wizardDone = true; saveState(); closeModal('modal-wizard'); });
    $('wiz-back').addEventListener('click', () => { if (wizardStep > 1) { wizardStep--; renderWizardStep(); } });
    $('wiz-next').addEventListener('click', () => { if (wizardStep < 3) { wizardStep++; renderWizardStep(); } else finishWizard(); });

    document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    document.querySelectorAll('[data-goto-tab]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.gotoTab)));
    document.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.closeModal)));
    document.querySelectorAll('.modal-backdrop').forEach(bd => bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.add('hidden'); }));

    $('dash-new-wo').addEventListener('click', () => openWoModal(null));
    $('btn-add-wo').addEventListener('click', () => openWoModal(null));
    $('dash-new-pm').addEventListener('click', () => openPmModal(null));
    $('btn-add-pm').addEventListener('click', () => openPmModal(null));
    $('btn-pm-templates').addEventListener('click', openPmTemplatesModal);
    $('btn-add-building').addEventListener('click', () => openBuildingModal(null));
    $('btn-add-asset').addEventListener('click', () => openAssetModal(null));
    $('btn-add-vendor').addEventListener('click', () => openVendorModal(null));

    ['wo-search', 'wo-filter-status', 'wo-filter-priority', 'wo-filter-building'].forEach(id => { $(id).addEventListener('input', renderWorkOrders); $(id).addEventListener('change', renderWorkOrders); });
    ['pm-search', 'pm-filter-state'].forEach(id => { $(id).addEventListener('input', renderPM); $(id).addEventListener('change', renderPM); });
    ['asset-search', 'asset-filter-building'].forEach(id => { $(id).addEventListener('input', renderAssetsAndBuildings); $(id).addEventListener('change', renderAssetsAndBuildings); });
    $('vendor-search').addEventListener('input', renderVendors);

    $('app-view').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-edit-wo], button[data-mark-pm], button[data-edit-pm], button[data-edit-bldg], button[data-edit-asset], button[data-qr-asset], button[data-edit-vendor]');
      if (!btn) return;
      if (btn.dataset.editWo) openWoModal(btn.dataset.editWo);
      else if (btn.dataset.markPm) openPmDoneModal(btn.dataset.markPm);
      else if (btn.dataset.editPm) openPmModal(btn.dataset.editPm);
      else if (btn.dataset.editBldg) openBuildingModal(btn.dataset.editBldg);
      else if (btn.dataset.editAsset) openAssetModal(btn.dataset.editAsset);
      else if (btn.dataset.qrAsset) openQrModal(btn.dataset.qrAsset);
      else if (btn.dataset.editVendor) openVendorModal(btn.dataset.editVendor);
    });

    ['wo-labor-hrs', 'wo-labor-rate', 'wo-parts-cost'].forEach(id => $(id).addEventListener('input', updateWoTotalDisplay));
    $('wo-photo-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      try {
        currentModalPhoto = await compressImageFile(file, 1280, 0.8);
        $('wo-photo-preview').src = currentModalPhoto;
        $('wo-photo-preview-wrap').classList.remove('hidden');
        $('wo-photo-remove').classList.remove('hidden');
      } catch (err) { showToast('Could not process image: ' + err.message, false); }
    });
    $('wo-photo-remove').addEventListener('click', () => {
      currentModalPhoto = ''; $('wo-photo-input').value = '';
      $('wo-photo-preview').removeAttribute('src'); $('wo-photo-preview-wrap').classList.add('hidden'); $('wo-photo-remove').classList.add('hidden');
    });
    $('btn-add-wo-note').addEventListener('click', () => {
      const inp = $('wo-new-note'), txt = inp.value.trim(); if (!txt) return;
      const now = new Date();
      currentModalNotes.push({ at: todayISO() + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'), text: txt });
      inp.value = ''; renderWoNotes();
    });
    $('form-wo').addEventListener('submit', (e) => { e.preventDefault(); saveWoFromForm(false); });
    $('btn-closeout-wo').addEventListener('click', () => saveWoFromForm(true));
    $('btn-print-wo-pdf').addEventListener('click', () => { const id = $('wo-id').value; if (id) downloadWorkOrderPdf(id); });
    $('btn-delete-wo').addEventListener('click', async () => {
      const id = $('wo-id').value; if (!id) return;
      snapshotForUndo(); state.workOrders = state.workOrders.filter(w => w.id !== id); await deletePhotoIDB(id);
      saveState(); closeModal('modal-wo'); renderAll(); showToast('Work order deleted.', true);
    });

    $('form-pm').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = $('pm-id').value || uid('pm');
      const rec = { id: id, title: $('pm-title').value.trim(), assetId: $('pm-asset').value, intervalVal: Math.max(1, parseInt($('pm-interval-val').value, 10) || 1), intervalUnit: $('pm-interval-unit').value, lastDone: $('pm-last-done').value, nextDue: $('pm-next-due').value, assignee: $('pm-assignee').value.trim(), notes: $('pm-notes').value.trim() };
      const idx = state.pmTasks.findIndex(p => p.id === id);
      if (idx >= 0) state.pmTasks[idx] = rec; else state.pmTasks.push(rec);
      saveState(); closeModal('modal-pm'); renderAll(); showToast('PM task saved.', false);
    });
    $('btn-delete-pm').addEventListener('click', () => {
      snapshotForUndo(); state.pmTasks = state.pmTasks.filter(p => p.id !== $('pm-id').value);
      saveState(); closeModal('modal-pm'); renderAll(); showToast('PM task deleted.', true);
    });

    $('form-pm-done').addEventListener('submit', (e) => {
      e.preventDefault();
      const pm = state.pmTasks.find(p => p.id === $('pm-done-id').value); if (!pm) return;
      snapshotForUndo();
      const doneDate = $('pm-done-date').value || todayISO();
      const note = $('pm-done-note').value.trim();
      const dueDate = pm.nextDue;
      state.pmHistory.push({ pmId: pm.id, title: pm.title, dueDate: dueDate, completedDate: doneDate, onTime: !dueDate || doneDate <= dueDate });
      pm.lastDone = doneDate;
      pm.nextDue = addIntervalISO(doneDate, pm.intervalVal, pm.intervalUnit);
      if ($('pm-done-create-wo').checked && (isPro() || state.workOrders.length < CFG.FREE_MAX_WORK_ORDERS)) {
        const asset = getAsset(pm.assetId);
        state.workOrders.unshift({ id: uid('wo'), buildingId: asset ? asset.buildingId : '', assetId: pm.assetId, title: 'PM: ' + pm.title, location: asset ? asset.location : '', requester: 'PM Schedule', assignee: pm.assignee || '', priority: 'Normal', status: 'Completed', dueDate: dueDate, description: pm.notes || '', laborHours: 0, laborRate: 0, partsCost: 0, closeNote: note || 'Completed via PM schedule.', notes: [], createdAt: doneDate, completedAt: doneDate, hasPhoto: false });
      }
      saveState(); closeModal('modal-pm-done'); renderAll();
      showToast('Marked done. Next due ' + fmtDate(pm.nextDue) + '.', true);
    });

    $('pm-tpl-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-add-tpl]'); if (!btn) return;
      const tpl = PM_TEMPLATES[Number(btn.dataset.addTpl)], assetId = $('pm-tpl-asset').value;
      if (!tpl || !assetId) return;
      state.pmTasks.push({ id: uid('pm'), assetId: assetId, title: tpl.title, intervalVal: tpl.val, intervalUnit: tpl.unit, lastDone: '', nextDue: addIntervalISO(todayISO(), tpl.val, tpl.unit), assignee: '', notes: tpl.note });
      saveState(); renderAll(); showToast('Added "' + tpl.title + '".', false);
    });

    $('form-building').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = $('bldg-id').value || uid('bldg');
      const rec = { id: id, name: $('bldg-name').value.trim(), address: $('bldg-address').value.trim(), floors: $('bldg-floors').value.split(',').map(s => s.trim()).filter(Boolean), rooms: $('bldg-rooms').value.split(',').map(s => s.trim()).filter(Boolean) };
      const idx = state.buildings.findIndex(b => b.id === id);
      if (idx >= 0) state.buildings[idx] = rec; else state.buildings.push(rec);
      saveState(); closeModal('modal-building'); renderAll(); showToast('Building saved.', false);
    });
    $('btn-delete-bldg').addEventListener('click', () => {
      snapshotForUndo(); state.buildings = state.buildings.filter(b => b.id !== $('bldg-id').value);
      saveState(); closeModal('modal-building'); renderAll(); showToast('Building removed.', true);
    });

    $('form-asset').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = $('asset-id').value || uid('ast');
      const rec = { id: id, name: $('asset-name').value.trim(), type: $('asset-type').value, buildingId: $('asset-building').value, location: $('asset-location').value.trim(), make: $('asset-make').value.trim(), serial: $('asset-serial').value.trim(), installDate: $('asset-install').value, warrantyExpiry: $('asset-warranty').value, notes: $('asset-notes').value.trim() };
      const idx = state.assets.findIndex(a => a.id === id);
      if (idx >= 0) state.assets[idx] = rec; else state.assets.push(rec);
      saveState(); closeModal('modal-asset'); renderAll(); showToast('Asset saved.', false);
    });
    $('btn-delete-asset').addEventListener('click', () => {
      snapshotForUndo(); state.assets = state.assets.filter(a => a.id !== $('asset-id').value);
      saveState(); closeModal('modal-asset'); renderAll(); showToast('Asset removed.', true);
    });

    $('btn-qr-test-open').addEventListener('click', () => {
      const asset = getAsset(activeQrAssetId); if (!asset) return;
      const bldg = getBuilding(asset.buildingId);
      closeModal('modal-qr'); switchTab('workorders');
      openWoModal(null, { id: asset.id, name: asset.name, loc: [bldg ? bldg.name : '', asset.location || ''].filter(Boolean).join(' · ') });
    });
    $('btn-qr-print-sheet').addEventListener('click', downloadQrLabelSheetPdf);

    $('form-vendor').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = $('vendor-id').value || uid('vnd');
      const rec = { id: id, name: $('vendor-name').value.trim(), trade: $('vendor-trade').value.trim(), phone: $('vendor-phone').value.trim(), email: $('vendor-email').value.trim(), notes: $('vendor-notes').value.trim() };
      const idx = state.vendors.findIndex(v => v.id === id);
      if (idx >= 0) state.vendors[idx] = rec; else state.vendors.push(rec);
      saveState(); closeModal('modal-vendor'); renderAll(); showToast('Vendor saved.', false);
    });
    $('btn-delete-vendor').addEventListener('click', () => {
      snapshotForUndo(); state.vendors = state.vendors.filter(v => v.id !== $('vendor-id').value);
      saveState(); closeModal('modal-vendor'); renderAll(); showToast('Vendor removed.', true);
    });

    $('btn-pdf-monthly').addEventListener('click', downloadMonthlyReportPdf);
    $('btn-pdf-qr-sheet').addEventListener('click', downloadQrLabelSheetPdf);
    $('btn-csv-wo').addEventListener('click', () => exportCsv('wo'));
    $('btn-csv-assets').addEventListener('click', () => exportCsv('assets'));
    $('btn-csv-pm').addEventListener('click', () => exportCsv('pm'));
    $('btn-backup-json').addEventListener('click', exportJsonBackup);
    $('input-restore-json').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) restoreJsonBackup(f); e.target.value = ''; });

    $('toast-undo').addEventListener('click', () => {
      if (!undoSnapshot) return;
      state = undoSnapshot; undoSnapshot = null;
      saveState(); renderAll(); $('toast').classList.add('hidden'); showToast('Action undone.', false);
    });
  }

  async function init() {
    loadState();
    await loadAllPhotosIDB();
    bindEvents();
    renderAll();
    await handleUrlParams();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
