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
  var SUPPORT_EMAIL = CFG.SUPPORT_EMAIL || 'muckandcollc@gmail.com';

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
    if (!s) return '';
    if (/^[A-Z]{2,}/.test(s)) return s;
    return s.charAt(0).toLowerCase() + s.slice(1);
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

  var persisted = loadState();
  var isPro = localStorage.getItem(PRO_KEY) === '1';

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        return {
          freeRoleCode: parsed.freeRoleCode || null,
          freeRoleTitle: parsed.freeRoleTitle || '',
          history: Array.isArray(parsed.history) ? parsed.history : [],
          favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
          backupDismissed: !!parsed.backupDismissed
        };
      }
    } catch (e) {}
    return { freeRoleCode: null, freeRoleTitle: '', history: [], favorites: [], backupDismissed: false };
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(persisted));
    } catch (e) {}
    updateBackupReminder();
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
      var total = (indexData.taskCount || 0) + (indexData.knowledgeCount || 0) + (indexData.activityCount || 0) + 24;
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

  /* Search & Autocomplete */
  function searchOccupations(query) {
    if (!indexData) return [];
    var lq = String(query || '').toLowerCase().trim();
    if (!lq) return [];
    var wantsPostsec = /postsecondary|professor|college|university/.test(lq);
    var parts = lq.split(/\s+/).filter(Boolean);

    return indexData.items.map(function (it) {
      var lt = it.t.toLowerCase();
      var la = (it.a || '').toLowerCase();
      var lc = it.c.toLowerCase();
      var score = 0;
      if (lt === lq || lt === lq + 's' || lt === lq + 'es') score = 120;
      else if (lc.startsWith(lq)) score = 110;
      else if (lt.startsWith(lq)) score = 95;
      else if (la.split(' | ').some(function (x) { return x === lq || x === lq + 's'; })) score = 88;
      else if (lt.indexOf(lq) !== -1) score = 70;
      else if (la.indexOf(lq) !== -1) score = 55;
      else if (parts.length > 1 && parts.every(function (p) { return lt.indexOf(p) !== -1 || la.indexOf(p) !== -1; })) score = 45;
      if (score > 0) {
        if (!wantsPostsec && lt.indexOf('postsecondary') !== -1) score -= 18;
        score += Math.max(0, 12 - Math.floor(lt.length / 8));
      }
      return { it: it, score: score };
    })
    .filter(function (x) { return x.score > 0; })
    .sort(function (a, b) { return b.score - a.score || a.it.t.localeCompare(b.it.t); })
    .slice(0, 12)
    .map(function (x) { return x.it; });
  }

  function setupSearch() {
    var input = $('role-search');
    var box = $('search-results');
    if (!input || !box) return;

    function renderResults(q) {
      var hits = searchOccupations(q);
      if (!q.trim()) { box.classList.add('hidden'); return; }
      if (!hits.length) {
        box.innerHTML = '<div style="padding:12px 14px;font-size:0.88rem;color:var(--muted);">No matching occupation found. Try a broader term like "nurse", "electrician", or "manager".</div>';
        box.classList.remove('hidden');
        return;
      }
      box.innerHTML = hits.map(function (it) {
        var altSnippet = it.a ? 'Also: ' + it.a.split(' | ').slice(0, 3).join(', ') : '';
        return '<button type="button" class="search-item" role="option" data-code="' + esc(it.c) + '" data-cluster="' + esc(it.g) + '">' +
          '<span><span class="search-item-title">' + esc(it.t) + '</span>' +
          (altSnippet ? '<span class="search-item-meta">' + esc(altSnippet) + '</span>' : '') +
          '</span><span class="search-item-code mono">' + esc(it.c) + '</span></button>';
      }).join('');
      box.classList.remove('hidden');
      box.querySelectorAll('.search-item').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var code = btn.getAttribute('data-code');
          var cl = btn.getAttribute('data-cluster');
          input.value = btn.querySelector('.search-item-title').textContent;
          box.classList.add('hidden');
          await selectCluster(cl);
          await selectOccupation(code, cl);
        });
      });
    }

    input.addEventListener('input', function () { renderResults(input.value); });
    input.addEventListener('focus', function () { if (input.value.trim()) renderResults(input.value); });
    document.addEventListener('click', function (e) {
      if (!input.contains(e.target) && !box.contains(e.target)) box.classList.add('hidden');
    });
  }

  /* Question Generation from O*NET 31.1 Data */
  function buildQuestionsForRole(occ, level, focus) {
    var taskQs = (occ.tasks || []).map(function (t, i) {
      var templates = [
        'Tell me about a time you had to ' + lowerFirst(t) + '.',
        'Walk me through your step-by-step approach when you ' + lowerFirst(t) + '. How do you verify accuracy and quality?',
        'Describe a challenging situation where you needed to ' + lowerFirst(t) + ' under a tight deadline.'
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
        q: 'How do you apply ' + k + ' in your work as a ' + occ.t + '? Share a specific example where that knowledge solved a problem or prevented an error.',
        source: 'O*NET® 31.1 Knowledge Area (' + k + ')',
        hintTask: k
      };
    });

    var actQs = (occ.act || []).map(function (a, i) {
      return {
        id: occ.c + '-act-' + i,
        cat: 'Work Activity',
        q: 'Describe a situation that required ' + lowerFirst(a) + '. What steps did you take and what was the outcome?',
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

    updateFavButton(qObj);
    resetTimer();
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

  function resetTimer() {
    clearInterval(timerState.interval);
    var sec = parseInt($('timer-sec').value, 10) || 0;
    timerState = { totalSec: sec, leftSec: sec, running: false, interval: null, startedAt: null };
    $('timer-text').textContent = sec > 0 ? formatSec(sec) : 'No limit';
    $('btn-timer-toggle').textContent = 'Start';
    $('timer-display').classList.remove('warn');
  }

  function toggleTimer() {
    if (timerState.totalSec === 0) return;
    if (timerState.running) {
      clearInterval(timerState.interval);
      timerState.running = false;
      $('btn-timer-toggle').textContent = 'Resume';
    } else {
      timerState.running = true;
      if (!timerState.startedAt) timerState.startedAt = Date.now();
      $('btn-timer-toggle').textContent = 'Pause';
      timerState.interval = setInterval(function () {
        timerState.leftSec = Math.max(0, timerState.leftSec - 1);
        $('timer-text').textContent = formatSec(timerState.leftSec);
        if (timerState.leftSec <= 15) $('timer-display').classList.add('warn');
        if (timerState.leftSec === 0) {
          clearInterval(timerState.interval);
          timerState.running = false;
          $('btn-timer-toggle').textContent = 'Time up';
        }
      }, 1000);
    }
  }

  /* On-Device Practice Feedback Engine (Transparent Heuristics) */
  function analyzeAnswer(text, occ, elapsedSec) {
    var clean = String(text || '').trim();
    var words = clean ? clean.split(/\s+/).filter(Boolean) : [];
    var wordCount = words.length;
    var lower = clean.toLowerCase();

    // STAR heuristic cues
    var starChecks = [
      {
        key: 'Situation',
        pass: /\b(when|while|during|at my|in my|last|recently|project|shift|client|patient|customer|team|plant|site|job|quarter|month|year|faced|situation|context|worked on)\b/i.test(clean) && wordCount >= 18,
        tipPass: 'Context detected—you set the scene clearly.',
        tipMiss: 'Add 1–2 sentences setting the scene (where, when, and what was at stake).'
      },
      {
        key: 'Task',
        pass: /\b(goal|responsible|needed to|had to|task|objective|challenge|assigned|required|target|problem|issue|my role|asked to|deadline|priority)\b/i.test(clean),
        tipPass: 'Responsibility or goal is clearly stated.',
        tipMiss: 'State your specific responsibility or the target you had to hit.'
      },
      {
        key: 'Action',
        pass: /\b(i (built|created|led|fixed|inspected|tested|developed|organized|coordinated|implemented|reviewed|checked|updated|trained|resolved|designed|analyzed|measured|scheduled|communicated|collaborated|diagnosed|documented|replaced|prepared|verified|set up|worked with|spoke with)|first i|then i|my approach|steps i took)\b/i.test(clean),
        tipPass: 'Specific "I" actions detected.',
        tipMiss: 'Use concrete "I" verbs (e.g., "I inspected…", "I coordinated…", "I verified…") rather than only "we".'
      },
      {
        key: 'Result',
        pass: /\b(result|outcome|reduced|increased|improved|saved|completed|achieved|delivered|resolved|prevented|passed|zero|%|percent|faster|on time|ahead of|under budget|learned|feedback|retained|cut down|avoided)\b/i.test(clean),
        tipPass: 'Outcome or measurable result detected.',
        tipMiss: 'Close with the outcome—time saved, errors avoided, safety/quality metric, or what you learned.'
      }
    ];
    var starScore = starChecks.filter(function (s) { return s.pass; }).length;

    // Filler words
    var fillerRe = /\b(um+|uh+|like|you know|basically|actually|literally|sort of|kind of|i mean)\b/gi;
    var fillerMatches = lower.match(fillerRe) || [];
    var fillerCounts = {};
    fillerMatches.forEach(function (f) { fillerCounts[f] = (fillerCounts[f] || 0) + 1; });

    // Pace / duration
    var paceLabel = '—';
    if (wordCount > 0) {
      if (elapsedSec && elapsedSec >= 8) {
        var wpm = Math.round((wordCount / elapsedSec) * 60);
        paceLabel = wpm + ' WPM (' + Math.round(elapsedSec) + 's)';
      } else {
        var estSec = Math.round((wordCount / 140) * 60);
        paceLabel = '~' + estSec + 's spoken';
      }
    }

    // Role keyword coverage from real O*NET skills/knowledge/tasks
    var roleKws = (occ && occ.kw) ? occ.kw.slice(0, 12) : [];
    var hitKws = [];
    var missKws = [];
    roleKws.forEach(function (kw) {
      var tokens = kw.split(/\s+/).filter(function (t) { return t.length >= 4; });
      var matched = lower.indexOf(kw) !== -1 || (tokens.length > 0 && tokens.some(function (t) { return lower.indexOf(t) !== -1; }));
      if (matched) hitKws.push(kw);
      else missKws.push(kw);
    });
    var kwPct = roleKws.length ? Math.round((hitKws.length / roleKws.length) * 100) : 0;

    return {
      wordCount: wordCount,
      paceLabel: paceLabel,
      fillerTotal: fillerMatches.length,
      fillerCounts: fillerCounts,
      starChecks: starChecks,
      starScore: starScore,
      hitKws: hitKws,
      missKws: missKws,
      kwPct: kwPct
    };
  }

  function renderFeedback(fb, qObj, occ) {
    $('feedback-card').classList.remove('hidden');
    $('fb-overall-badge').textContent = 'STAR ' + fb.starScore + '/4 · ' + fb.kwPct + '% Role Keywords';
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
      $('answer-input').focus();
      return;
    }
    var qObj = session.questions[session.currentIndex];
    var elapsed = timerState.totalSec > 0 && timerState.startedAt
      ? Math.max(1, timerState.totalSec - timerState.leftSec)
      : 0;
    if (timerState.running) toggleTimer();

    var fb = analyzeAnswer(text, selectedOcc, elapsed);
    renderFeedback(fb, qObj, selectedOcc);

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
    if (persisted.history.length > 200) persisted.history.length = 200;
    saveState();
    if (isPro) renderHistoryTab();
  }

  function handleNextQuestion() {
    if (!session.questions.length) return;
    if (!isPro && session.currentIndex + 1 >= FREE_Q_LIMIT) {
      $('free-limit-gate').classList.remove('hidden');
      $('free-limit-gate').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    session.currentIndex = (session.currentIndex + 1) % session.questions.length;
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
      notice.textContent = 'Microphone notice (' + e.error + '). Check browser mic permissions or continue by typing.';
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
      var recStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: !!camStream });
      recChunks = [];
      mediaRecorder = new MediaRecorder(recStream);
      mediaRecorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      mediaRecorder.onstop = function () {
        recActive = false;
        $('btn-record').classList.remove('mic-live');
        $('btn-record').textContent = '⏺ Local Record';
        recStream.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(recChunks, { type: mediaRecorder.mimeType || 'video/webm' });
        var url = URL.createObjectURL(blob);
        $('rec-playback-video').src = url;
        $('rec-download-link').href = url;
        $('local-recording-playback').classList.remove('hidden');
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
          persisted.favorites.splice(parseInt(btn.getAttribute('data-del-fav'), 10), 1);
          saveState();
          renderHistoryTab();
        });
      });
    }

    var histWrap = $('history-list');
    if (!persisted.history.length) {
      histWrap.innerHTML = '<p style="font-size:0.88rem;color:var(--muted);">No analyzed answers yet. Complete a question in Mock Interview mode and click "Analyze Answer" to log your progress.</p>';
    } else {
      histWrap.innerHTML = persisted.history.slice(0, 30).map(function (h) {
        var dt = new Date(h.date).toLocaleString();
        return '<div class="history-item">' +
          '<div class="history-head"><div><strong>' + esc(h.roleTitle) + '</strong> <span style="font-size:0.78rem;color:var(--muted);margin-left:6px;">' + esc(dt) + '</span></div>' +
          '<div class="tag-list" style="margin-top:0;"><span class="tag tag-teal">STAR ' + h.starScore + '/4</span><span class="tag">' + h.kwPct + '% Skills</span><span class="tag">' + h.wordCount + ' words</span><span class="tag">' + h.fillerTotal + ' fillers</span></div></div>' +
          '<p style="margin-top:8px;font-weight:700;font-size:0.9rem;">' + esc(h.question) + '</p>' +
          '<p style="margin-top:4px;font-size:0.85rem;color:var(--ink-2);">' + esc(h.answer.slice(0, 260)) + (h.answer.length > 260 ? '…' : '') + '</p>' +
        '</div>';
      }).join('');
    }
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

      '<div class="prep-sheet-sec"><h3>6 Smart Questions to Ask the Interviewer</h3>' +
        '<ul class="mini-list">' + INTERVIEWER_QUESTIONS.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' +
      '</div>' +

      '<p style="margin-top:18px;font-size:0.74rem;color:var(--muted);">Includes information from the O*NET® 31.1 Database (December 2026) by USDOL/ETA under CC BY 4.0, adapted by Muck &amp; Co LLC. USDOL/ETA has not approved, endorsed, or tested these modifications.</p>';
  }

  /* Tabs & Modals */
  function switchTab(tabName) {
    document.querySelectorAll('.sa-tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === tabName);
    });
    ['setup', 'practice', 'history', 'prepsheet'].forEach(function (id) {
      var el = $('panel-' + id);
      if (el) el.classList.toggle('hidden', id !== tabName);
    });
    if (tabName === 'history') renderHistoryTab();
    if (tabName === 'prepsheet') renderPrepSheet();
  }

  function openModal(id) {
    var m = $(id);
    if (!m) return;
    if (id === 'modal-pro') renderProCheckoutArea();
    m.classList.remove('hidden');
  }
  function closeModal(id) {
    var m = $(id);
    if (m) m.classList.add('hidden');
  }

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
    reader.onload = function () {
      try {
        var obj = JSON.parse(String(reader.result || '{}'));
        var d = obj.data || obj;
        if (!Array.isArray(d.history)) throw new Error('Invalid backup format');
        persisted.history = d.history;
        persisted.favorites = Array.isArray(d.favorites) ? d.favorites : [];
        if (d.freeRoleCode) { persisted.freeRoleCode = d.freeRoleCode; persisted.freeRoleTitle = d.freeRoleTitle || ''; }
        saveState();
        renderHistoryTab();
        var st = $('backup-status');
        if (st) { st.textContent = 'Restored ' + persisted.history.length + ' history entries and ' + persisted.favorites.length + ' favorites.'; st.className = 'status-msg ok'; }
      } catch (e) {
        var stErr = $('backup-status');
        if (stErr) { stErr.textContent = 'Could not read backup file. Make sure it is a SharpAnswer JSON export.'; stErr.className = 'status-msg err'; }
      }
    };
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
      if (idx >= 0) persisted.favorites.splice(idx, 1);
      else persisted.favorites.unshift({ roleCode: session.roleCode, roleTitle: session.roleTitle, cat: qObj.cat, q: qObj.q, source: qObj.source });
      saveState();
      updateFavButton(qObj);
      renderHistoryTab();
    });

    // History & Prep & Backup
    $('btn-clear-history').addEventListener('click', function () {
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

    if (!localStorage.getItem(ONBOARD_KEY) && !urlCode) {
      // Show onboarding subtly only if user clicks or first visit? Keep first visit super clean—no blocking overlay on initial load so visitors can search immediately!
    }
  }

  init().catch(function (err) {
    console.error('SharpAnswer init error:', err);
  });
})();
