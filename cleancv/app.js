/* CleanCV — browser-local ATS resume and cover letter builder. */
(function () {
  'use strict';

  var CFG = window.CLEANCV_CONFIG || {};
  var STORE = 'cleancv.v1';
  var PRO_KEY = 'cleancv.pro';
  var FREE_LIMIT = CFG.FREE_SAVED_VERSIONS || 1;
  var PAY_LINK = CFG.STRIPE_PAYMENT_LINK || '';
  var HASHES = CFG.PRO_UNLOCK_CODE_HASHES || [];
  var FREE_FOOTER = CFG.FREE_FOOTER || 'Built with CleanCV Free';

  var TEMPLATES = [
    { id: 'classic', name: 'Classic ATS', pro: false },
    { id: 'exec', name: 'Modern Executive', pro: true },
    { id: 'tech', name: 'Tech & Engineering', pro: true },
    { id: 'trades', name: 'Trades & Operations', pro: true },
    { id: 'compact', name: 'Compact 1-Page', pro: true }
  ];

  var STOP = {};
  ('a an the and or but if then than so of to in on for with at by from as is are was were be been being this that these those it its you your we our they their i me my he she his her not no yes can will would should could may might must do does did done have has had having about into over under after before between through during without within per via using use used able across also any all each more most other such only own same too very just both few up out off again further once here there when where why how what which who whom whose am been being job role work working position candidate candidates company team teams including include includes required requirements requirement preferred preference responsibilities responsibility duties duty looking seek seeking join opportunity opportunities please apply applicant applicants year years experience experienced strong excellent good great well ability skills skill knowledge plus etc eg ie new one two day days week weeks month months time full part based need needs needed must').split(/\s+/).forEach(function (w) { STOP[w] = 1; });

  var $ = function (id) { return document.getElementById(id); };
  var uid = function () { return 'id' + Math.random().toString(36).slice(2, 9); };

  function sampleResume() {
    return {
      fullName: 'Jordan Hale',
      title: 'Operations Manager',
      email: 'jordan.hale@email.com',
      phone: '(248) 555-0148',
      location: 'White Lake, MI',
      url: 'linkedin.com/in/jordanhale',
      summary: 'Operations manager and project coordinator with 8 years leading field crews, schedules, and customer handoffs for commercial and residential jobs. Known for clear scopes, on-time closeouts, and calm communication with clients and subcontractors.',
      experience: [
        {
          id: uid(),
          role: 'Operations Manager',
          company: 'Northline Field Services',
          location: 'Pontiac, MI',
          start: 'Mar 2021',
          end: 'Present',
          bullets: 'Scheduled 12 technicians across service and install work, raising on-time arrivals from 81% to 94%.\nBuilt estimate-to-invoice checklists that cut billing delays by 6 days.\nCoordinated vendors, permits, and customer updates for jobs up to $180,000.'
        },
        {
          id: uid(),
          role: 'Project Coordinator',
          company: 'Harbor & Pine Contractors',
          location: 'Troy, MI',
          start: 'Jun 2018',
          end: 'Feb 2021',
          bullets: 'Tracked materials, change orders, and daily logs for 30+ active projects.\nPrepared weekly progress reports for project managers and homeowners.\nResolved scheduling conflicts with suppliers before they reached the job site.'
        },
        {
          id: uid(),
          role: 'Field Supervisor',
          company: 'Lakeshore Maintenance Co.',
          location: 'Waterford, MI',
          start: 'May 2016',
          end: 'May 2018',
          bullets: 'Led a 4-person crew on commercial maintenance and punch-list work.\nCompleted safety briefings and documented site issues the same day.'
        }
      ],
      education: [
        { id: uid(), school: 'Oakland Community College', degree: 'A.A.S., Construction Management', location: 'Auburn Hills, MI', year: '2016', details: '' }
      ],
      skills: ['Project scheduling', 'Crew coordination', 'Estimating', 'Vendor management', 'Customer communication', 'Microsoft Excel', 'Job costing', 'Safety compliance'],
      certifications: [
        { id: uid(), name: 'OSHA 30-Hour Construction', issuer: 'OSHA', year: '2022' },
        { id: uid(), name: 'First Aid / CPR', issuer: 'American Red Cross', year: '2024' }
      ],
      projects: [
        { id: uid(), name: 'Service dispatch board', description: 'Replaced a whiteboard schedule with a shared sheet the office and field leads both used.' }
      ]
    };
  }

  function sampleCover() {
    return {
      company: 'Red Oak Facilities',
      manager: 'Hiring Manager',
      role: 'Operations Manager',
      date: 'January 6, 2027',
      p1: 'I am applying for the Operations Manager role at Red Oak Facilities. I have spent the last eight years coordinating field crews, schedules, and customer communication, and I would bring that same steady follow-through to your team.',
      p2: 'In my current role at Northline Field Services, I schedule 12 technicians and keep jobs moving from estimate to invoice. I raised on-time arrivals from 81% to 94% and shortened billing delays by six days with a simple closeout checklist. Before that, I coordinated materials, change orders, and weekly reports across more than 30 active projects.',
      p3: 'I would welcome a conversation about how I can help Red Oak keep crews, customers, and paperwork aligned. Thank you for your time and consideration.'
    };
  }

  function blankResume() {
    return { fullName: '', title: '', email: '', phone: '', location: '', url: '', summary: '', experience: [], education: [], skills: [], certifications: [], projects: [] };
  }

  function blankCover() {
    return { company: '', manager: '', role: '', date: '', p1: '', p2: '', p3: '' };
  }

  var state = {
    pro: false,
    doc: 'resume',
    template: 'classic',
    activeId: null,
    versions: [],
    draft: { resume: sampleResume(), cover: sampleCover() },
    jd: ''
  };

  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || !data.draft) return false;
      state.versions = Array.isArray(data.versions) ? data.versions : [];
      state.activeId = data.activeId || null;
      state.template = data.template || 'classic';
      state.draft = data.draft;
      state.jd = data.jd || '';
      if (!state.draft.resume) state.draft.resume = sampleResume();
      if (!state.draft.cover) state.draft.cover = sampleCover();
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        versions: state.versions,
        activeId: state.activeId,
        template: state.template,
        draft: state.draft,
        jd: state.jd
      }));
    } catch (e) {}
  }

  function isPro() {
    return !!state.pro || localStorage.getItem(PRO_KEY) === '1';
  }

  function setPro(on) {
    state.pro = !!on;
    if (on) localStorage.setItem(PRO_KEY, '1');
    updateProButton();
    if (isPro()) scheduleReviewPrompt(3500);
  }

  function updateProButton() {
    $('btn-pro').textContent = isPro() ? 'Pro unlocked' : 'Pro · $9';
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function lines(text) {
    return String(text || '').split(/\n/).map(function (l) { return l.replace(/^\s*[-•*]\s*/, '').trim(); }).filter(Boolean);
  }

  function contactLine(r) {
    return [r.email, r.phone, r.location, r.url].filter(Boolean).join('  ·  ');
  }

  function dates(a, b) {
    if (a && b) return a + ' – ' + b;
    return a || b || '';
  }

  function section(title, inner) {
    if (!inner) return '';
    return '<h2>' + esc(title) + '</h2>' + inner;
  }

  function jobsHtml(list) {
    return (list || []).map(function (job) {
      var bullets = lines(job.bullets);
      return '<div class="job"><div class="job-head"><strong>' + esc(job.role || 'Role') + (job.company ? ', ' + esc(job.company) : '') + '</strong><span>' + esc(dates(job.start, job.end)) + '</span></div>' +
        (job.location ? '<div class="muted">' + esc(job.location) + '</div>' : '') +
        (bullets.length ? '<ul>' + bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' : '') +
        '</div>';
    }).join('');
  }

  function eduHtml(list) {
    return (list || []).map(function (ed) {
      return '<div class="job"><div class="job-head"><strong>' + esc(ed.degree || ed.school || '') + '</strong><span>' + esc(ed.year || '') + '</span></div>' +
        '<div>' + esc([ed.school, ed.location].filter(Boolean).join(' · ')) + '</div>' +
        (ed.details ? '<p>' + esc(ed.details) + '</p>' : '') + '</div>';
    }).join('');
  }

  function certHtml(list) {
    return (list || []).map(function (c) {
      return '<p><strong>' + esc(c.name) + '</strong>' + (c.issuer ? ' — ' + esc(c.issuer) : '') + (c.year ? ' (' + esc(c.year) + ')' : '') + '</p>';
    }).join('');
  }

  function projHtml(list) {
    return (list || []).map(function (p) {
      return '<p><strong>' + esc(p.name) + '</strong>' + (p.description ? ' — ' + esc(p.description) : '') + '</p>';
    }).join('');
  }

  function skillsHtml(skills) {
    if (!skills || !skills.length) return '';
    return '<p>' + skills.map(esc).join(' · ') + '</p>';
  }

  function resumeHtml(r, template, forExport) {
    var head = '<h1>' + esc(r.fullName || 'Your Name') + '</h1>' +
      (r.title ? '<p class="role-title">' + esc(r.title) + '</p>' : '') +
      (contactLine(r) ? '<p class="contact">' + esc(contactLine(r)) + '</p>' : '');
    if (template === 'exec') head += '<div class="accent"></div>';

    var summary = section('Professional Summary', r.summary ? '<p>' + esc(r.summary) + '</p>' : '');
    var exp = section('Work Experience', jobsHtml(r.experience));
    var edu = section('Education', eduHtml(r.education));
    var skills = section('Skills', skillsHtml(r.skills));
    var certs = section('Certifications', certHtml(r.certifications));
    var projects = section('Projects', projHtml(r.projects));

    var body;
    if (template === 'tech') body = skills + summary + exp + projects + edu + certs;
    else if (template === 'trades') body = certs + summary + exp + skills + edu + projects;
    else body = summary + exp + edu + skills + certs + projects;

    var foot = '';
    if (!isPro() && !forExport) foot = '<p class="free-foot">' + esc(FREE_FOOTER) + '</p>';
    if (!isPro() && forExport === 'print-free') foot = '<p class="free-foot">' + esc(FREE_FOOTER) + '</p>';
    return head + body + foot;
  }

  function coverHtml(r, c, forPrint) {
    var sender = '<h1>' + esc(r.fullName || 'Your Name') + '</h1>' +
      (contactLine(r) ? '<p class="contact">' + esc(contactLine(r)) + '</p>' : '');
    var meta = (c.date ? '<p>' + esc(c.date) + '</p>' : '') +
      (c.manager ? '<p>' + esc(c.manager) + '</p>' : '') +
      (c.company ? '<p>' + esc(c.company) + '</p>' : '') +
      (c.role ? '<p>Re: ' + esc(c.role) + '</p>' : '');
    var greet = '<p>Dear ' + esc(c.manager || 'Hiring Manager') + ',</p>';
    var paras = [c.p1, c.p2, c.p3].filter(Boolean).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    var close = '<p>Sincerely,<br>' + esc(r.fullName || '') + '</p>';
    var foot = '';
    if (!isPro() && forPrint) foot = '<p class="free-foot">' + esc(FREE_FOOTER) + '</p>';
    return '<div class="letter">' + sender + meta + greet + paras + close + foot + '</div>';
  }

  function renderPreview() {
    var el = $('preview');
    var tpl = state.template || 'classic';
    el.className = 'paper tpl-' + tpl;
    if (state.doc === 'cover') el.innerHTML = coverHtml(state.draft.resume, state.draft.cover, false);
    else el.innerHTML = resumeHtml(state.draft.resume, tpl, false);
  }

  function fillForm() {
    var r = state.draft.resume;
    $('f-name').value = r.fullName || '';
    $('f-title').value = r.title || '';
    $('f-email').value = r.email || '';
    $('f-phone').value = r.phone || '';
    $('f-location').value = r.location || '';
    $('f-url').value = r.url || '';
    $('f-summary').value = r.summary || '';
    $('f-skills').value = (r.skills || []).join(', ');
    renderRoles();
    renderEdu();
    renderCerts();
    renderProjects();
    renderSkillChips();
    var c = state.draft.cover;
    $('c-company').value = c.company || '';
    $('c-manager').value = c.manager || '';
    $('c-role').value = c.role || '';
    $('c-date').value = c.date || '';
    $('c-p1').value = c.p1 || '';
    $('c-p2').value = c.p2 || '';
    $('c-p3').value = c.p3 || '';
    $('jd').value = state.jd || '';
  }

  function renderRoles() {
    var box = $('roles');
    box.innerHTML = '';
    (state.draft.resume.experience || []).forEach(function (job, i) {
      var d = document.createElement('div');
      d.className = 'block';
      d.innerHTML =
        '<div class="grid2">' +
        '<label>Role<input data-k="role" value="' + esc(job.role) + '"></label>' +
        '<label>Company<input data-k="company" value="' + esc(job.company) + '"></label>' +
        '<label>Location<input data-k="location" value="' + esc(job.location) + '"></label>' +
        '<label>Start<input data-k="start" value="' + esc(job.start) + '"></label>' +
        '<label>End<input data-k="end" value="' + esc(job.end) + '"></label>' +
        '</div>' +
        '<label>Bullet points <span class="hint">one per line</span><textarea data-k="bullets" rows="3">' + esc(job.bullets) + '</textarea></label>' +
        '<div class="block-actions">' +
        '<button type="button" class="btn btn-ghost btn-small" data-act="up">Up</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-act="down">Down</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-act="del">Remove</button>' +
        '</div>';
      d.addEventListener('input', function (ev) {
        var k = ev.target.getAttribute('data-k');
        if (!k) return;
        job[k] = ev.target.value;
        changed();
      });
      d.addEventListener('click', function (ev) {
        var act = ev.target.getAttribute('data-act');
        if (!act) return;
        var arr = state.draft.resume.experience;
        if (act === 'del') arr.splice(i, 1);
        if (act === 'up' && i > 0) { var t = arr[i - 1]; arr[i - 1] = arr[i]; arr[i] = t; }
        if (act === 'down' && i < arr.length - 1) { var u = arr[i + 1]; arr[i + 1] = arr[i]; arr[i] = u; }
        renderRoles();
        changed();
      });
      box.appendChild(d);
    });
  }

  function renderSimpleList(boxId, arr, fields) {
    var box = $(boxId);
    box.innerHTML = '';
    (arr || []).forEach(function (item, i) {
      var d = document.createElement('div');
      d.className = 'block';
      d.innerHTML = '<div class="grid2">' + fields.map(function (f) {
        var tag = f.area ? 'textarea' : 'input';
        var val = esc(item[f.key] || '');
        if (f.area) return '<label>' + f.label + '<textarea data-k="' + f.key + '" rows="2">' + val + '</textarea></label>';
        return '<label>' + f.label + '<input data-k="' + f.key + '" value="' + val + '"></label>';
      }).join('') + '</div>' +
        '<div class="block-actions"><button type="button" class="btn btn-ghost btn-small" data-act="del">Remove</button></div>';
      d.addEventListener('input', function (ev) {
        var k = ev.target.getAttribute('data-k');
        if (!k) return;
        item[k] = ev.target.value;
        changed();
      });
      d.addEventListener('click', function (ev) {
        if (ev.target.getAttribute('data-act') !== 'del') return;
        arr.splice(i, 1);
        renderSimpleList(boxId, arr, fields);
        changed();
      });
      box.appendChild(d);
    });
  }

  function renderEdu() {
    renderSimpleList('education', state.draft.resume.education, [
      { key: 'school', label: 'School' },
      { key: 'degree', label: 'Degree' },
      { key: 'location', label: 'Location' },
      { key: 'year', label: 'Year' },
      { key: 'details', label: 'Details', area: true }
    ]);
  }
  function renderCerts() {
    renderSimpleList('certs', state.draft.resume.certifications, [
      { key: 'name', label: 'Certification' },
      { key: 'issuer', label: 'Issuer' },
      { key: 'year', label: 'Year' }
    ]);
  }
  function renderProjects() {
    renderSimpleList('projects', state.draft.resume.projects, [
      { key: 'name', label: 'Project' },
      { key: 'description', label: 'Description', area: true }
    ]);
  }

  function parseSkills(text) {
    return String(text || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function renderSkillChips() {
    $('skill-chips').innerHTML = (state.draft.resume.skills || []).map(function (s) {
      return '<span class="chip">' + esc(s) + '</span>';
    }).join('');
  }

  function notifyAssist() {
    if (typeof window.CleanCVOnResumeChange === 'function') {
      try { window.CleanCVOnResumeChange(); } catch (e) {}
    }
  }

  function changed() {
    renderPreview();
    runChecker();
    saveStore();
    $('saved-note').textContent = 'Saved on this device';
    notifyAssist();
  }

  function bindBasics() {
    var map = {
      'f-name': 'fullName', 'f-title': 'title', 'f-email': 'email', 'f-phone': 'phone',
      'f-location': 'location', 'f-url': 'url', 'f-summary': 'summary'
    };
    Object.keys(map).forEach(function (id) {
      $(id).addEventListener('input', function () {
        state.draft.resume[map[id]] = $(id).value;
        changed();
      });
    });
    $('f-skills').addEventListener('input', function () {
      state.draft.resume.skills = parseSkills($('f-skills').value);
      renderSkillChips();
      changed();
    });
    ['c-company', 'c-manager', 'c-role', 'c-date', 'c-p1', 'c-p2', 'c-p3'].forEach(function (id) {
      var key = id.slice(2);
      $(id).addEventListener('input', function () {
        state.draft.cover[key] = $(id).value;
        changed();
      });
    });
    $('jd').addEventListener('input', function () {
      state.jd = $('jd').value;
      runChecker();
      saveStore();
      notifyAssist();
    });
  }

  function resumePlainText() {
    var r = state.draft.resume;
    var out = [];
    out.push(r.fullName || '');
    if (r.title) out.push(r.title);
    if (contactLine(r)) out.push(contactLine(r));
    out.push('');
    if (r.summary) { out.push('PROFESSIONAL SUMMARY'); out.push(r.summary); out.push(''); }
    if ((r.experience || []).length) {
      out.push('WORK EXPERIENCE');
      r.experience.forEach(function (job) {
        out.push([job.role, job.company].filter(Boolean).join(', ') + (dates(job.start, job.end) ? ' | ' + dates(job.start, job.end) : ''));
        if (job.location) out.push(job.location);
        lines(job.bullets).forEach(function (b) { out.push('- ' + b); });
        out.push('');
      });
    }
    if ((r.education || []).length) {
      out.push('EDUCATION');
      r.education.forEach(function (ed) {
        out.push([ed.degree, ed.school, ed.year].filter(Boolean).join(' | '));
        if (ed.details) out.push(ed.details);
      });
      out.push('');
    }
    if ((r.skills || []).length) { out.push('SKILLS'); out.push(r.skills.join(', ')); out.push(''); }
    if ((r.certifications || []).length) {
      out.push('CERTIFICATIONS');
      r.certifications.forEach(function (c) { out.push([c.name, c.issuer, c.year].filter(Boolean).join(' | ')); });
      out.push('');
    }
    if ((r.projects || []).length) {
      out.push('PROJECTS');
      r.projects.forEach(function (p) { out.push([p.name, p.description].filter(Boolean).join(' — ')); });
    }
    return out.join('\n').trim() + '\n';
  }

  function coverPlainText() {
    var r = state.draft.resume;
    var c = state.draft.cover;
    return [r.fullName, contactLine(r), '', c.date, c.manager, c.company, c.role ? 'Re: ' + c.role : '', '', 'Dear ' + (c.manager || 'Hiring Manager') + ',', '', c.p1, '', c.p2, '', c.p3, '', 'Sincerely,', r.fullName].filter(function (x, i, a) { return x || a[i - 1]; }).join('\n');
  }

  function tokenize(text) {
    return String(text || '').toLowerCase().match(/[a-z][a-z0-9+#.]{1,}/g) || [];
  }

  function keywordsFrom(text) {
    var freq = {};
    tokenize(text).forEach(function (w) {
      var clean = w.replace(/\.+$/, '');
      if (clean.length < 3 || STOP[clean]) return;
      freq[clean] = (freq[clean] || 0) + 1;
    });
    return Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a] || a.localeCompare(b); }).slice(0, 36);
  }

  function resumeHaystack() {
    return resumePlainText().toLowerCase();
  }

  function hasKeyword(hay, kw) {
    var re = new RegExp('(^|[^a-z0-9])' + kw.replace(/[+.]/g, '\\$&') + '([^a-z0-9]|$)');
    return re.test(hay);
  }

  function runChecker() {
    var jd = $('jd').value || '';
    var keys = keywordsFrom(jd);
    var matchedEl = $('matched');
    var missingEl = $('missing');
    if (!jd.trim() || !keys.length) {
      $('score').textContent = '—';
      $('score-label').textContent = 'Paste a job description to see your match.';
      $('score-bar').style.width = '0%';
      matchedEl.innerHTML = '';
      missingEl.innerHTML = '';
      return { score: 0, matched: [], missing: [] };
    }
    var hay = resumeHaystack();
    var matched = [];
    var missing = [];
    keys.forEach(function (k) {
      if (hasKeyword(hay, k)) matched.push(k);
      else missing.push(k);
    });
    var score = Math.round((matched.length / keys.length) * 100);
    $('score').textContent = score + '%';
    $('score-label').textContent = matched.length + ' of ' + keys.length + ' job keywords appear in this resume.';
    $('score-bar').style.width = score + '%';
    matchedEl.innerHTML = matched.map(function (k) { return '<span class="chip ok">' + esc(k) + '</span>'; }).join('') || '<span class="hint">None yet</span>';
    missingEl.innerHTML = missing.map(function (k) { return '<span class="chip miss">' + esc(k) + '</span>'; }).join('') || '<span class="hint">None missing</span>';
    return { score: score, matched: matched, missing: missing };
  }

  function renderTemplates() {
    var sel = $('template-select');
    sel.innerHTML = TEMPLATES.map(function (t) {
      var lock = t.pro && !isPro() ? ' (Pro)' : '';
      return '<option value="' + t.id + '">' + esc(t.name) + lock + '</option>';
    }).join('');
    sel.value = state.template;
  }

  function renderVersions() {
    var sel = $('version-select');
    var opts = '<option value="">Current draft</option>';
    state.versions.forEach(function (v) {
      opts += '<option value="' + esc(v.id) + '">' + esc(v.name) + '</option>';
    });
    sel.innerHTML = opts;
    sel.value = state.activeId || '';
  }

  function setDoc(doc) {
    state.doc = doc;
    $('tab-resume').classList.toggle('active', doc === 'resume');
    $('tab-cover').classList.toggle('active', doc === 'cover');
    $('tab-resume').setAttribute('aria-selected', doc === 'resume' ? 'true' : 'false');
    $('tab-cover').setAttribute('aria-selected', doc === 'cover' ? 'true' : 'false');
    $('editor-resume').classList.toggle('hidden', doc !== 'resume');
    $('editor-cover').classList.toggle('hidden', doc !== 'cover');
    renderPreview();
  }

  var purchaseTracked = false;
  function trackCheckout() {
    try {
      if (typeof gtag === 'function') {
        gtag('event', 'begin_checkout', { currency: 'USD', value: 9, items: [{ item_id: 'cleancv_pro', item_name: 'CleanCV Pro' }] });
      }
    } catch (e) { /* Analytics must not interrupt checkout. */ }
  }
  function trackPurchase() {
    try {
      var key = 'cleancv.purchaseTracked';
      var seen = purchaseTracked;
      try { seen = seen || sessionStorage.getItem(key) === '1'; } catch (e) {}
      if (seen) return;
      if (typeof gtag === 'function') {
        gtag('event', 'purchase', { currency: 'USD', value: 9, transaction_id: 'cleancv_' + Date.now(), items: [{ item_id: 'cleancv_pro', item_name: 'CleanCV Pro' }] });
        purchaseTracked = true;
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
      }
    } catch (e) { /* Analytics must not interrupt unlocking. */ }
  }

  function openPro(reason) {
    if (isPro()) { showUnlockBanner(getProCode()); $('saved-note').textContent = 'Pro unlocked — restore code shown above'; return; }
    $('pro-reason').textContent = reason || 'Unlock all 5 ATS templates, clean PDF and Word exports, the cover letter PDF, and unlimited saved versions. No subscription.';
    $('unlock-msg').textContent = '';
    $('unlock-msg').className = 'unlock-msg';
    var link = $('stripe-link');
    if (PAY_LINK && PAY_LINK.indexOf('https://buy.stripe.com/') === 0) {
      link.href = PAY_LINK;
      link.classList.remove('hidden');
    }
    $('pro-modal').classList.remove('hidden');
  }

  function closePro() { $('pro-modal').classList.add('hidden'); }

  async function sha256(text) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  var PRO_CODE_KEY = 'cleancv_pro_code';
  function getProCode() { try { return localStorage.getItem(PRO_CODE_KEY) || ''; } catch (e) { return ''; } }
  function showUnlockBanner(code) {
    var b = $('unlock-banner'), el = $('saved-unlock-code');
    var c = String(code || getProCode() || '').trim().toUpperCase();
    if (!b || !el || !c) return;
    el.textContent = c;
    b.hidden = false;
  }
  async function tryUnlock(code) {
    var normalized = String(code || '').trim().toUpperCase();
    if (!normalized) return false;
    var hash = await sha256(normalized);
    if (HASHES.indexOf(hash) === -1) return false;
    try { localStorage.setItem(PRO_CODE_KEY, normalized); } catch (e) {}
    setPro(true);
    renderTemplates();
    renderPreview();
    showUnlockBanner(normalized);
    return true;
  }

  async function handleUrlUnlock() {
    var params = new URLSearchParams(location.search);
    var code = params.get('unlock');
    if (!code) return;
    var ok = await tryUnlock(code);
    if (ok) {
      params.delete('unlock');
      var qs = params.toString();
      history.replaceState({}, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
      $('saved-note').textContent = 'Pro unlocked';
      trackPurchase();
    }
  }

  function currentTemplateAllowed() {
    var t = TEMPLATES.filter(function (x) { return x.id === state.template; })[0];
    return !t || !t.pro || isPro();
  }

  function buildPrintHtml(clean) {
    var tpl = currentTemplateAllowed() ? state.template : 'classic';
    var inner;
    if (state.doc === 'cover') inner = coverHtml(state.draft.resume, state.draft.cover, !clean);
    else inner = resumeHtml(state.draft.resume, tpl, clean ? true : 'print-free');
    return '<article class="paper tpl-' + tpl + '">' + inner + '</article>';
  }

  function doPrint(clean) {
    $('print-root').innerHTML = buildPrintHtml(clean);
    window.print();
  }

  function downloadBlob(filename, mime, text) {
    var blob = new Blob([text], { type: mime });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    return blob;
  }

  function wordDocument() {
    var tpl = currentTemplateAllowed() ? state.template : 'classic';
    var inner = state.doc === 'cover'
      ? coverHtml(state.draft.resume, state.draft.cover, false)
      : resumeHtml(state.draft.resume, tpl, true);
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>CleanCV</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->' +
      '<style>body{font-family:Calibri,Arial,sans-serif;color:#1a1a1a;} h1{font-size:22pt;margin:0;} h2{font-size:12pt;text-transform:uppercase;border-bottom:1px solid #222;} p,li{font-size:11pt;} .free-foot{display:none;}</style>' +
      '</head><body>' + inner + '</body></html>';
  }

  function saveVersion(asNew) {
    var name = '';
    if (!asNew && state.activeId) {
      var existing = state.versions.filter(function (v) { return v.id === state.activeId; })[0];
      if (existing) {
        existing.resume = JSON.parse(JSON.stringify(state.draft.resume));
        existing.cover = JSON.parse(JSON.stringify(state.draft.cover));
        existing.template = state.template;
        existing.updatedAt = Date.now();
        saveStore();
        renderVersions();
        $('saved-note').textContent = 'Version saved';
        return;
      }
    }
    if (!isPro() && state.versions.length >= FREE_LIMIT) {
      openPro('Free includes 1 saved resume version. Pro unlocks unlimited saved versions for $9 once.');
      return;
    }
    name = window.prompt('Name this version', state.draft.resume.title || 'My resume');
    if (name == null) return;
    name = String(name).trim() || 'Untitled resume';
    var v = {
      id: uid(),
      name: name,
      template: state.template,
      updatedAt: Date.now(),
      resume: JSON.parse(JSON.stringify(state.draft.resume)),
      cover: JSON.parse(JSON.stringify(state.draft.cover))
    };
    state.versions.push(v);
    state.activeId = v.id;
    saveStore();
    renderVersions();
    $('saved-note').textContent = 'Version saved';
  }

  function loadVersion(id) {
    if (!id) { state.activeId = null; return; }
    var v = state.versions.filter(function (x) { return x.id === id; })[0];
    if (!v) return;
    state.activeId = v.id;
    state.draft.resume = JSON.parse(JSON.stringify(v.resume || blankResume()));
    state.draft.cover = JSON.parse(JSON.stringify(v.cover || blankCover()));
    if (v.template) state.template = v.template;
    fillForm();
    renderTemplates();
    renderVersions();
    renderPreview();
    runChecker();
    saveStore();
  }

  function bindActions() {
    $('btn-sample').addEventListener('click', function () {
      state.draft.resume = sampleResume();
      state.draft.cover = sampleCover();
      fillForm();
      changed();
      $('saved-note').textContent = 'Sample loaded';
      notifyAssist();
    });
    $('btn-cover-sample').addEventListener('click', function () {
      state.draft.cover = sampleCover();
      if (!state.draft.cover.role) state.draft.cover.role = state.draft.resume.title || '';
      fillForm();
      changed();
    });
    $('btn-add-role').addEventListener('click', function () {
      state.draft.resume.experience.push({ id: uid(), role: '', company: '', location: '', start: '', end: '', bullets: '' });
      renderRoles();
      changed();
    });
    $('btn-add-edu').addEventListener('click', function () {
      state.draft.resume.education.push({ id: uid(), school: '', degree: '', location: '', year: '', details: '' });
      renderEdu();
      changed();
    });
    $('btn-add-cert').addEventListener('click', function () {
      state.draft.resume.certifications.push({ id: uid(), name: '', issuer: '', year: '' });
      renderCerts();
      changed();
    });
    $('btn-add-project').addEventListener('click', function () {
      state.draft.resume.projects.push({ id: uid(), name: '', description: '' });
      renderProjects();
      changed();
    });
    $('template-select').addEventListener('change', function () {
      var id = $('template-select').value;
      var t = TEMPLATES.filter(function (x) { return x.id === id; })[0];
      if (t && t.pro && !isPro()) {
        openPro('“' + t.name + '” is a Pro template. You can preview it now. Clean export of Pro templates unlocks for $9 once.');
      }
      state.template = id;
      renderPreview();
      saveStore();
    });
    $('tab-resume').addEventListener('click', function () { setDoc('resume'); });
    $('tab-cover').addEventListener('click', function () { setDoc('cover'); });
    if ($('btn-copy-code')) $('btn-copy-code').addEventListener('click', function () {
      var c = getProCode();
      if (c && navigator.clipboard) navigator.clipboard.writeText(c).then(function () { $('saved-note').textContent = 'Unlock code copied'; }).catch(function () {});
    });
    if ($('btn-copy-restore')) $('btn-copy-restore').addEventListener('click', function () {
      var c = getProCode();
      if (c && navigator.clipboard) {
        var url = location.origin + location.pathname + '?unlock=' + encodeURIComponent(c);
        navigator.clipboard.writeText(url).then(function () { $('saved-note').textContent = 'Restore link copied — bookmark it for another device'; }).catch(function () {});
      }
    });
    if ($('btn-dismiss-unlock')) $('btn-dismiss-unlock').addEventListener('click', function () { $('unlock-banner').hidden = true; });
    $('btn-pro').addEventListener('click', function () { openPro(); });
    $('pro-close').addEventListener('click', closePro);
    $('stripe-link').addEventListener('click', trackCheckout);
    $('stripe-link').addEventListener('auxclick', function (ev) { if (ev.button === 1) trackCheckout(); });
    $('pro-modal').addEventListener('click', function (ev) { if (ev.target === $('pro-modal')) closePro(); });
    $('unlock-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var ok = await tryUnlock($('unlock-code').value);
      if (ok) {
        $('unlock-msg').textContent = 'Pro unlocked on this device.';
        $('unlock-msg').className = 'unlock-msg ok';
        setTimeout(closePro, 700);
      } else {
        $('unlock-msg').textContent = 'That code did not unlock Pro.';
        $('unlock-msg').className = 'unlock-msg';
      }
    });
    $('btn-copy').addEventListener('click', async function () {
      var text = state.doc === 'cover' ? coverPlainText() : resumePlainText();
      try {
        await navigator.clipboard.writeText(text);
        $('saved-note').textContent = 'Plain text copied';
      } catch (e) {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        $('saved-note').textContent = 'Plain text copied';
      }
    });
    $('btn-print').addEventListener('click', function () {
      if (state.doc === 'cover' && !isPro()) {
        openPro('Cover letter PDF export is part of Pro ($9 once). You can still preview the letter for free.');
        return;
      }
      if (state.doc === 'resume' && !currentTemplateAllowed() && isPro() === false) {
        // Free preview/print is allowed, but Pro templates print as Classic ATS so the free export stays the free template.
        var prev = state.template;
        state.template = 'classic';
        doPrint(false);
        state.template = prev;
        return;
      }
      doPrint(isPro());
    });
    $('btn-word').addEventListener('click', function () {
      if (!isPro()) {
        openPro('Word (.doc) export is part of Pro ($9 once, no subscription).');
        return;
      }
      var name = (state.draft.resume.fullName || 'CleanCV').replace(/[^a-z0-9]+/gi, '-');
      var suffix = state.doc === 'cover' ? '-cover-letter' : '-resume';
      downloadBlob(name + suffix + '.doc', 'application/msword', wordDocument());
    });
    $('btn-json').addEventListener('click', function () {
      if (!isPro()) {
        openPro('JSON backup and restore are part of Pro ($9 once).');
        return;
      }
      downloadBlob('cleancv-backup.json', 'application/json', JSON.stringify({
        app: 'CleanCV',
        exportedAt: new Date().toISOString(),
        draft: state.draft,
        versions: state.versions,
        template: state.template
      }, null, 2));
    });
    $('json-file').addEventListener('change', function () {
      if (!isPro()) {
        openPro('JSON backup and restore are part of Pro ($9 once).');
        $('json-file').value = '';
        return;
      }
      var file = $('json-file').files && $('json-file').files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result || '{}'));
          if (data.draft) state.draft = data.draft;
          if (Array.isArray(data.versions)) state.versions = data.versions;
          if (data.template) state.template = data.template;
          fillForm();
          renderTemplates();
          renderVersions();
          renderPreview();
          runChecker();
          saveStore();
          $('saved-note').textContent = 'Backup restored';
        } catch (e) {
          $('saved-note').textContent = 'Could not read that JSON file';
        }
      };
      reader.readAsText(file);
    });
    $('btn-save').addEventListener('click', function () { saveVersion(false); });
    $('btn-save-as').addEventListener('click', function () { saveVersion(true); });
    $('btn-delete-version').addEventListener('click', function () {
      if (!state.activeId) return;
      state.versions = state.versions.filter(function (v) { return v.id !== state.activeId; });
      state.activeId = null;
      saveStore();
      renderVersions();
      $('saved-note').textContent = 'Version deleted';
    });
    $('version-select').addEventListener('change', function () {
      loadVersion($('version-select').value);
    });
  }

  function init() {
    var had = loadStore();
    if (!had) {
      state.draft.resume = sampleResume();
      state.draft.cover = sampleCover();
    }
    state.pro = localStorage.getItem(PRO_KEY) === '1';
    if (!isPro() && TEMPLATES.some(function (t) { return t.id === state.template && t.pro; })) {
      // keep preview selection; export falls back to classic
    }
    fillForm();
    renderTemplates();
    renderVersions();
    bindBasics();
    bindActions();
    renderPreview();
    runChecker();
    updateProButton();
    if (!had) $('saved-note').textContent = 'Sample loaded';
    handleUrlUnlock();
    scheduleReviewPrompt(4000);
    window.CleanCV = {
      state: state,
      isPro: isPro,
      resumePlainText: resumePlainText,
      runChecker: runChecker,
      wordDocument: wordDocument,
      tryUnlock: tryUnlock,
      refresh: function () {
        fillForm();
        renderPreview();
        runChecker();
        saveStore();
        $('saved-note').textContent = 'Saved on this device';
        notifyAssist();
      },
      openPro: openPro
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* ---------------- Review prompt (Pro only) ----------------
     Small, dismissible "Enjoying it? Leave a review" card. Shown a few seconds after Pro is
     unlocked (code entry or ?unlock= redirect) and on later visits while Pro is active.
     The link comes from REVIEW_URL in config.js. Stores only one boolean dismiss/clicked flag. */
  var REVIEW_DONE_KEY = 'cleancv_review_prompt_done';
  var reviewTimer = null;
  function reviewDone() { try { return localStorage.getItem(REVIEW_DONE_KEY) === '1'; } catch (e) { return false; } }
  function markReviewDone() { try { localStorage.setItem(REVIEW_DONE_KEY, '1'); } catch (e) {} }
  function hideReviewPrompt() { var el = document.getElementById('review-prompt'); if (el && el.parentNode) el.parentNode.removeChild(el); }
  function showReviewPrompt() {
    var url = String(CFG.REVIEW_URL || '').trim();
    if (!url || !(isPro()) || reviewDone() || document.getElementById('review-prompt')) return;
    if (!document.getElementById('review-prompt-style')) {
      var st = document.createElement('style');
      st.id = 'review-prompt-style';
      st.textContent = '#review-prompt{position:fixed;right:14px;bottom:18px;z-index:35;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 28px);padding:10px 10px 10px 14px;background:var(--card, #fffdf8);color:var(--ink, #1b2421);border:1px solid var(--line, #e2d9cb);border-left:4px solid var(--green-2, #2f6b5a);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.16);font:inherit;font-size:.92rem}' +
        '#review-prompt span{font-weight:600}' +
        '#review-prompt .rp-link{display:inline-block;padding:7px 12px;border-radius:8px;background:var(--green-2, #2f6b5a);color:#fff;font-weight:700;text-decoration:none;white-space:nowrap}' +
        '#review-prompt .rp-close{background:none;border:0;color:inherit;font-size:1.3rem;line-height:1;padding:4px 6px;cursor:pointer;opacity:.7}' +
        '' +
        '@media print{#review-prompt{display:none!important}}';
      document.head.appendChild(st);
    }
    var box = document.createElement('div');
    box.id = 'review-prompt';
    box.className = 'review-prompt';
    box.setAttribute('role', 'status');
    var txt = document.createElement('span');
    txt.textContent = 'Enjoying it? Leave a review';
    var link = document.createElement('a');
    link.className = 'rp-link';
    link.href = url;
    link.textContent = 'Leave a review';
    if (/^https?:/i.test(url)) { link.target = '_blank'; link.rel = 'noopener'; }
    link.addEventListener('click', function () { markReviewDone(); setTimeout(hideReviewPrompt, 300); });
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'rp-close';
    close.setAttribute('aria-label', 'Dismiss review prompt');
    close.innerHTML = '&times;';
    close.addEventListener('click', function () { markReviewDone(); hideReviewPrompt(); });
    box.appendChild(txt); box.appendChild(link); box.appendChild(close);
    document.body.appendChild(box);
  }
  function scheduleReviewPrompt(delay) {
    if (!String(CFG.REVIEW_URL || '').trim() || !(isPro()) || reviewDone()) return;
    clearTimeout(reviewTimer);
    reviewTimer = setTimeout(showReviewPrompt, delay || 3500);
  }
})();
