/* SharpAnswer — 100% Client-Side Practice Interviewer | Muck & Co LLC */
(function () {
  'use strict';

  var CFG = window.SHARPANSWER_CONFIG || {};
  var STORE_KEY = 'sharpanswer.v1';
  var PRO_KEY = 'sharpanswer.pro';
  var PRO_CODE_KEY = 'sharpanswer.proCode';
  var ONBOARD_KEY = 'sharpanswer.onboarded';
  var FREE_Q_LIMIT = CFG.FREE_QUESTIONS_PER_SESSION || 3;
  var FREE_MAX_ROLES = CFG.FREE_MAX_ROLES || 1;
  var PAY_LINK = CFG.STRIPE_PAYMENT_LINK || '';
  var HASHES = CFG.PRO_UNLOCK_CODE_HASHES || [];
  var SUPPORT_EMAIL = CFG.SUPPORT_EMAIL || 'support@muckandcollc.com';

  var JOB_ZONES = {
    1: 'Job Zone 1 · Little or No Preparation Needed',
    2: 'Job Zone 2 · Some Preparation Needed',
    3: 'Job Zone 3 · Medium Preparation Needed',
    4: 'Job Zone 4 · Considerable Preparation Needed',
    5: 'Job Zone 5 · Extensive Preparation Needed'
  };

  /* 24 original curated behavioral & situational questions by experience level */
  var CURATED_QUESTIONS = {
    entry: [
      { cat: 'Behavioral', q: 'Tell me about a time you had to learn a new tool, process, or standard quickly. How did you get up to speed?' },
      { cat: 'Behavioral', q: 'Describe a mistake you made on a job, school project, or training task. How did you catch it and fix it?' },
      { cat: 'Situational', q: 'Imagine you are given instructions that seem unclear or incomplete before starting a task. What do you do first?' },
      { cat: 'Behavioral', q: 'Give an example of a time you worked with someone whose work style was very different from yours.' },
      { cat: 'Behavioral', q: 'Tell me about a time you noticed a safety, quality, or accuracy issue before anyone else did.' },
      { cat: 'Situational', q: 'How do you stay organized when you have several small tasks due before the end of a shift or day?' }
    ],
    mid: [
      { cat: 'Behavioral', q: 'Tell me about a time you had to juggle competing deadlines without sacrificing quality or safety. How did you prioritize?' },
      { cat: 'Behavioral', q: 'Describe a recurring bottleneck or recurring problem you spotted in your day-to-day work and how you improved it.' },
      { cat: 'Behavioral', q: 'Walk me through a time a customer, coworker, or stakeholder pushed back on your recommendation. How did you handle it?' },
      { cat: 'Situational', q: 'Suppose a critical piece of equipment, software, or information is unavailable right before a deadline. What is your backup plan?' },
      { cat: 'Behavioral', q: 'Tell me about a time you had to explain a technical or complex detail to someone outside your specialty.' },
      { cat: 'Behavioral', q: 'Describe a time you took ownership of a problem that technically fell outside your job description.' }
    ],
    senior: [
      { cat: 'Behavioral', q: 'Tell me about a high-stakes decision you made with incomplete information. What trade-offs did you weigh and what happened?' },
      { cat: 'Behavioral', q: 'Describe a time you mentored or trained a less experienced teammate so they could handle complex work independently.' },
      { cat: 'Behavioral', q: 'Walk me through a major process, system, or quality upgrade you led from diagnosis to measurable results.' },
      { cat: 'Situational', q: 'How do you diagnose the root cause of a chronic issue when two departments blame each other?' },
      { cat: 'Behavioral', q: 'Tell me about a time you had to say no to a request in order to protect quality, compliance, or schedule.' },
      { cat: 'Behavioral', q: 'Describe a time an approach you championed did not work as planned. How did you pivot?' }
    ],
    manager: [
      { cat: 'Leadership', q: 'Tell me about a time you had to coach an underperforming team member while keeping the rest of the team on schedule.' },
      { cat: 'Leadership', q: 'Describe how you balance hitting production, budget, or service targets with maintaining safety and morale.' },
      { cat: 'Leadership', q: 'Walk me through a conflict between two strong performers on your team and how you resolved it fairly.' },
      { cat: 'Situational', q: 'If you inherit a team with inconsistent standards and high rework, what are your first 30 days focused on?' },
      { cat: 'Leadership', q: 'Tell me about a time you had to communicate an unpopular policy or budget change to your team.' },
      { cat: 'Leadership', q: 'Give an example of how you used data or regular check-ins to spot a schedule or quality risk early.' }
    ]
  };

  var INTERVIEWER_QUESTIONS = [
    'What does a strong first 90 days look like for someone stepping into this role?',
    'What is the biggest bottleneck or recurring challenge the team is trying to solve right now?',
    'How is day-to-day performance measured, and how often do team members get feedback?',
    'What separates someone who is simply good in this role from someone who truly excels here?',
    'Which tools, standards, or cross-team handoffs matter most in the first month?',
    'What do people who stay on this team long-term enjoy most about working here?'
  ];

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function lowerFirst(s) {
    s = lowerPhrase(s);
    return s;
  }

  var IRREG_PLURAL = { men: 'man', women: 'woman', people: 'person', children: 'child', clergy: 'member of the clergy' };
  function singularWord(w) {
    var lw = w.toLowerCase();
    if (IRREG_PLURAL[lw]) return IRREG_PLURAL[lw];
    if (/men$/.test(lw) && lw.length > 4) return w.slice(0, -3) + 'man';
    if (/women$/.test(lw) && lw.length > 6) return w.slice(0, -5) + 'woman';
    if (/ies$/.test(lw) && lw.length > 4) return w.slice(0, -3) + 'y';
    if (/(ches|shes|sses|xes|zzes)$/.test(lw)) return w.slice(0, -2);
    if (/s$/.test(lw) && !/(ss|us|is)$/.test(lw)) return w.slice(0, -1);
    return w;
  }
  function singularSegment(seg) {
    var parts = seg.split(/(\s+and\s+|\s+or\s+)/i);
    return parts.map(function (part) {
      if (/^\s+(and|or)\s+$/i.test(part)) return ' or ';
      var lead = (part.match(/^\s*/) || [''])[0];
      var trail = (part.match(/\s*$/) || [''])[0];
      var core = part.trim().replace(/^(and|or)\s+/i, '');
      if (!core) return part;
      var words = core.split(/\s+/);
      var idx = words.length - 1;
      var ofIdx = words.map(function (x) { return x.toLowerCase(); }).indexOf('of');
      if (ofIdx > 0) idx = ofIdx - 1;
      var slash = words[idx].split('/');
      slash[slash.length - 1] = singularWord(slash[slash.length - 1]);
      words[idx] = slash.join('/');
      return lead + words.join(' ') + trail;
    }).join('');
  }
  function singularTitle(t) {
    t = String(t || '').trim();
    if (!t) return '';
    var segs = t.split(/,\s*/);
    var out = segs.map(singularSegment);
    if (out.length === 1) return out[0];
    var last = out[out.length - 1];
    if (/^or\s/i.test(last)) return out.slice(0, -1).join(', ') + ', ' + last;
    return out.slice(0, -1).join(', ') + ' or ' + last;
  }
  function articleFor(name) {
    var n = String(name || '').trim();
    if (/^(uni|use|usu|uti|eu|ewe|one\b|ubiq)/i.test(n)) return 'a';
    if (/^(hour|honest|honor|heir)/i.test(n)) return 'an';
    return /^[aeiou]/i.test(n) ? 'an' : 'a';
  }
  function roleAsPhrase(occ) {
    var name = singularTitle(occ && occ.t);
    return articleFor(name) + ' ' + name;
  }
  function lowerPhrase(s) {
    return String(s || '').replace(/[A-Za-z][A-Za-z'\/-]*/g, function (w) {
      if (w.length >= 2 && w === w.toUpperCase() && !/^(AND|OR|OF|THE|TO)$/.test(w)) return w; // keep acronyms like HVAC
      return w.toLowerCase();
    });
  }

  /* App State */
  var indexData = null;
  var clusterCache = {};
  var activeClusterId = 'construction';
  var selectedOcc = null;
  var session = {
    roleCode: null,
    roleTitle: '',
    questions: [],
    currentIndex: 0,
    answers: []
  };
  var timerState = { totalSec: 120, leftSec: 120, running: false, interval: null, startedAt: null };
  var recognition = null;
  var micActive = false;
  var camStream = null;
  var mediaRecorder = null;
  var recChunks = [];
  var recActive = false;
  var recUrl = null;
  var recordedWithVideo = false;
  var recordingReady = false;

  var persisted = loadState();
  var isPro = localStorage.getItem(PRO_KEY) === '1';

  /* ---------- Stored-data validation, multi-tab merge ---------- */
  function isHistoryEntry(h) {
    return !!h && typeof h === 'object' && !Array.isArray(h) &&
      typeof h.question === 'string' && typeof h.answer === 'string' &&
      typeof h.starScore === 'number' && isFinite(h.starScore);
  }
  function isFavorite(f) {
    return !!f && typeof f === 'object' && !Array.isArray(f) && typeof f.q === 'string';
  }
  function favKey(f) { return String(f.roleCode || '') + '\u0001' + f.q; }
  function histId(h, i) {
    if (h.id) return String(h.id);
    h.id = 'h-legacy-' + String(h.date || '') + '-' + i + '-' + String(h.question || '').length;
    return h.id;
  }
  function strList(a) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; }

  function normalizeState(parsed) {
    parsed = (parsed && typeof parsed === 'object') ? parsed : {};
    var hist = Array.isArray(parsed.history) ? parsed.history.filter(isHistoryEntry) : [];
    hist.forEach(function (h, i) { histId(h, i); });
    var favs = Array.isArray(parsed.favorites) ? parsed.favorites.filter(isFavorite) : [];
    return {
      freeRoleCode: typeof parsed.freeRoleCode === 'string' ? parsed.freeRoleCode : null,
      freeRoleTitle: typeof parsed.freeRoleTitle === 'string' ? parsed.freeRoleTitle : '',
      history: hist,
      favorites: favs,
      backupDismissed: !!parsed.backupDismissed,
      deletedHistory: strList(parsed.deletedHistory),
      deletedFavs: strList(parsed.deletedFavs),
      clearedAt: typeof parsed.clearedAt === 'string' ? parsed.clearedAt : ''
    };
  }

  function readDiskState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) return normalizeState(JSON.parse(raw));
    } catch (e) {}
    return normalizeState(null);
  }

  function loadState() { return readDiskState(); }

  function uniq(list) {
    var seen = {}, out = [];
    list.forEach(function (x) { if (!seen[x]) { seen[x] = 1; out.push(x); } });
    return out.slice(-1000);
  }

  /* Merge another copy (from disk or another tab) into local. Union by id, minus deletions. */
  function mergeStates(local, other) {
    var delH = uniq((local.deletedHistory || []).concat(other.deletedHistory || []));
    var delF = uniq((local.deletedFavs || []).concat(other.deletedFavs || []));
    var clearedAt = (local.clearedAt || '') > (other.clearedAt || '') ? local.clearedAt : (other.clearedAt || '');
    var delHSet = {}; delH.forEach(function (x) { delHSet[x] = 1; });
    var delFSet = {}; delF.forEach(function (x) { delFSet[x] = 1; });
    var seen = {}, hist = [];
    local.history.concat(other.history).forEach(function (h) {
      var id = String(h.id);
      if (seen[id] || delHSet[id]) return;
      if (clearedAt && String(h.date || '') <= clearedAt) return;
      seen[id] = 1;
      hist.push(h);
    });
    hist.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    var seenF = {}, favs = [];
    local.favorites.concat(other.favorites).forEach(function (f) {
      var k = favKey(f);
      if (seenF[k] || delFSet[k]) return;
      seenF[k] = 1;
      favs.push(f);
    });
    return {
      freeRoleCode: local.freeRoleCode || other.freeRoleCode || null,
      freeRoleTitle: local.freeRoleCode ? local.freeRoleTitle : (other.freeRoleTitle || ''),
      history: hist,
      favorites: favs,
      backupDismissed: !!(local.backupDismissed || other.backupDismissed),
      deletedHistory: delH,
      deletedFavs: delF,
      clearedAt: clearedAt
    };
  }

  function saveState() {
    try {
      // Re-read storage first so another open tab's newer answers and favorites are not overwritten.
      persisted = mergeStates(persisted, readDiskState());
      localStorage.setItem(STORE_KEY, JSON.stringify(persisted));
    } catch (e) {}
    updateBackupReminder();
  }

  function showSyncNotice(msg) {
    var el = $('sync-notice');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showSyncNotice._t);
    showSyncNotice._t = setTimeout(function () { el.classList.add('hidden'); }, 9000);
  }

  function onStorageEvent(e) {
    if (!e || e.key !== STORE_KEY) return;
    var before = persisted.history.length + '|' + persisted.favorites.length;
    persisted = mergeStates(persisted, readDiskState());
    var after = persisted.history.length + '|' + persisted.favorites.length;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(persisted)); } catch (err) {}
    renderHistoryTab();
    updateFreeRoleNotice();
    var qObj = session.questions[session.currentIndex];
    if (qObj) updateFavButton(qObj);
    showSyncNotice('Your saved answers or favorites were changed in another SharpAnswer tab. Both tabs have been merged' + (before !== after ? ' and this view was updated.' : '.'));
  }

  /* SHA-256 Helper */
  async function sha256Hex(str) {
    var data = new TextEncoder().encode(str.trim().toUpperCase());
    var buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  async function tryUnlockCode(rawCode, fromUrl) {
    var code = String(rawCode || '').trim().toUpperCase();
    if (!code) return false;
    var hash = await sha256Hex(code);
    if (HASHES.indexOf(hash) !== -1) {
      isPro = true;
      localStorage.setItem(PRO_KEY, '1');
      localStorage.setItem(PRO_CODE_KEY, code);
      applyProUI(true);
      showUnlockBanner(code);
      if (!fromUrl) {
        var st = $('unlock-status');
        if (st) { st.textContent = 'SharpAnswer Pro unlocked! All Pro features are now active.'; st.className = 'status-msg ok'; }
        setTimeout(function () { closeModal('modal-pro'); }, 900);
      }
      return true;
    }
    if (!fromUrl) {
      var stErr = $('unlock-status');
      if (stErr) { stErr.textContent = 'Invalid unlock code. Check the code from your receipt or email ' + SUPPORT_EMAIL + '.'; stErr.className = 'status-msg err'; }
    }
    return false;
  }

  function showUnlockBanner(code) {
    var banner = $('pro-unlock-banner');
    var codeEl = $('banner-code-display');
    if (!banner || !codeEl) return;
    codeEl.textContent = code || localStorage.getItem(PRO_CODE_KEY) || 'PRO-ACTIVE';
    banner.classList.remove('hidden');
  }

  function applyProUI(refreshViews) {
    var pill = $('pro-status-pill');
    var btnOpen = $('btn-open-pro');
    if (isPro) {
      if (pill) pill.classList.remove('hidden');
      if (btnOpen) btnOpen.classList.add('hidden');
      var heroBuy = $('btn-hero-pro');
      if (heroBuy) heroBuy.classList.add('hidden');
      document.querySelectorAll('[data-pro-badge]').forEach(function (el) { el.classList.add('hidden'); });
      var recBtn = $('btn-record');
      if (recBtn && !recActive) recBtn.textContent = '⏺ Local Record';
    } else {
      if (pill) pill.classList.add('hidden');
      if (btnOpen) btnOpen.classList.remove('hidden');
      var heroBuyOff = $('btn-hero-pro');
      if (heroBuyOff) heroBuyOff.classList.remove('hidden');
      document.querySelectorAll('[data-pro-badge]').forEach(function (el) { el.classList.remove('hidden'); });
    }
    updateFreeRoleNotice();
    if (refreshViews) {
      renderHistoryTab();
      renderPrepSheet();
    }
  }

  function updateFreeRoleNotice() {
    var el = $('free-role-notice');
    if (!el) return;
    if (!isPro && persisted.freeRoleCode) {
      el.innerHTML = '<strong>Free tier role:</strong> You have practiced <strong>' + esc(persisted.freeRoleTitle) + '</strong> (1 of 1 free role). Unlock Pro ($19 one-time) to practice across all 923 occupations.';
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  function updateBackupReminder() {
    var el = $('backup-reminder-banner');
    if (!el) return;
    if (persisted.history.length >= 2 && !persisted.backupDismissed) {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  /* Data Loading */
  async function loadIndex() {
    var resp = await fetch('data/index.json');
    if (!resp.ok) throw new Error('Could not load O*NET index');
    indexData = await resp.json();
    if ($('stat-occ')) $('stat-occ').textContent = String(indexData.occupationCount);
    if ($('stat-prompts')) {
      var total = (indexData.taskCount || 0) + (indexData.knowledgeCount || 0) + (indexData.activityCount || 0);
      $('stat-prompts').textContent = total.toLocaleString();
    }
    renderClusters();
    await selectCluster(activeClusterId);
    // Default role: Registered Nurses or Electricians if present
    var defItem = indexData.items.find(function (x) { return x.c === '47-2111.00'; }) || indexData.items[0];
    if (defItem) await selectOccupation(defItem.c, defItem.g);
  }

  async function loadCluster(clusterId) {
    if (clusterCache[clusterId]) return clusterCache[clusterId];
    var resp = await fetch('data/clusters/' + encodeURIComponent(clusterId) + '.json');
    if (!resp.ok) throw new Error('Could not load cluster ' + clusterId);
    var data = await resp.json();
    clusterCache[clusterId] = data;
    return data;
  }

  function renderClusters() {
    var wrap = $('cluster-pills');
    if (!wrap || !indexData) return;
    wrap.innerHTML = indexData.clusters.map(function (cl) {
      return '<button type="button" class="cluster-pill' + (cl.id === activeClusterId ? ' active' : '') + '" data-cluster="' + esc(cl.id) + '">' + esc(cl.name) + ' (' + cl.count + ')</button>';
    }).join('');
    wrap.querySelectorAll('.cluster-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectCluster(btn.getAttribute('data-cluster'));
      });
    });
  }

  async function selectCluster(clusterId) {
    activeClusterId = clusterId;
    renderClusters();
    var listEl = $('cluster-role-list');
    if (!listEl || !indexData) return;
    var items = indexData.items.filter(function (x) { return x.g === clusterId; });
    listEl.innerHTML = items.map(function (it) {
      var sel = selectedOcc && selectedOcc.c === it.c ? ' selected' : '';
      return '<button type="button" class="role-chip' + sel + '" data-code="' + esc(it.c) + '" data-cluster="' + esc(it.g) + '"><strong>' + esc(it.t) + '</strong><span>' + esc(it.c) + ' · Zone ' + it.z + '</span></button>';
    }).join('');
    listEl.querySelectorAll('.role-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectOccupation(btn.getAttribute('data-code'), btn.getAttribute('data-cluster'));
      });
    });
  }

  async function selectOccupation(code, clusterId) {
    var cl = await loadCluster(clusterId);
    var occ = cl[code];
    if (!occ) return;
    selectedOcc = occ;
    selectedOcc.g = clusterId;

    $('prev-code').textContent = 'O*NET-SOC ' + occ.c;
    $('prev-title').textContent = occ.t;
    $('prev-zone').textContent = JOB_ZONES[occ.z] || ('Job Zone ' + occ.z);
    $('prev-desc').textContent = occ.d || '';

    $('prev-skills').innerHTML = (occ.skills || []).map(function (s) {
      return '<span class="tag tag-teal">' + esc(s) + '</span>';
    }).join('') || '<span class="tag">General workplace skills</span>';

    $('prev-know').innerHTML = (occ.know || []).map(function (k) {
      return '<span class="tag">' + esc(k) + '</span>';
    }).join('') || '<span class="tag">Applied domain knowledge</span>';

    $('prev-tasks').innerHTML = (occ.tasks || []).slice(0, 4).map(function (t) {
      return '<li>' + esc(t) + '.</li>';
    }).join('') || '<li>Core role responsibilities from O*NET® 31.1.</li>';

    document.querySelectorAll('.role-chip').forEach(function (el) {
      el.classList.toggle('selected', el.getAttribute('data-code') === code);
    });

    if (isPro) renderPrepSheet();
  }

  /* Search & Autocomplete (aliases, typo tolerance, keyboard support) */
  var SEARCH_ALIASES = {
    rn: ['Registered Nurses'], cna: ['Nursing Assistants'], lpn: ['Licensed Practical and Licensed Vocational Nurses'], lvn: ['Licensed Practical and Licensed Vocational Nurses'],
    np: ['Nurse Practitioners'], crna: ['Nurse Anesthetists'], emt: ['Emergency Medical Technicians'], paramedic: ['Emergency Medical Technicians'],
    hvac: ['Heating, Air Conditioning, and Refrigeration Mechanics and Installers'], 'hvac tech': ['Heating, Air Conditioning, and Refrigeration Mechanics and Installers'],
    cdl: ['Heavy and Tractor-Trailer Truck Drivers'], trucker: ['Heavy and Tractor-Trailer Truck Drivers'], 'truck driver': ['Heavy and Tractor-Trailer Truck Drivers', 'Light Truck Drivers'],
    'maint tech': ['Maintenance and Repair Workers, General'], 'maintenance tech': ['Maintenance and Repair Workers, General'], 'maintenance technician': ['Maintenance and Repair Workers, General'], maintenance: ['Maintenance and Repair Workers, General', 'Industrial Machinery Mechanics'],
    electrician: ['Electricians'], hr: ['Human Resources Specialists', 'Human Resources Managers'], 'human resources': ['Human Resources Specialists', 'Human Resources Managers'],
    swe: ['Software Developers'], 'software engineer': ['Software Developers'], developer: ['Software Developers'], programmer: ['Software Developers'],
    it: ['Computer User Support Specialists', 'Computer Network Support Specialists'], 'help desk': ['Computer User Support Specialists'], 'it support': ['Computer User Support Specialists'],
    pm: ['Project Management Specialists'], 'project manager': ['Project Management Specialists'], ceo: ['Chief Executives'], cfo: ['Treasurers and Controllers', 'Financial Managers'],
    cpa: ['Accountants and Auditors'], accountant: ['Accountants and Auditors'], qa: ['Inspectors, Testers, Sorters, Samplers, and Weighers', 'Quality Control Analysts'],
    cnc: ['Computer Numerically Controlled Tool Operators', 'Computer Numerically Controlled Tool Programmers'], machinist: ['Machinists'],
    millwright: ['Millwrights'], welder: ['Welders, Cutters, Solderers, and Brazers'], plumber: ['Plumbers, Pipefitters, and Steamfitters'],
    carpenter: ['Carpenters'], 'forklift driver': ['Industrial Truck and Tractor Operators'], 'forklift operator': ['Industrial Truck and Tractor Operators'], forklift: ['Industrial Truck and Tractor Operators'],
    janitor: ['Janitors and Cleaners, Except Maids and Housekeeping Cleaners'], custodian: ['Janitors and Cleaners, Except Maids and Housekeeping Cleaners'],
    'nurse aide': ['Nursing Assistants'], 'nursing assistant': ['Nursing Assistants'], caregiver: ['Home Health and Personal Care Aides', 'Nursing Assistants'],
    icu: ['Critical Care Nurses', 'Registered Nurses'], er: ['Emergency Medicine Physicians', 'Registered Nurses'], 'registered nurse': ['Registered Nurses'], nurse: ['Registered Nurses'],
    teacher: ['Elementary School Teachers, Except Special Education', 'Secondary School Teachers, Except Special and Career/Technical Education'],
    cashier: ['Cashiers'], barista: ['Fast Food and Counter Workers', 'Bartenders'], server: ['Waiters and Waitresses'], waiter: ['Waiters and Waitresses'], waitress: ['Waiters and Waitresses'],
    cook: ['Cooks, Restaurant'], chef: ['Chefs and Head Cooks'], mechanic: ['Automotive Service Technicians and Mechanics', 'Industrial Machinery Mechanics'],
    'auto mechanic': ['Automotive Service Technicians and Mechanics'], superintendent: ['Construction Managers', 'First-Line Supervisors of Construction Trades and Extraction Workers'],
    'data scientist': ['Data Scientists'], pilot: ['Airline Pilots, Copilots, and Flight Engineers', 'Commercial Pilots'], police: ['Police and Sheriff\'s Patrol Officers'], 'police officer': ['Police and Sheriff\'s Patrol Officers'],
    firefighter: ['Firefighters'], security: ['Security Guards'], 'security guard': ['Security Guards'], 'dental assistant': ['Dental Assistants'], pharmacist: ['Pharmacists'], 'pharmacy tech': ['Pharmacy Technicians'],
    'medical assistant': ['Medical Assistants'], 'office manager': ['First-Line Supervisors of Office and Administrative Support Workers'], receptionist: ['Receptionists and Information Clerks'],
    'software developer': ['Software Developers'], 'web developer': ['Web Developers'], 'delivery driver': ['Light Truck Drivers', 'Driver/Sales Workers'], 'bus driver': ['Bus Drivers, School', 'Bus Drivers, Transit and Intercity'],
    'warehouse worker': ['Laborers and Freight, Stock, and Material Movers, Hand', 'Stockers and Order Fillers'], 'line cook': ['Cooks, Restaurant'], 'sales rep': ['Sales Representatives, Wholesale and Manufacturing, Except Technical and Scientific Products'],
    'real estate agent': ['Real Estate Sales Agents'], realtor: ['Real Estate Brokers', 'Real Estate Sales Agents'], lawyer: ['Lawyers'], attorney: ['Lawyers'], paralegal: ['Paralegals and Legal Assistants']
  };
  var SENIORITY = /^(sr|jr|senior|junior|lead|principal|chief|head|staff|i|ii|iii|iv|v|1|2|3|entry|level|intern|assistant)$/;
  function normQuery(q) {
    return String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9/' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur[0] = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev[j - 2] + 1);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[b.length];
  }
  function itemWords(it) {
    return normQuery(it.t + ' ' + (it.a || '').replace(/\|/g, ' ')).split(' ').filter(Boolean);
  }
  function aliasTargets(q) {
    var titles = SEARCH_ALIASES[q];
    if (!titles) return [];
    var out = [];
    titles.forEach(function (t) {
      var hit = indexData.items.find(function (it) { return it.t.toLowerCase() === t.toLowerCase(); });
      if (hit && out.indexOf(hit) === -1) out.push(hit);
    });
    return out;
  }
  function scoreItems(lq, opts) {
    var wantsPostsec = /postsecondary|professor|college|university/.test(lq);
    var parts = lq.split(' ').filter(Boolean);
    var short = lq.length <= 3;
    var wordRe = new RegExp('(^|[^a-z0-9])' + lq.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + '(?=$|[^a-z0-9])');
    return indexData.items.map(function (it) {
      var lt = normQuery(it.t);
      var la = normQuery((it.a || '').replace(/\|/g, ' | '));
      var lc = it.c.toLowerCase();
      var score = 0;
      if (short) {
        if (lt === lq || lt === lq + 's') score = 120;
        else if (wordRe.test(lt)) score = 80;
        else if (la.split(' | ').some(function (x) { return wordRe.test(x); })) score = 60;
        else if (lc.indexOf(lq) === 0 && /\d/.test(lq)) score = 110;
      } else {
        if (lt === lq || lt === lq + 's' || lt === lq + 'es') score = 120;
        else if (lc.indexOf(lq) === 0 && /\d/.test(lq)) score = 110;
        else if (lt.indexOf(lq) === 0) score = 95;
        else if (la.split(' | ').some(function (x) { return x === lq || x === lq + 's' || singularTitle(x).toLowerCase() === lq; })) score = 88;
        else if (lt.indexOf(lq) !== -1) score = 70;
        else if (la.indexOf(lq) !== -1) score = 55;
        else if (parts.length > 1 && parts.every(function (p) { return lt.indexOf(p) !== -1 || la.indexOf(p) !== -1; })) score = 45;
      }
      if (score > 0) {
        if (!wantsPostsec && lt.indexOf('postsecondary') !== -1) score -= 18;
        score += Math.max(0, 12 - Math.floor(lt.length / 8));
      }
      return { it: it, score: score };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || a.it.t.localeCompare(b.it.t); });
  }
  function fuzzyItems(tokens) {
    var scored = [];
    indexData.items.forEach(function (it) {
      var words = itemWords(it);
      var titleWords = normQuery(it.t).split(' ').filter(Boolean);
      var total = 0, ok = true, titleHit = false;
      tokens.forEach(function (tk) {
        if (tk.length < 4) { if (words.indexOf(tk) === -1) ok = false; return; }
        var best = 9;
        for (var i = 0; i < words.length; i++) {
          var w = words[i];
          if (w.length < 3) continue;
          var d = editDistance(tk, w);
          if (d > 0 && tk.length >= 6 && w.length > tk.length && editDistance(tk, w.slice(0, tk.length)) <= 1) d = 1;
          // A typo that matches a word in the role title itself ranks above a match only in an alternate title.
          if (d < best || (d === best && titleWords.some(function (tw) { return tw === w || singularWord(tw) === w || tw === singularWord(w); }) && !titleHit)) {
            best = d;
            titleHit = titleWords.some(function (tw) { return tw === w || singularWord(tw) === w || tw === singularWord(w); });
          }
        }
        if (titleHit) total -= 0.5;
        var allow = tk.length >= 8 ? 2 : 1;
        if (best > allow) ok = false;
        total += best;
      });
      if (ok) scored.push({ it: it, score: 40 - total * 5 + Math.max(0, 6 - Math.floor(it.t.length / 16)) });
    });
    return scored.sort(function (a, b) { return b.score - a.score || a.it.t.localeCompare(b.it.t); });
  }
  /* Returns { hits: [...], note: '' | 'fuzzy' | 'closest' | 'none' } */
  function searchOccupationsEx(query) {
    if (!indexData) return { hits: [], note: 'none' };
    var lq = normQuery(query);
    if (!lq) return { hits: [], note: 'none' };
    var alias = aliasTargets(lq);
    var direct = scoreItems(lq).map(function (x) { return x.it; });
    var hits = alias.concat(direct.filter(function (it) { return alias.indexOf(it) === -1; }));
    if (hits.length) return { hits: hits.slice(0, 12), note: '' };

    // Drop seniority / level words and retry ("Sr. SWE II" -> "swe").
    var tokens = lq.split(' ').filter(function (t) { return t && !SENIORITY.test(t); });
    var stripped = tokens.join(' ');
    if (stripped && stripped !== lq) {
      alias = aliasTargets(stripped);
      direct = scoreItems(stripped).map(function (x) { return x.it; });
      hits = alias.concat(direct.filter(function (it) { return alias.indexOf(it) === -1; }));
      if (hits.length) return { hits: hits.slice(0, 12), note: '' };
    }
    // Alias on any token ("registered nurse icu" -> icu).
    var aliasTok = [];
    tokens.forEach(function (t) { aliasTargets(t).forEach(function (it) { if (aliasTok.indexOf(it) === -1) aliasTok.push(it); }); });

    // Multi-word: match any meaningful token, longest first.
    var meaningful = tokens.filter(function (t) { return t.length >= 3 && !STOP_SEARCH[t]; }).sort(function (a, b) { return b.length - a.length; });
    var partial = [];
    meaningful.forEach(function (t) {
      var sing = singularWord(t);
      [t, sing].forEach(function (v) {
        scoreItems(v).forEach(function (x) { if (partial.indexOf(x.it) === -1) partial.push(x.it); });
      });
    });
    hits = aliasTok.concat(partial.filter(function (it) { return aliasTok.indexOf(it) === -1; }));
    if (hits.length) return { hits: hits.slice(0, 12), note: 'closest' };

    // Typo tolerance.
    if (meaningful.length) {
      var fz = fuzzyItems(meaningful).map(function (x) { return x.it; });
      if (fz.length) return { hits: fz.slice(0, 12), note: 'fuzzy' };
    }
    // Nothing close: suggest a few popular roles.
    var popular = ['Registered Nurses', 'Electricians', 'Customer Service Representatives', 'Retail Salespersons', 'Heavy and Tractor-Trailer Truck Drivers'];
    var sug = [];
    popular.forEach(function (t) { var h = indexData.items.find(function (it) { return it.t === t; }); if (h) sug.push(h); });
    return { hits: sug, note: 'none' };
  }
  var STOP_SEARCH = { the: 1, and: 1, for: 1, with: 1, job: 1, jobs: 1, work: 1, worker: 1, position: 1, role: 1 };
  function searchOccupations(query) { return searchOccupationsEx(query).hits; }

  function setupSearch() {
    var input = $('role-search');
    var box = $('search-results');
    if (!input || !box) return;
    var activeIdx = -1;

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'search-results');
    box.setAttribute('role', 'listbox');

    function setExpanded(on) { input.setAttribute('aria-expanded', on ? 'true' : 'false'); if (!on) input.removeAttribute('aria-activedescendant'); }
    function closeBox() { box.classList.add('hidden'); setExpanded(false); activeIdx = -1; }

    function setActive(i) {
      var opts = box.querySelectorAll('.search-item');
      if (!opts.length) return;
      activeIdx = (i + opts.length) % opts.length;
      opts.forEach(function (o, k) {
        o.classList.toggle('active', k === activeIdx);
        o.setAttribute('aria-selected', k === activeIdx ? 'true' : 'false');
      });
      input.setAttribute('aria-activedescendant', opts[activeIdx].id);
      opts[activeIdx].scrollIntoView({ block: 'nearest' });
    }

    async function choose(btn) {
      var code = btn.getAttribute('data-code');
      var cl = btn.getAttribute('data-cluster');
      input.value = btn.querySelector('.search-item-title').textContent;
      closeBox();
      await selectCluster(cl);
      await selectOccupation(code, cl);
    }

    function renderResults(q) {
      activeIdx = -1;
      if (!q.trim()) { closeBox(); return; }
      var res = searchOccupationsEx(q);
      var hits = res.hits;
      var head = '';
      if (res.note === 'fuzzy') head = '<div class="search-note">No exact match. Did you mean:</div>';
      else if (res.note === 'closest') head = '<div class="search-note">No exact match for that full title. Closest roles:</div>';
      else if (res.note === 'none') head = '<div class="search-note">No matching occupation found. Try a broader term like "nurse", "electrician", or "manager". Popular roles:</div>';
      box.innerHTML = head + hits.map(function (it, i) {
        var altSnippet = it.a ? 'Also: ' + it.a.split(' | ').slice(0, 3).join(', ') : '';
        return '<button type="button" class="search-item" role="option" aria-selected="false" tabindex="-1" id="search-opt-' + i + '" data-code="' + esc(it.c) + '" data-cluster="' + esc(it.g) + '">' +
          '<span><span class="search-item-title">' + esc(it.t) + '</span>' +
          (altSnippet ? '<span class="search-item-meta">' + esc(altSnippet) + '</span>' : '') +
          '</span><span class="search-item-code mono">' + esc(it.c) + '</span></button>';
      }).join('');
      box.classList.remove('hidden');
      setExpanded(true);
      box.querySelectorAll('.search-item').forEach(function (btn) {
        btn.addEventListener('click', function () { choose(btn); });
      });
    }

    input.addEventListener('input', function () { renderResults(input.value); });
    input.addEventListener('focus', function () { if (input.value.trim()) renderResults(input.value); });
    input.addEventListener('keydown', function (e) {
      var open = !box.classList.contains('hidden');
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) renderResults(input.value); setActive(activeIdx + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (open) setActive(activeIdx - 1); }
      else if (e.key === 'Enter') {
        if (!open) return;
        var opts = box.querySelectorAll('.search-item');
        if (!opts.length) return;
        e.preventDefault();
        choose(opts[activeIdx >= 0 ? activeIdx : 0]);
      } else if (e.key === 'Escape') {
        if (open) { e.stopPropagation(); closeBox(); }
      }
    });
    document.addEventListener('click', function (e) {
      if (!input.contains(e.target) && !box.contains(e.target)) closeBox();
    });
  }

  /* Question Generation from O*NET 31.1 Data */
  function buildQuestionsForRole(occ, level, focus) {
    var taskQs = (occ.tasks || []).map(function (t, i) {
      var templates = [
        'Tell me about a time you had to ' + lowerPhrase(t) + '.',
        'Walk me through your step-by-step approach when you ' + lowerPhrase(t) + '. How do you verify accuracy and quality?',
        'Describe a challenging situation where you needed to ' + lowerPhrase(t) + ' under a tight deadline.'
      ];
      return {
        id: occ.c + '-task-' + i,
        cat: 'Core Task',
        q: templates[i % templates.length],
        source: 'O*NET® 31.1 Core Task for ' + occ.t,
        hintTask: t
      };
    });

    var knowQs = (occ.know || []).map(function (k, i) {
      return {
        id: occ.c + '-know-' + i,
        cat: 'Technical Knowledge',
        q: 'How do you apply your knowledge of ' + lowerPhrase(k) + ' in your work as ' + roleAsPhrase(occ) + '? Share a specific example where that knowledge solved a problem or prevented an error.',
        source: 'O*NET® 31.1 Knowledge Area (' + k + ')',
        hintTask: k
      };
    });

    var actQs = (occ.act || []).map(function (a, i) {
      return {
        id: occ.c + '-act-' + i,
        cat: 'Work Activity',
        q: 'Describe a situation that required ' + lowerPhrase(a) + '. What steps did you take and what was the outcome?',
        source: 'O*NET® 31.1 Work Activity (' + a + ')',
        hintTask: a
      };
    });

    var curated = (CURATED_QUESTIONS[level] || CURATED_QUESTIONS.mid).map(function (c, i) {
      return {
        id: 'curated-' + level + '-' + i,
        cat: c.cat,
        q: c.q,
        source: 'SharpAnswer Original Behavioral Bank (' + level.toUpperCase() + ')',
        hintTask: (occ.skills && occ.skills[0]) || occ.t
      };
    });

    var pool = [];
    if (focus === 'tasks') pool = taskQs.concat(curated, knowQs, actQs);
    else if (focus === 'knowledge') pool = knowQs.concat(taskQs, actQs, curated);
    else if (focus === 'situational') pool = actQs.concat(curated, taskQs, knowQs);
    else {
      // Balanced interleave
      var maxLen = Math.max(taskQs.length, knowQs.length, actQs.length, curated.length);
      for (var i = 0; i < maxLen; i++) {
        if (taskQs[i]) pool.push(taskQs[i]);
        if (knowQs[i]) pool.push(knowQs[i]);
        if (curated[i]) pool.push(curated[i]);
        if (actQs[i]) pool.push(actQs[i]);
      }
    }
    return pool;
  }

  /* Start Mock Session */
  function startSession(customQuestion) {
    if (!selectedOcc) return;
    // Enforce Free 1-role limit
    if (!isPro && persisted.freeRoleCode && persisted.freeRoleCode !== selectedOcc.c) {
      openModal('modal-pro');
      var st = $('unlock-status');
      if (st) {
        st.textContent = 'Free tier includes 1 role (' + persisted.freeRoleTitle + '). Unlock Pro ($19 one-time) to practice unlimited roles.';
        st.className = 'status-msg err';
      }
      return;
    }
    if (!isPro && !persisted.freeRoleCode) {
      persisted.freeRoleCode = selectedOcc.c;
      persisted.freeRoleTitle = selectedOcc.t;
      saveState();
      updateFreeRoleNotice();
    }

    var level = $('exp-level').value || 'mid';
    var focus = $('q-focus').value || 'balanced';
    var qs = buildQuestionsForRole(selectedOcc, level, focus);
    if (customQuestion) {
      qs = [customQuestion].concat(qs.filter(function (x) { return x.q !== customQuestion.q; }));
    }

    session = {
      roleCode: selectedOcc.c,
      roleTitle: selectedOcc.t,
      questions: qs,
      currentIndex: 0,
      answers: []
    };

    switchTab('practice');
    scrollToQuestionPending = true;
    renderCurrentQuestion();
  }

  function renderCurrentQuestion() {
    var totalAllowed = isPro ? session.questions.length : Math.min(FREE_Q_LIMIT, session.questions.length);
    var qObj = session.questions[session.currentIndex];
    if (!qObj) return;

    $('stage-role-name').textContent = session.roleTitle + ' (' + session.roleCode + ')';
    $('stage-q-counter').textContent = isPro
      ? ('Question ' + (session.currentIndex + 1) + ' of ' + session.questions.length + ' (Unlimited Pro)')
      : ('Question ' + (session.currentIndex + 1) + ' of ' + totalAllowed + ' (Free Tier)');

    var pct = Math.min(100, Math.round(((session.currentIndex + 1) / Math.max(1, totalAllowed)) * 100));
    $('stage-progress').style.width = pct + '%';

    $('q-category').textContent = qObj.cat;
    $('q-text').textContent = qObj.q;
    $('q-source').textContent = qObj.source;
    $('answer-input').value = '';
    $('live-word-count').textContent = '0 words';
    $('feedback-card').classList.add('hidden');
    $('free-limit-gate').classList.add('hidden');
    $('local-recording-playback').classList.add('hidden');
    recordingReady = false;

    updateFavButton(qObj);
    resetTimer();
    resetFollowups();
    if (scrollToQuestionPending) {
      scrollToQuestionPending = false;
      scrollQuestionIntoView();
    }
  }

  var scrollToQuestionPending = false;
  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function scrollQuestionIntoView() {
    var q = $('q-text');
    if (!q) return;
    var header = document.querySelector('.sa-header');
    var hh = header ? header.getBoundingClientRect().height : 0;
    var box = q.closest('.q-box') || q;
    var top = box.getBoundingClientRect().top + window.pageYOffset - hh - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    try { q.setAttribute('tabindex', '-1'); q.focus({ preventScroll: true }); } catch (e) {}
  }

  function updateFavButton(qObj) {
    var btn = $('btn-fav-q');
    if (!btn || !qObj) return;
    var isFav = persisted.favorites.some(function (f) { return f.q === qObj.q && f.roleCode === session.roleCode; });
    btn.textContent = isFav ? '★ Saved' : '☆ Save Question';
  }

  /* Timer */
  function formatSec(s) {
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function announceTimer(msg) {
    var el = $('timer-live');
    if (el) el.textContent = msg;
  }

  function resetTimer() {
    clearInterval(timerState.interval);
    var sec = parseInt($('timer-sec').value, 10) || 0;
    timerState = { totalSec: sec, leftSec: sec, running: false, interval: null, startedAt: null, deadline: 0, warned: false };
    $('timer-text').textContent = sec > 0 ? formatSec(sec) : 'No limit';
    $('btn-timer-toggle').textContent = 'Start';
    $('timer-display').classList.remove('warn');
    announceTimer('');
  }

  function tickTimer() {
    // Deadline-based so throttled background tabs do not drift.
    var left = Math.max(0, Math.ceil((timerState.deadline - Date.now()) / 1000));
    if (left !== timerState.leftSec) {
      timerState.leftSec = left;
      $('timer-text').textContent = formatSec(left);
    }
    if (left <= 15 && left > 0) {
      $('timer-display').classList.add('warn');
      if (!timerState.warned && left <= 15) { timerState.warned = true; announceTimer('15 seconds left.'); }
    }
    if (left === 0) {
      clearInterval(timerState.interval);
      timerState.running = false;
      $('btn-timer-toggle').textContent = 'Time up';
      $('timer-display').classList.add('warn');
      announceTimer('Time is up.');
    }
  }

  function toggleTimer() {
    if (timerState.totalSec === 0) return;
    if (timerState.running) {
      tickTimer();
      clearInterval(timerState.interval);
      timerState.running = false;
      if (timerState.leftSec > 0) $('btn-timer-toggle').textContent = 'Resume';
    } else {
      if (timerState.leftSec <= 0) return;
      timerState.running = true;
      if (!timerState.startedAt) timerState.startedAt = Date.now();
      timerState.deadline = Date.now() + timerState.leftSec * 1000;
      $('btn-timer-toggle').textContent = 'Pause';
      timerState.interval = setInterval(tickTimer, 250);
    }
  }

  /* On-Device Practice Feedback Engine (Transparent Heuristics) */
  var STOP = {};
  ('a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those i me my we our you your they them their he she his her '
   + 'do does did done have has had having will would can could should shall may might must not no yes so than then there here what which who whom whose when where why how all any some each every '
   + 'about into over under after before again once also just very more most other such only own same too up down out off through during while because until both few many much '
   + 'tell describe walk time had needed need got get make made use used using work working job role').split(/\s+/).forEach(function (w) { STOP[w] = 1; });

  function stemWord(w) {
    w = String(w || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (w.length > 5 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3);
    else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 4 && /(ches|shes|xes|sses)$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /s$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
    if (w.length > 3 && /([^aeiou])\1$/.test(w)) w = w.slice(0, -1); // shimm -> shim
    if (w.length > 3 && /e$/.test(w)) w = w.slice(0, -1);
    return w;
  }
  function contentStems(text) {
    var out = {};
    String(text || '').toLowerCase().split(/[^a-z0-9']+/).forEach(function (w) {
      w = w.replace(/'s$/, '');
      if (w.length < 3 || STOP[w]) return;
      var s = stemWord(w);
      if (s.length >= 3) out[s] = 1;
    });
    return out;
  }

  var IRREGULAR_PAST = 'made|took|ran|built|led|wrote|spoke|taught|found|kept|brought|chose|set|put|met|sent|won|began|did|got|gave|went|saw|knew|thought|told|held|left|paid|sold|stood|drove|broke|drew|fell|felt|grew|heard|hid|laid|lost|meant|rose|shook|shot|shut|sat|spent|threw|caught|fed|fought|flew|forgot|hung|rode|rang|slid|spun|split|spread|struck|swept|swung|cut|read|quit|beat|bent|dealt|lent|sped|stuck|swore|understood|withdrew|overcame|foresaw|rebuilt|rewrote|retook|undertook|oversaw';
  var NOT_PAST_ED = { need: 1, hundred: 1, red: 1, bed: 1, fed0: 1, speed: 1, breed: 1, seed: 1, deed: 1, weed: 1, indeed: 1, hundred0: 1, shed: 1, wed: 1, ted: 1, ed: 1, naked: 1, wicked: 1, sacred: 1, hundred1: 1, used: 0 };
  function isPastVerb(w) {
    w = String(w || '').toLowerCase();
    if (new RegExp('^(?:' + IRREGULAR_PAST + ')$').test(w)) return true;
    if (w.length >= 4 && /ed$/.test(w) && !NOT_PAST_ED[w]) return true;
    return false;
  }
  var ADVERBS_OK = /^(?:also|then|personally|quickly|carefully|finally|first|immediately|later|already|just|even|actually|slowly|safely|successfully|manually|directly|eventually|subsequently|next|again|once|only|still|therefore|thus|soon|thoroughly|properly|separately|individually)$/;

  /* Count first-person past-tense actions, including coordinated verbs ("I shimmed it, tightened the mounts, and retrained the crew"). */
  function countIActions(text) {
    var sentences = String(text || '').split(/(?<=[.!?])\s+|\n+/);
    var count = 0;
    sentences.forEach(function (sent) {
      var clauses = sent.split(/,|;|\b(?:and|but|so|then)\b/i);
      var active = false;
      clauses.forEach(function (cl) {
        var toks = cl.toLowerCase().replace(/[^a-z'\s]/g, ' ').split(/\s+/).filter(Boolean);
        if (!toks.length) return;
        var iPos = -1;
        for (var i = 0; i < toks.length; i++) {
          if (toks[i] === 'i' || toks[i] === "i'm" || toks[i] === "i've" || toks[i] === "i'd") { iPos = i; break; }
        }
        if (iPos !== -1) {
          var found = false;
          for (var j = iPos + 1; j < Math.min(toks.length, iPos + 5); j++) {
            if (isPastVerb(toks[j])) { found = true; break; }
            if (!(ADVERBS_OK.test(toks[j]) || toks[j] === 'have' || toks[j] === 'had' || toks[j] === 'not')) break;
          }
          if (found) { count++; active = true; } else { active = false; }
          return;
        }
        if (/^(?:we|they|he|she|it|you|there)$/.test(toks[0])) { active = false; return; }
        if (active) {
          var k = 0;
          while (k < toks.length && ADVERBS_OK.test(toks[k])) k++;
          if (k < toks.length && isPastVerb(toks[k])) count++;
          else active = false;
        }
      });
    });
    return count;
  }

  var NUM_WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|hundred|thousand|half|twice|double|triple|dozen';
  function hasResult(text) {
    var t = String(text || '');
    var pats = [
      /\b(?:as a result|the result was|results? were|resulted in|in the end|consequently|because of (?:this|that)|thanks to (?:this|that)|which (?:meant|led to)|so that we|this led to)\b/i,
      /\b(?:dropped|fell|decreased|declined|rose|increased|grew|improved|reduced|saved|cut|lowered|raised|eliminated|prevented|avoided|resolved|restored|recovered)\b[^.]{0,60}\b(?:from|to|by|down|up|percent|%)\b/i,
      /\bfrom\s+(?:about\s+|around\s+|roughly\s+)?(?:\d[\d,.]*|NUMWORDS)\b[^.]{0,40}\bto\s+(?:about\s+|around\s+)?(?:\d[\d,.]*|NUMWORDS|zero|none)\b/i,
      /\b(?:\d[\d,.]*|NUMWORDS)\s*(?:%|percent|hours?|hrs?|minutes?|mins?|days?|weeks?|months?|dollars|units|defects|errors|failures|complaints|incidents|jams|leaks|calls|orders|pallets|parts)\b/i,
      /\b\d[\d,.]*\s*%/,
      /\bno more\b|\bzero (?:defects?|incidents?|errors?|failures?|repeat|leaks?|injur\w*|accidents?|complaints?|rework|callbacks?|returns?)\b/i,
      /\b(?:ahead of schedule|on time|under budget|on budget|shipped early|passed (?:the )?inspection|came in under|finished early|back online|up and running|running again|back in service|was restored|were restored)\b/i,
      /\b(?:was|were) (?:completed|delivered|approved|accepted|promoted|recognized|fixed|repaired|solved|saved)\b/i,
      /\b(?:outcome|impact) (?:was|meant)\b/i
    ];
    var numRe = new RegExp(NUM_WORDS, 'gi');
    for (var i = 0; i < pats.length; i++) {
      var src = pats[i].source.replace(/NUMWORDS/g, '(?:' + NUM_WORDS + ')');
      if (new RegExp(src, pats[i].flags).test(t)) return true;
    }
    return false;
  }
  function hasNumber(text) {
    return /\d/.test(text) || new RegExp('\\b(?:' + NUM_WORDS + ')\\b', 'i').test(text) || /%|\bpercent\b/i.test(text);
  }

  var SYNONYMS = {
    troubleshooting: ['troubleshoot', 'diagnose', 'diagnosed', 'fault', 'root cause', 'find out why', 'figure out', 'traced', 'tested'],
    'equipment maintenance': ['maintenance', 'maintain', 'repair', 'repaired', 'serviced', 'preventive', 'preventative', 'fixed'],
    repairing: ['repair', 'repaired', 'fixed', 'replaced', 'rebuild', 'rebuilt', 'overhaul'],
    installation: ['install', 'installed', 'mounted', 'fitted', 'replaced', 'assembled', 'set up'],
    'operations monitoring': ['monitor', 'monitored', 'watching', 'watched', 'checked', 'readings', 'tracked', 'inspected', 'gauge', 'indicator'],
    'critical thinking': ['analyzed', 'evaluated', 'weighed', 'figured', 'reasoned', 'root cause', 'compared'],
    mechanical: ['machine', 'machines', 'gearbox', 'motor', 'pump', 'bearing', 'alignment', 'aligned', 'mechanical', 'equipment', 'shaft', 'coupling'],
    mathematics: ['measured', 'calculated', 'thousandths', 'tolerance', 'tolerances', 'dimensions'],
    'education and training': ['trained', 'retrained', 'training', 'taught', 'coached', 'walked the operator through', 'showed'],
    'active listening': ['listened', 'heard', 'asked'],
    'social perceptiveness': ['noticed', 'understood', 'sensed', 'realized'],
    coordination: ['coordinated', 'scheduled', 'organized', 'handoff'],
    'service orientation': ['customer', 'patient', 'client', 'resident', 'guest', 'helped'],
    'judgment and decision making': ['decided', 'decision', 'prioritized', 'chose', 'judged'],
    'complex problem solving': ['solved', 'problem', 'root cause', 'figured out', 'diagnosed'],
    'quality control analysis': ['quality', 'inspected', 'inspection', 'tolerance', 'defect', 'checked'],
    'time management': ['deadline', 'schedule', 'prioritized', 'on time'],
    'speaking': ['explained', 'presented', 'told', 'communicated'],
    'writing': ['documented', 'wrote', 'report', 'reported'],
    'reading comprehension': ['read', 'manual', 'procedure', 'spec', 'instructions'],
    'monitoring': ['monitored', 'checked', 'tracked', 'watched'],
    'instructing': ['trained', 'taught', 'showed', 'coached'],
    'negotiation': ['negotiated', 'agreed', 'compromise'],
    'persuasion': ['convinced', 'persuaded', 'proposed'],
    'management of personnel resources': ['crew', 'staff', 'team', 'scheduled', 'delegated'],
    parts: ['part', 'parts', 'component', 'components', 'seal', 'bearing', 'rail', 'coupling']
  };
  function isSoftwareKw(kw, occ) {
    if ((occ && occ.tech || []).some(function (t) { return String(t).toLowerCase() === String(kw).toLowerCase(); })) return true;
    return /\b(software|microsoft|autodesk|apache|google|oracle|sap|epic systems|dassault|eclinicalworks|autocad|solidworks|excel)\b/i.test(kw);
  }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function wholeWord(lower, phrase) {
    var p = String(phrase).toLowerCase().trim();
    if (!p) return false;
    return new RegExp('(^|[^a-z0-9])' + escapeRe(p) + '(?=$|[^a-z0-9])', 'i').test(lower);
  }
  function keywordHit(kw, lower, ansStems) {
    var k = String(kw).toLowerCase();
    if (wholeWord(lower, k)) return true;
    var syn = SYNONYMS[k] || [];
    for (var i = 0; i < syn.length; i++) if (wholeWord(lower, syn[i])) return true;
    var toks = k.split(/\s+/).filter(function (t) { return t.length >= 4 && !STOP[t]; });
    if (toks.length && toks.every(function (t) { return ansStems[stemWord(t)] || wholeWord(lower, t); })) return true;
    // single-word stem match (whole word only)
    if (toks.length === 1 && ansStems[stemWord(toks[0])]) return true;
    return false;
  }

  function analyzeAnswer(text, occ, elapsedSec, qObj) {
    var clean = String(text || '').trim();
    var words = clean ? clean.split(/\s+/).filter(Boolean) : [];
    var wordCount = words.length;
    var lower = clean.toLowerCase();
    var ansStems = contentStems(clean);

    // Template / keyword-stuffing detection: bare STAR labels repeated.
    var labelHits = (lower.match(/\b(situation|task|action|result)\b/g) || []).length;
    var distinctLabels = ['situation', 'task', 'action', 'result'].filter(function (l) { return new RegExp('\\b' + l + '\\b').test(lower); }).length;
    var template = wordCount > 0 && distinctLabels >= 3 && labelHits / wordCount >= 0.4;

    // Relevance: overlap with the question, its source task, and the role's tasks/skills/knowledge.
    var refText = '';
    if (qObj) refText += ' ' + (qObj.q || '') + ' ' + (qObj.hintTask || '');
    if (occ) refText += ' ' + (occ.t || '') + ' ' + (occ.tasks || []).join(' ') + ' ' + (occ.skills || []).join(' ') + ' ' + (occ.know || []).join(' ') + ' ' + (occ.act || []).join(' ') + ' ' + (occ.alts || []).join(' ');
    var refStems = contentStems(refText);
    var overlap = 0;
    Object.keys(ansStems).forEach(function (s) { if (refStems[s]) overlap++; });
    var relevant = !qObj || overlap >= 1;

    var sceneCue = /\b(when|while|during|ago|last (?:year|month|week|summer|winter|spring|fall|shift|job)|at my|in my|on my|at the|at a|in a|on a|recently|previously|one (?:day|night|time|morning)|my (?:last|previous|former|first)|(?:first|second) (?:year|month|week)|shift|project|client|patient|customer)\b/i.test(clean);
    var taskCue = /\b(goal|responsible|responsibility|needed to|had to|task(?:ed)?|objective|challenge|assigned|required|target|problem|issue|my role|asked to|asked me|deadline|deadlines|priority|prioritize|find out why|in charge|duty|expected to|supposed to)\b/i.test(clean);
    var iActions = countIActions(clean);
    var weOnly = iActions === 0 && /\bwe\s+\w+/i.test(clean);
    var result = hasResult(clean);

    var tooShort = wordCount < 40;
    var tooLong = wordCount > 350;

    var starChecks = [
      {
        key: 'Situation',
        pass: !template && relevant && wordCount >= 15 && sceneCue,
        tipPass: 'Context detected: you set the scene (when, where, or what was going on).',
        tipMiss: !relevant ? 'This answer may not address the question. Use an example tied to what was asked.' : 'Add 1–2 sentences setting the scene (where, when, and what was at stake).'
      },
      {
        key: 'Task',
        pass: !template && relevant && taskCue,
        tipPass: 'Responsibility or goal is clearly stated.',
        tipMiss: 'State your specific responsibility or the target you had to hit ("I was asked to…", "My task was…").'
      },
      {
        key: 'Action',
        pass: !template && relevant && iActions >= 1 && !tooLong,
        tipPass: 'Specific "I" actions detected (' + iActions + ' first-person past-tense steps).',
        tipMiss: tooLong ? 'Your answer is too long to follow. Trim it to the 2–3 actions that mattered.' : (weOnly ? 'You described what "we" did. Say what you personally did, with at least two specific "I" steps.' : 'Give concrete "I" steps in the past tense (e.g., "I inspected…", "I replaced…").')
      },
      {
        key: 'Result',
        pass: !template && relevant && result,
        tipPass: 'Outcome or measurable result detected.',
        tipMiss: 'Close with the outcome: what changed, ideally with a number, time saved, errors avoided, or a before-and-after.'
      }
    ];
    var starScore = starChecks.filter(function (s) { return s.pass; }).length;

    var notes = [];
    if (template) notes.push('This reads like a template: the words "situation", "task", "action" and "result" are repeated instead of a real story. Tell what actually happened.');
    if (!relevant && wordCount >= 5) notes.push('This may not address the question. The answer does not mention the task, skill, or topic the question asks about.');
    if (wordCount > 0 && wordCount < 8) notes.push('Too short to assess. Aim for 120–260 words.');
    else if (tooShort) notes.push('Short answer (' + wordCount + ' words). Aim for 120–260 words so the interviewer hears the full story.');
    if (tooLong) notes.push('Too long (' + wordCount + ' words). Aim for 120–260 words, about 1–2 minutes spoken.');
    if (weOnly) notes.push('Mostly "we" statements. Interviewers want to hear your own contribution.');

    var missing = starChecks.filter(function (s) { return !s.pass; }).map(function (s) { return s.key; });
    var verdict;
    if (template) verdict = 'Reads like a template';
    else if (!relevant && wordCount >= 5) verdict = 'May not address the question';
    else if (wordCount < 8) verdict = 'Too short to assess';
    else if (starScore === 4) verdict = tooShort ? 'Complete STAR, but short' : (tooLong ? 'Complete STAR, but too long' : 'Strong STAR structure');
    else if (missing.length === 1) verdict = 'Needs a ' + (missing[0] === 'Action' ? 'clearer Action' : missing[0]);
    else verdict = 'Needs ' + missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1];

    // Filler words. "like" counts only as a discourse marker (after a comma, or "it's like"), not "I like".
    var fillerMatches = lower.match(/\b(um+|uh+|erm+|you know|basically|actually|literally|sort of|kind of|i mean)\b/gi) || [];
    var likeMatches = clean.match(/(?:,\s*like\b)|(?:\b(?:it's|it was|was|is|and|so)\s+like\s*,)/gi) || [];
    var fillerCounts = {};
    fillerMatches.forEach(function (f) { f = f.toLowerCase(); fillerCounts[f] = (fillerCounts[f] || 0) + 1; });
    if (likeMatches.length) fillerCounts['like'] = likeMatches.length;
    var fillerTotal = fillerMatches.length + likeMatches.length;

    // Pace / duration
    var paceLabel = '—';
    if (wordCount > 0 && wordCount < 8) {
      paceLabel = 'Too short to assess';
    } else if (wordCount > 0) {
      if (elapsedSec && elapsedSec >= 8) {
        var wpm = Math.round((wordCount / elapsedSec) * 60);
        paceLabel = wpm + ' WPM (' + Math.round(elapsedSec) + 's)';
      } else {
        var estSec = Math.round((wordCount / 140) * 60);
        paceLabel = '~' + estSec + 's spoken';
      }
    }

    // Role keyword coverage: whole-word / stem matching with everyday synonyms; software names excluded.
    var roleKws = (occ && occ.kw) ? occ.kw.filter(function (k) { return !isSoftwareKw(k, occ); }).slice(0, 12) : [];
    var hitKws = [];
    var missKws = [];
    roleKws.forEach(function (kw) {
      if (keywordHit(kw, lower, ansStems)) hitKws.push(kw);
      else missKws.push(kw);
    });
    var kwPct = roleKws.length ? Math.round((hitKws.length / roleKws.length) * 100) : 0;

    return {
      wordCount: wordCount,
      paceLabel: paceLabel,
      fillerTotal: fillerTotal,
      fillerCounts: fillerCounts,
      starChecks: starChecks,
      starScore: starScore,
      hitKws: hitKws,
      missKws: missKws,
      kwPct: kwPct,
      notes: notes,
      verdict: verdict,
      template: template,
      relevant: relevant,
      iActions: iActions,
      weOnly: weOnly,
      hasNumber: hasNumber(clean),
      sceneCue: sceneCue
    };
  }

  /* Follow-up pressure mode (Pro; free users get one preview) */
  var FOLLOWUP_PREVIEW_KEY = 'sharpanswer.followupPreviewUsed';
  function buildFollowups(fb, text, qObj) {
    var out = [];
    var t = String(text || '');
    var add = function (why, q) { if (out.length < 2 && !out.some(function (x) { return x.q === q; })) out.push({ why: why, q: q }); };
    var pass = {};
    fb.starChecks.forEach(function (s) { pass[s.key] = s.pass; });
    if (fb.template) {
      add('The answer repeats the STAR labels', 'Forget the labels. Tell me exactly what happened, step by step, as if I were there.');
      add('No concrete detail', 'What was the actual result, and how did you measure it?');
      return out;
    }
    if (!fb.relevant && fb.wordCount >= 5) {
      add('The answer may not address the question', 'How does that example relate to the question I asked? Give me one that fits.');
    }
    if (fb.wordCount < 40) {
      add('The answer is short', 'That was brief. Walk me through it from the beginning, with more detail.');
    }
    if (!pass.Result) {
      add('No result or outcome detected', 'What was the result? Give me a number, a time saved, or a before-and-after.');
    } else if (!fb.hasNumber) {
      add('The result has no number', 'Can you put a number on that result? How much did it change, and compared with what?');
    }
    if (fb.weOnly) {
      add('Mostly "we" statements', 'You said "we" several times. What did you personally do?');
    } else if (!pass.Action) {
      add('No clear first-person actions', 'What exactly did you do yourself? Walk me through your steps in order.');
    }
    if (!pass.Situation) {
      add('The situation is vague', 'Where and when did this happen, and what was at stake if it went wrong?');
    }
    if (!pass.Task) {
      add('Your responsibility is unclear', 'What exactly were you responsible for, and what was the deadline or standard?');
    }
    if (fb.wordCount > 350) {
      add('The answer is very long', 'Give me the short version: what was the one action that made the difference?');
    }
    // Strong answer: still press on depth, as a real interviewer would.
    add('Going deeper', 'What would you do differently if you faced the same situation again?');
    add('Going deeper', 'Who else was affected by this, and how did you keep them informed?');
    return out;
  }

  function resetFollowups() {
    var box = $('followup-box');
    if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
  }

  function renderFollowups(fb, text, qObj) {
    var box = $('followup-box');
    if (!box) return;
    var fus = buildFollowups(fb, text, qObj);
    var previewUsed = false;
    try { previewUsed = localStorage.getItem(FOLLOWUP_PREVIEW_KEY) === '1'; } catch (e) {}
    var list = '<ol class="followup-list">' + fus.map(function (f) {
      return '<li><span class="followup-q">' + esc(f.q) + '</span><span class="followup-why">Why this follow-up: ' + esc(f.why) + '</span></li>';
    }).join('') + '</ol>';
    var html;
    if (isPro) {
      html = '<h4>Follow-up pressure</h4><p class="followup-intro">A tough interviewer would press on the gaps. Answer these out loud, then add the missing detail to your answer.</p>' + list;
    } else if (!previewUsed) {
      try { localStorage.setItem(FOLLOWUP_PREVIEW_KEY, '1'); } catch (e) {}
      html = '<h4>Follow-up pressure <span class="badge-pro">Pro preview</span></h4><p class="followup-intro">Here is your free preview. A tough interviewer would press on the gaps:</p>' + list +
        '<p class="followup-intro">Pro unlocks follow-up pressure on every answer.</p>' +
        '<button type="button" class="btn btn-outline btn-sm" data-open-pro>See Pro ($19 one-time)</button>';
    } else {
      html = '<h4>Follow-up pressure <span class="badge-pro">Pro</span></h4><p class="followup-intro">You used your free preview. Unlock Pro to get one or two pointed follow-up questions after every answer, chosen from what your answer is missing.</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-open-pro>Unlock Follow-up Pressure with Pro · $19</button>';
    }
    box.innerHTML = html;
    box.classList.remove('hidden');
    box.querySelectorAll('[data-open-pro]').forEach(function (btn) {
      btn.addEventListener('click', function () { openModal('modal-pro'); });
    });
  }

  function renderFeedback(fb, qObj, occ) {
    $('feedback-card').classList.remove('hidden');
    $('fb-overall-badge').textContent = fb.verdict + ' · STAR ' + fb.starScore + '/4 · ' + fb.kwPct + '% Role Keywords';
    var notesEl = $('fb-notes');
    if (notesEl) {
      notesEl.innerHTML = fb.notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('');
      notesEl.classList.toggle('hidden', !fb.notes.length);
    }
    $('fb-words').textContent = String(fb.wordCount);
    $('fb-pace').textContent = fb.paceLabel;
    $('fb-fillers').textContent = String(fb.fillerTotal);
    $('fb-kw-pct').textContent = fb.kwPct + '%';

    $('fb-star-grid').innerHTML = fb.starChecks.map(function (s) {
      return '<div class="star-item ' + (s.pass ? 'pass' : 'miss') + '">' +
        '<strong><span>' + s.key + '</span><span>' + (s.pass ? '✓ Hit' : '○ Add') + '</span></strong>' +
        '<p>' + esc(s.pass ? s.tipPass : s.tipMiss) + '</p></div>';
    }).join('');

    $('fb-kw-tags').innerHTML =
      fb.hitKws.map(function (k) { return '<span class="tag tag-hit">✓ ' + esc(k) + '</span>'; }).join('') +
      fb.missKws.slice(0, 8).map(function (k) { return '<span class="tag tag-miss">+ ' + esc(k) + '</span>'; }).join('');

    var fillerKeys = Object.keys(fb.fillerCounts);
    $('fb-filler-detail').innerHTML = fillerKeys.length
      ? '<strong>Filler words to trim:</strong> ' + fillerKeys.map(function (k) { return '"' + esc(k) + '" (×' + fb.fillerCounts[k] + ')'; }).join(', ') + '. Pause silently for half a second instead.'
      : '<strong>Clean delivery:</strong> No common filler words detected in your transcript.';

    var topSkill = (occ.skills && occ.skills[0]) || 'problem solving';
    var topKnow = (occ.know && occ.know[0]) || 'role standards';
    $('fb-outline').innerHTML =
      '<h4>STAR Model Answer Outline for ' + esc(occ.t) + '</h4>' +
      '<ul>' +
        '<li><strong>Situation (15–20s):</strong> Name the workplace, shift, or project where you had to handle <em>' + esc(qObj.hintTask || occ.t) + '</em>, and what was at risk.</li>' +
        '<li><strong>Task (10–15s):</strong> State your exact responsibility, quality/safety standard, or deadline.</li>' +
        '<li><strong>Action (45–60s):</strong> Walk through 2–3 concrete "I" steps showing <em>' + esc(topSkill) + '</em> and applied <em>' + esc(topKnow) + '</em>.</li>' +
        '<li><strong>Result (15–20s):</strong> Share the measurable result (time saved, rework avoided, customer/team impact) and one takeaway.</li>' +
      '</ul>';
  }

  function handleAnalyze() {
    var text = $('answer-input').value.trim();
    if (!text) {
      var hint = $('answer-hint');
      if (hint) { hint.textContent = 'Type or dictate an answer first.'; hint.classList.remove('hidden'); }
      $('answer-input').focus();
      return;
    }
    if ($('answer-hint')) $('answer-hint').classList.add('hidden');
    var qObj = session.questions[session.currentIndex];
    var elapsed = timerState.totalSec > 0 && timerState.startedAt
      ? Math.max(1, timerState.totalSec - timerState.leftSec)
      : 0;
    if (timerState.running) toggleTimer();

    var fb = analyzeAnswer(text, selectedOcc, elapsed, qObj);
    renderFeedback(fb, qObj, selectedOcc);
    renderFollowups(fb, text, qObj);

    // Record in local history
    persisted.history.unshift({
      id: 'h-' + Date.now(),
      date: new Date().toISOString(),
      roleCode: session.roleCode,
      roleTitle: session.roleTitle,
      question: qObj.q,
      category: qObj.cat,
      answer: text,
      wordCount: fb.wordCount,
      starScore: fb.starScore,
      kwPct: fb.kwPct,
      fillerTotal: fb.fillerTotal
    });
    if (persisted.history.length > 200) {
      persisted.history.slice(200).forEach(function (h) { persisted.deletedHistory.push(String(h.id)); });
      persisted.history.length = 200;
    }
    saveState();
    if (isPro) renderHistoryTab();
  }

  function handleNextQuestion() {
    if (!session.questions.length) return;
    if (!isPro && session.currentIndex + 1 >= FREE_Q_LIMIT) {
      $('free-limit-gate').classList.remove('hidden');
      $('free-limit-gate').scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      return;
    }
    if (recordingReady && !window.confirm('Your recording for this question is not saved anywhere else. Download it first if you want to keep it. Move to the next question?')) return;
    session.currentIndex = (session.currentIndex + 1) % session.questions.length;
    scrollToQuestionPending = true;
    renderCurrentQuestion();
  }

  /* Voice Dictation (Web Speech API) */
  function toggleMic() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var notice = $('speech-notice');
    if (!SR) {
      notice.textContent = 'Voice dictation (Web Speech API) is not supported in this browser. Type your answer above—all STAR, filler-word, and keyword checks work identically.';
      notice.classList.remove('hidden');
      return;
    }
    notice.classList.add('hidden');
    if (micActive && recognition) {
      recognition.stop();
      return;
    }
    recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    var baseText = $('answer-input').value.trim();
    if (baseText) baseText += ' ';

    recognition.onstart = function () {
      micActive = true;
      $('btn-mic').classList.add('mic-live');
      $('btn-mic').textContent = '⏹ Stop Mic';
      if (timerState.totalSec > 0 && !timerState.running) toggleTimer();
    };
    recognition.onresult = function (e) {
      var finalStr = '';
      var interimStr = '';
      for (var i = 0; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalStr += e.results[i][0].transcript + ' ';
        else interimStr += e.results[i][0].transcript;
      }
      $('answer-input').value = (baseText + finalStr + interimStr).trim();
      updateWordCount();
    };
    recognition.onerror = function (e) {
      var micMsgs = {
        'not-allowed': 'Microphone access was blocked. Allow the microphone in your browser address bar, or type your answer.',
        'service-not-allowed': 'Voice dictation is blocked by this browser or device. You can type your answer instead.',
        'no-speech': 'No speech was detected. Try again, or type your answer.',
        'audio-capture': 'No microphone was found. Connect a microphone, or type your answer.',
        'network': 'Voice dictation needs a network connection in this browser. You can type your answer instead.',
        'aborted': 'Dictation stopped.'
      };
      notice.textContent = micMsgs[e.error] || 'Dictation stopped unexpectedly. You can type your answer instead.';
      notice.classList.remove('hidden');
    };
    recognition.onend = function () {
      micActive = false;
      $('btn-mic').classList.remove('mic-live');
      $('btn-mic').textContent = '🎤 Speak Answer';
    };
    recognition.start();
  }

  /* Camera Self-View & Pro Local Recording */
  async function toggleCamera() {
    var box = $('cam-box');
    var body = $('stage-body');
    if (camStream) {
      camStream.getTracks().forEach(function (t) { t.stop(); });
      camStream = null;
      $('cam-preview').srcObject = null;
      box.classList.add('hidden');
      body.classList.add('no-cam');
      $('btn-toggle-cam').textContent = 'Camera Self-View';
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $('speech-notice').textContent = 'Camera self-view is not available in this browser.';
      $('speech-notice').classList.remove('hidden');
      return;
    }
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      $('cam-preview').srcObject = camStream;
      box.classList.remove('hidden');
      body.classList.remove('no-cam');
      $('btn-toggle-cam').textContent = 'Hide Camera';
    } catch (e) {
      $('speech-notice').textContent = 'Camera access was declined or unavailable. You can still practice by voice or text.';
      $('speech-notice').classList.remove('hidden');
    }
  }

  async function toggleLocalRecording() {
    if (!isPro) {
      openModal('modal-pro');
      return;
    }
    if (recActive && mediaRecorder) {
      mediaRecorder.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      $('speech-notice').textContent = 'Local MediaRecorder is not supported in this browser.';
      $('speech-notice').classList.remove('hidden');
      return;
    }
    try {
      recordedWithVideo = !!camStream;
      var recStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: !!camStream });
      recChunks = [];
      mediaRecorder = new MediaRecorder(recStream);
      mediaRecorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      mediaRecorder.onstop = function () {
        recActive = false;
        $('btn-record').classList.remove('mic-live');
        $('btn-record').textContent = '⏺ Local Record';
        recStream.getTracks().forEach(function (t) { t.stop(); });
        var mime = mediaRecorder.mimeType || (recordedWithVideo ? 'video/webm' : 'audio/webm');
        var blob = new Blob(recChunks, { type: mime });
        if (recUrl) { try { URL.revokeObjectURL(recUrl); } catch (e) {} }
        var url = URL.createObjectURL(blob);
        recUrl = url;
        var vid = $('rec-playback-video');
        var aud = $('rec-playback-audio');
        var isAudio = !recordedWithVideo || mime.indexOf('audio/') === 0;
        vid.src = url; // kept for download/testing; hidden for audio-only recordings
        if (isAudio) {
          vid.classList.add('hidden');
          if (aud) { aud.src = url; aud.classList.remove('hidden'); }
        } else {
          vid.classList.remove('hidden');
          if (aud) { aud.classList.add('hidden'); aud.removeAttribute('src'); }
        }
        $('rec-download-link').href = url;
        $('local-recording-playback').classList.remove('hidden');
        recordingReady = true;
      };
      mediaRecorder.start();
      recActive = true;
      $('btn-record').classList.add('mic-live');
      $('btn-record').textContent = '⏹ Stop Recording';
    } catch (e) {
      $('speech-notice').textContent = 'Could not start local recording (mic/camera permission required).';
      $('speech-notice').classList.remove('hidden');
    }
  }

  /* History, SVG Progress Chart & Favorites (Pro) */
  function renderHistoryTab() {
    var gate = $('history-pro-gate');
    var content = $('history-pro-content');
    if (!isPro) {
      gate.classList.remove('hidden');
      content.classList.add('hidden');
      return;
    }
    gate.classList.add('hidden');
    content.classList.remove('hidden');

    renderProgressChart();

    var favWrap = $('favorites-list');
    if (!persisted.favorites.length) {
      favWrap.innerHTML = '<p style="font-size:0.88rem;color:var(--muted);">No saved questions yet. Click "☆ Save Question" during any mock interview to bookmark it here.</p>';
    } else {
      favWrap.innerHTML = persisted.favorites.map(function (f, idx) {
        return '<div class="history-item"><div class="history-head"><div><span class="tag tag-teal">' + esc(f.roleTitle) + '</span> <span class="tag">' + esc(f.cat) + '</span></div>' +
          '<div style="display:flex;gap:6px;"><button type="button" class="btn btn-outline btn-sm" data-practice-fav="' + idx + '">Practice</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-del-fav="' + idx + '">Remove</button></div></div>' +
          '<p style="margin-top:8px;font-weight:600;font-size:0.92rem;">' + esc(f.q) + '</p></div>';
      }).join('');
      favWrap.querySelectorAll('[data-practice-fav]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var f = persisted.favorites[parseInt(btn.getAttribute('data-practice-fav'), 10)];
          if (!f) return;
          var idxItem = indexData && indexData.items.find(function (x) { return x.c === f.roleCode; });
          if (idxItem) await selectOccupation(idxItem.c, idxItem.g);
          startSession({ id: 'fav', cat: f.cat, q: f.q, source: f.source || 'Saved Favorite', hintTask: f.roleTitle });
        });
      });
      favWrap.querySelectorAll('[data-del-fav]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var removed = persisted.favorites.splice(parseInt(btn.getAttribute('data-del-fav'), 10), 1)[0];
          if (removed) persisted.deletedFavs.push(favKey(removed));
          saveState();
          renderHistoryTab();
        });
      });
    }

    var histWrap = $('history-list');
    if (!persisted.history.length) {
      histWrap.innerHTML = '<p style="font-size:0.88rem;color:var(--muted);">No analyzed answers yet. Complete a question in Mock Interview mode and click "Analyze Answer" to log your progress.</p>';
    } else {
      histWrap.innerHTML = persisted.history.slice(0, historyShown).map(function (h) {
        var dt = new Date(h.date).toLocaleString();
        return '<div class="history-item">' +
          '<div class="history-head"><div><strong>' + esc(h.roleTitle) + '</strong> <span style="font-size:0.78rem;color:var(--muted);margin-left:6px;">' + esc(dt) + '</span></div>' +
          '<div class="tag-list" style="margin-top:0;"><span class="tag tag-teal">STAR ' + h.starScore + '/4</span><span class="tag">' + h.kwPct + '% Skills</span><span class="tag">' + h.wordCount + ' words</span><span class="tag">' + h.fillerTotal + ' fillers</span></div></div>' +
          '<p style="margin-top:8px;font-weight:700;font-size:0.9rem;">' + esc(h.question) + '</p>' +
          '<p style="margin-top:4px;font-size:0.85rem;color:var(--ink-2);">' + esc(h.answer.slice(0, 260)) + (h.answer.length > 260 ? '…' : '') + '</p>' +
        '</div>';
      }).join('') + historyFooter();
    }
  }

  var historyShown = 30;
  function historyFooter() {
    var n = persisted.history.length;
    var html = '<p class="history-note">Showing ' + Math.min(historyShown, n) + ' of ' + n + ' saved ' + (n === 1 ? 'answer' : 'answers') + '. History keeps your latest 200 answers.</p>';
    if (n > historyShown) html += '<button type="button" class="btn btn-outline btn-sm" id="btn-history-more">Show more</button>';
    setTimeout(function () {
      var b = $('btn-history-more');
      if (b) b.addEventListener('click', function () { historyShown += 30; renderHistoryTab(); });
    }, 0);
    return html;
  }

  function renderProgressChart() {
    var wrap = $('progress-chart');
    var pts = persisted.history.slice(0, 12).reverse();
    if (pts.length < 2) {
      wrap.innerHTML = '<p style="font-size:0.88rem;color:var(--muted);margin:6px 0;">Analyze at least 2 answers to plot your STAR &amp; role-keyword progress chart.</p>';
      return;
    }
    var W = 680, H = 200, padL = 38, padR = 18, padT = 18, padB = 28;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var stepX = plotW / Math.max(1, pts.length - 1);

    function ptXY(i, pct) {
      return (padL + i * stepX).toFixed(1) + ',' + (padT + plotH - (pct / 100) * plotH).toFixed(1);
    }
    var starLine = pts.map(function (p, i) { return ptXY(i, (p.starScore / 4) * 100); }).join(' ');
    var kwLine = pts.map(function (p, i) { return ptXY(i, p.kwPct); }).join(' ');

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:680px;height:auto;display:block;" role="img" aria-label="Progress chart">' +
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (H - padB) + '" stroke="#cbd5e1"/>' +
      '<line x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '" stroke="#cbd5e1"/>' +
      '<text x="6" y="' + (padT + 5) + '" font-size="11" fill="#64748b">100%</text>' +
      '<text x="12" y="' + (padT + plotH / 2 + 4) + '" font-size="11" fill="#64748b">50%</text>' +
      '<text x="18" y="' + (H - padB + 4) + '" font-size="11" fill="#64748b">0%</text>' +
      '<polyline fill="none" stroke="#0f5c5c" stroke-width="3" points="' + starLine + '"/>' +
      '<polyline fill="none" stroke="#c2571a" stroke-width="2.5" stroke-dasharray="5,4" points="' + kwLine + '"/>' +
      pts.map(function (p, i) {
        var s = ptXY(i, (p.starScore / 4) * 100).split(',');
        var k = ptXY(i, p.kwPct).split(',');
        return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="4" fill="#0f5c5c"/>' +
          '<circle cx="' + k[0] + '" cy="' + k[1] + '" r="3.5" fill="#c2571a"/>' +
          '<text x="' + s[0] + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#64748b">#' + (i + 1) + '</text>';
      }).join('') +
      '</svg>' +
      '<div style="display:flex;gap:16px;font-size:0.8rem;margin-top:8px;color:var(--ink-2);">' +
        '<span><strong style="color:#0f5c5c;">━━</strong> STAR Structure (%)</span>' +
        '<span><strong style="color:#c2571a;">╌╌</strong> Role Keyword Coverage (%)</span>' +
      '</div>';
    wrap.innerHTML = svg;
  }

  /* Printable PDF Prep Sheet (Pro) */
  function renderPrepSheet() {
    var gate = $('prep-pro-gate');
    var content = $('prep-pro-content');
    if (!isPro) {
      gate.classList.remove('hidden');
      content.classList.add('hidden');
      return;
    }
    gate.classList.add('hidden');
    content.classList.remove('hidden');
    if (!selectedOcc) return;

    var occ = selectedOcc;
    var level = $('exp-level') ? $('exp-level').value : 'mid';
    var qs = buildQuestionsForRole(occ, level, 'balanced').slice(0, 10);

    $('prep-sheet-doc').innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">' +
        '<div><span class="tag tag-teal mono">O*NET-SOC ' + esc(occ.c) + '</span>' +
        '<h2 style="margin-top:6px;">Interview Prep Sheet: ' + esc(occ.t) + '</h2>' +
        '<p style="font-size:0.86rem;color:var(--muted);">' + esc(JOB_ZONES[occ.z] || '') + ' · SharpAnswer by Muck &amp; Co LLC</p></div>' +
      '</div>' +
      '<p style="margin-top:12px;font-size:0.92rem;color:var(--ink-2);">' + esc(occ.d) + '</p>' +

      '<div class="prep-sheet-sec"><h3>Key O*NET® Skills &amp; Knowledge to Highlight</h3>' +
        '<div class="tag-list">' + (occ.skills || []).concat(occ.know || []).map(function (s) { return '<span class="tag">' + esc(s) + '</span>'; }).join('') + '</div>' +
      '</div>' +

      '<div class="prep-sheet-sec"><h3>Core Job Tasks (Prepare 1 Story Each)</h3>' +
        '<ul class="mini-list">' + (occ.tasks || []).map(function (t) { return '<li>' + esc(t) + '.</li>'; }).join('') + '</ul>' +
      '</div>' +

      '<div class="prep-sheet-sec"><h3>10 Likely Role-Specific Interview Questions</h3>' +
        '<ol class="mini-list">' + qs.map(function (x) { return '<li><strong>[' + esc(x.cat) + ']</strong> ' + esc(x.q) + '</li>'; }).join('') + '</ol>' +
      '</div>' +

      '<div class="prep-sheet-sec"><h3>STAR Reminders</h3>' +
        '<ul class="mini-list">' +
          '<li><strong>Situation (15–20 seconds):</strong> Say where and when it happened, and what was at stake.</li>' +
          '<li><strong>Task (10–15 seconds):</strong> State your specific responsibility, goal, standard, or deadline.</li>' +
          '<li><strong>Action (45–60 seconds):</strong> Walk through 2–3 concrete steps you personally took, using "I" rather than only "we".</li>' +
          '<li><strong>Result (15–20 seconds):</strong> Close with the outcome, ideally with a number, time saved, or a before-and-after, plus one takeaway.</li>' +
          '<li><strong>Length:</strong> Aim for about 120–260 words, roughly 1–2 minutes spoken.</li>' +
        '</ul>' +
      '</div>' +

      '<div class="prep-sheet-sec"><h3>6 Smart Questions to Ask the Interviewer</h3>' +
        '<ul class="mini-list">' + INTERVIEWER_QUESTIONS.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' +
      '</div>' +

      '<p style="margin-top:18px;font-size:0.74rem;color:var(--muted);">Includes information from the O*NET® 31.1 Database (December 2026) by USDOL/ETA under CC BY 4.0, adapted by Muck &amp; Co LLC. USDOL/ETA has not approved, endorsed, or tested these modifications.</p>';
  }

  /* Tabs & Modals */
  function switchTab(tabName) {
    document.querySelectorAll('.sa-tab').forEach(function (t) {
      var on = t.getAttribute('data-tab') === tabName;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    ['setup', 'practice', 'history', 'prepsheet'].forEach(function (id) {
      var el = $('panel-' + id);
      if (el) el.classList.toggle('hidden', id !== tabName);
    });
    if (tabName === 'history') renderHistoryTab();
    if (tabName === 'prepsheet') renderPrepSheet();
  }

  var modalOpener = null;
  function visibleModal() {
    var list = document.querySelectorAll('.modal-backdrop');
    for (var i = 0; i < list.length; i++) if (!list[i].classList.contains('hidden')) return list[i];
    return null;
  }
  function focusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])'), function (el) {
      return el.offsetParent !== null || el === document.activeElement;
    });
  }
  function setBackgroundInert(on) {
    Array.prototype.forEach.call(document.body.children, function (el) {
      if (el.classList && el.classList.contains('modal-backdrop')) return;
      if (el.tagName === 'SCRIPT') return;
      if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    });
  }
  function openModal(id) {
    var m = $(id);
    if (!m) return;
    if (id === 'modal-pro') renderProCheckoutArea();
    if (m.classList.contains('hidden')) modalOpener = document.activeElement;
    document.querySelectorAll('.modal-backdrop').forEach(function (o) { if (o !== m) o.classList.add('hidden'); });
    m.classList.remove('hidden');
    setBackgroundInert(true);
    var card = m.querySelector('.modal-card') || m;
    var f = focusables(card);
    var target = f.filter(function (el) { return !el.classList.contains('modal-close'); })[0] || f[0] || card;
    try { target.focus({ preventScroll: true }); } catch (e) {}
  }
  function closeModal(id) {
    var m = $(id);
    if (m) m.classList.add('hidden');
    if (id === 'modal-onboarding') { try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) {} }
    if (!visibleModal()) {
      setBackgroundInert(false);
      if (modalOpener && modalOpener.focus) { try { modalOpener.focus({ preventScroll: true }); } catch (e) {} }
      modalOpener = null;
    }
  }
  /* First-visit welcome: shown as a non-blocking card so the page stays usable. */
  function showWelcome() {
    var m = $('modal-onboarding');
    if (!m) return;
    m.classList.add('welcome-nonmodal');
    m.setAttribute('aria-modal', 'false');
    m.classList.remove('hidden');
    var anchor = document.querySelector('.sa-hero .wrap');
    if (anchor && m.parentNode !== anchor.parentNode) anchor.parentNode.insertBefore(m, anchor.nextSibling);
  }
  function hideWelcome() {
    var m = $('modal-onboarding');
    if (m) m.classList.add('hidden');
    try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) {}
  }
  document.querySelectorAll('#modal-onboarding [data-close-modal]').forEach(function (btn) {
    btn.addEventListener('click', hideWelcome);
  });

  document.addEventListener('keydown', function (e) {
    var m = visibleModal();
    if (!m) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal(m.id);
      return;
    }
    if (e.key === 'Tab') {
      var card = m.querySelector('.modal-card') || m;
      var f = focusables(card);
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !card.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !card.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  var BUY_LABEL = 'Get SharpAnswer Pro · ' + (CFG.PRICE_DISPLAY || '$19') + ' one-time';

  function wireBuyLinks() {
    document.querySelectorAll('[data-buy-pro]').forEach(function (a) {
      if (PAY_LINK) a.setAttribute('href', PAY_LINK);
      a.textContent = BUY_LABEL;
    });
  }

  /* Deep links from the occupation directory: ?role=47-2111.00 or ?cluster=construction */
  async function applyDeepLink() {
    var params = new URLSearchParams(window.location.search);
    var role = params.get('role');
    var cluster = params.get('cluster');
    if (!indexData) return;
    if (role) {
      var item = indexData.items.find(function (x) { return x.c === role; });
      if (item) {
        await selectCluster(item.g);
        await selectOccupation(item.c, item.g);
      }
    } else if (cluster && indexData.clusters.some(function (c) { return c.id === cluster; })) {
      await selectCluster(cluster);
      var first = indexData.items.find(function (x) { return x.g === cluster; });
      if (first) await selectOccupation(first.c, cluster);
    }
    if (role || cluster) {
      switchTab('setup');
      var ws = $('workspace');
      if (ws && ws.scrollIntoView) ws.scrollIntoView({ block: 'start' });
    }
  }

  /* Directory links switch roles without a reload when already on the page. */
  function wireDirectoryLinks() {
    document.querySelectorAll('a[href*="/interview-coach/?role="], a[href*="/interview-coach/?cluster="]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        var u = new URL(a.href, window.location.href);
        e.preventDefault();
        var keep = new URLSearchParams(window.location.search);
        keep.delete('role'); keep.delete('cluster');
        var role = u.searchParams.get('role'); var cluster = u.searchParams.get('cluster');
        if (role) keep.set('role', role); else if (cluster) keep.set('cluster', cluster);
        window.history.replaceState(null, '', window.location.pathname + (keep.toString() ? '?' + keep.toString() : '') + '#workspace');
        applyDeepLink();
      });
    });
  }

  function renderProCheckoutArea() {
    var area = $('pro-checkout-area');
    if (!area) return;
    if (PAY_LINK) {
      area.innerHTML = '<a href="' + esc(PAY_LINK) + '" class="btn btn-primary" data-buy-pro style="width:100%;">' + esc(BUY_LABEL) + '</a>' +
        '<p style="font-size:0.78rem;color:var(--muted);margin-top:6px;text-align:center;">Secure Stripe-hosted checkout. Your unlock code is shown when you return to SharpAnswer.</p>';
    } else {
      area.innerHTML = '<p style="font-size:0.9rem;font-weight:700;color:var(--ink);margin-bottom:4px;">To buy SharpAnswer Pro, email <a href="mailto:' + esc(SUPPORT_EMAIL) + '">' + esc(SUPPORT_EMAIL) + '</a></p>' +
        '<p style="font-size:0.8rem;color:var(--muted);">One-time ' + esc(CFG.PRICE_DISPLAY || '$19') + ' purchase · 14-day refund guarantee.</p>';
    }
  }

  /* JSON Backup & Restore */
  function exportBackup() {
    var blob = new Blob([JSON.stringify({ app: 'SharpAnswer', exportedAt: new Date().toISOString(), data: persisted }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sharpanswer-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    persisted.backupDismissed = true;
    saveState();
    var st = $('backup-status');
    if (st) { st.textContent = 'Backup exported to your Downloads folder.'; st.className = 'status-msg ok'; }
  }

  function importBackup(file) {
    var reader = new FileReader();
    var fail = function (msg) {
      var stErr = $('backup-status');
      if (stErr) { stErr.textContent = msg || 'Could not read backup file. Make sure it is a SharpAnswer JSON export. Your existing history was not changed.'; stErr.className = 'status-msg err'; }
    };
    reader.onload = function () {
      var obj, d;
      try {
        obj = JSON.parse(String(reader.result || ''));
      } catch (e) {
        fail('Could not read backup file. It is not valid JSON. Your existing history was not changed.');
        return;
      }
      try {
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('bad');
        d = (obj.data && typeof obj.data === 'object') ? obj.data : obj;
        if (obj.app && obj.app !== 'SharpAnswer') throw new Error('bad');
        if (!Array.isArray(d.history)) throw new Error('bad');
        if (!d.history.every(isHistoryEntry)) throw new Error('bad entries');
        if (d.favorites !== undefined && !(Array.isArray(d.favorites) && d.favorites.every(isFavorite))) throw new Error('bad favorites');
      } catch (e) {
        fail('This backup file is not a valid SharpAnswer backup, or some entries are damaged. Your existing history was not changed.');
        return;
      }
      // All checks passed: build the replacement, then write it.
      var disk = readDiskState();
      var newHist = d.history.map(function (h, i) { var c = Object.assign({}, h); histId(c, i); return c; });
      var newFavs = Array.isArray(d.favorites) ? d.favorites.slice() : [];
      var keepIds = {}; newHist.forEach(function (h) { keepIds[String(h.id)] = 1; });
      var keepFav = {}; newFavs.forEach(function (f) { keepFav[favKey(f)] = 1; });
      var delH = (persisted.deletedHistory || []).concat(disk.history.concat(persisted.history).map(function (h) { return String(h.id); })).filter(function (id) { return !keepIds[id]; });
      var delF = (persisted.deletedFavs || []).concat(disk.favorites.concat(persisted.favorites).map(favKey)).filter(function (k) { return !keepFav[k]; });
      var next = {
        freeRoleCode: (typeof d.freeRoleCode === 'string' && d.freeRoleCode) ? d.freeRoleCode : persisted.freeRoleCode,
        freeRoleTitle: (typeof d.freeRoleCode === 'string' && d.freeRoleCode) ? String(d.freeRoleTitle || '') : persisted.freeRoleTitle,
        history: newHist,
        favorites: newFavs,
        backupDismissed: persisted.backupDismissed,
        deletedHistory: uniq(delH),
        deletedFavs: uniq(delF),
        clearedAt: ''
      };
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(next));
      } catch (e) {
        fail('Could not save the restored backup (browser storage is full or blocked). Your existing history was not changed.');
        return;
      }
      persisted = next;
      renderHistoryTab();
      updateFreeRoleNotice();
      var st = $('backup-status');
      if (st) {
        st.textContent = 'Restored ' + persisted.history.length + ' history ' + (persisted.history.length === 1 ? 'entry' : 'entries') + ' and ' + persisted.favorites.length + ' ' + (persisted.favorites.length === 1 ? 'favorite' : 'favorites') + '.';
        st.className = 'status-msg ok';
      }
    };
    reader.onerror = function () { fail('Could not read that file. Your existing history was not changed.'); };
    reader.readAsText(file);
  }

  function updateWordCount() {
    var t = $('answer-input').value.trim();
    var n = t ? t.split(/\s+/).filter(Boolean).length : 0;
    $('live-word-count').textContent = n + (n === 1 ? ' word' : ' words');
  }

  /* Bind Events & Boot */
  async function init() {
    // Check ?unlock= query parameter
    var params = new URLSearchParams(window.location.search);
    // The <head> script removes ?unlock= before analytics runs and stashes the code here.
    var urlCode = (typeof window.__SHARP_PENDING_UNLOCK === 'string' && window.__SHARP_PENDING_UNLOCK) ? window.__SHARP_PENDING_UNLOCK : params.get('unlock');
    try { delete window.__SHARP_PENDING_UNLOCK; } catch (e) {}
    if (params.has('unlock') && window.history && window.history.replaceState) {
      params.delete('unlock');
      window.history.replaceState(null, '', window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash);
    }
    if (urlCode) {
      var ok = await tryUnlockCode(urlCode, true);

    } else if (isPro && localStorage.getItem(PRO_CODE_KEY)) {
      showUnlockBanner(localStorage.getItem(PRO_CODE_KEY));
    }

    applyProUI(false);
    updateBackupReminder();

    // Tabs
    document.querySelectorAll('.sa-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = btn.getAttribute('data-tab');
        if (t === 'practice' && !session.questions.length && selectedOcc) {
          startSession();
          return;
        }
        switchTab(t);
      });
    });

    // Modals
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-close-modal');
        if (id === 'modal-onboarding') localStorage.setItem(ONBOARD_KEY, '1');
        closeModal(id);
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach(function (bg) {
      bg.addEventListener('click', function (e) {
        if (e.target === bg) {
          if (bg.id === 'modal-onboarding') localStorage.setItem(ONBOARD_KEY, '1');
          closeModal(bg.id);
        }
      });
    });
    // Pro purchase buttons are direct links to Stripe checkout. Only code-entry controls open the Pro modal.
    document.querySelectorAll('[data-open-pro], #btn-enter-code').forEach(function (btn) {
      btn.addEventListener('click', function () { openModal('modal-pro'); });
    });
    wireBuyLinks();
    $('btn-help').addEventListener('click', function () { openModal('modal-help'); });
    $('btn-backup').addEventListener('click', function () { openModal('modal-backup'); });

    // Unlock Banner Buttons
    $('btn-copy-code').addEventListener('click', function () {
      var code = localStorage.getItem(PRO_CODE_KEY) || '';
      if (navigator.clipboard && code) navigator.clipboard.writeText(code);
      $('btn-copy-code').textContent = 'Copied!';
      setTimeout(function () { $('btn-copy-code').textContent = 'Copy Code'; }, 1500);
    });
    $('btn-copy-link').addEventListener('click', function () {
      var code = localStorage.getItem(PRO_CODE_KEY) || '';
      var link = (CFG.APP_URL || window.location.origin + window.location.pathname) + '?unlock=' + encodeURIComponent(code);
      if (navigator.clipboard && code) navigator.clipboard.writeText(link);
      $('btn-copy-link').textContent = 'Link Copied!';
      setTimeout(function () { $('btn-copy-link').textContent = 'Copy Restore Link'; }, 1500);
    });
    $('btn-dismiss-banner').addEventListener('click', function () { $('pro-unlock-banner').classList.add('hidden'); });
    $('btn-quick-backup').addEventListener('click', exportBackup);
    $('btn-dismiss-backup').addEventListener('click', function () {
      persisted.backupDismissed = true;
      saveState();
    });

    // Pro Unlock Form
    $('btn-submit-code').addEventListener('click', function () {
      tryUnlockCode($('unlock-code-input').value, false);
    });
    $('unlock-code-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') tryUnlockCode($('unlock-code-input').value, false);
    });

    // Setup Actions
    $('btn-start-session').addEventListener('click', function () { startSession(); });
    $('btn-open-prep').addEventListener('click', function () { switchTab('prepsheet'); });

    // Stage Actions
    $('btn-change-role').addEventListener('click', function () { switchTab('setup'); });
    $('btn-timer-toggle').addEventListener('click', toggleTimer);
    $('btn-timer-reset').addEventListener('click', resetTimer);
    $('answer-input').addEventListener('input', updateWordCount);
    $('btn-analyze').addEventListener('click', handleAnalyze);
    $('btn-next-q').addEventListener('click', handleNextQuestion);
    $('btn-restart-free').addEventListener('click', function () {
      session.currentIndex = 0;
      renderCurrentQuestion();
    });
    $('btn-mic').addEventListener('click', toggleMic);
    $('btn-toggle-cam').addEventListener('click', toggleCamera);
    $('btn-record').addEventListener('click', toggleLocalRecording);
    $('btn-fav-q').addEventListener('click', function () {
      if (!isPro) { openModal('modal-pro'); return; }
      var qObj = session.questions[session.currentIndex];
      if (!qObj) return;
      var idx = persisted.favorites.findIndex(function (f) { return f.q === qObj.q && f.roleCode === session.roleCode; });
      if (idx >= 0) {
        var rm = persisted.favorites.splice(idx, 1)[0];
        if (rm) persisted.deletedFavs.push(favKey(rm));
      } else {
        var nf = { roleCode: session.roleCode, roleTitle: session.roleTitle, cat: qObj.cat, q: qObj.q, source: qObj.source };
        persisted.favorites.unshift(nf);
        persisted.deletedFavs = persisted.deletedFavs.filter(function (k) { return k !== favKey(nf); });
      }
      saveState();
      updateFavButton(qObj);
      renderHistoryTab();
    });

    // History & Prep & Backup
    $('btn-clear-history').addEventListener('click', function () {
      if (!persisted.history.length) return;
      if (!window.confirm('Delete all practice history? This cannot be undone.')) return;
      persisted = mergeStates(persisted, readDiskState());
      persisted.history.forEach(function (h) { persisted.deletedHistory.push(String(h.id)); });
      persisted.clearedAt = new Date().toISOString();
      persisted.history = [];
      saveState();
      renderHistoryTab();
    });
    $('btn-print-prep').addEventListener('click', function () { window.print(); });
    $('btn-export-json').addEventListener('click', exportBackup);
    $('input-import-json').addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) importBackup(e.target.files[0]);
    });

    setupSearch();
    await loadIndex();
    wireDirectoryLinks();
    await applyDeepLink();

    window.addEventListener('storage', onStorageEvent);
    var onboarded = false;
    try { onboarded = !!localStorage.getItem(ONBOARD_KEY); } catch (e) {}
    if (!onboarded && !urlCode) {
      showWelcome();
    }
  }

  init().catch(function (err) {
    console.error('SharpAnswer init error:', err);
  });
})();
