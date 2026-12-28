/* CleanCV Assistant — Smart Checkup, Writing Helper, Guide & Support. 100% client-side. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function lines(text) {
    return String(text || '').split(/\n/).map(function (l) { return l.replace(/^\s*[-•*]\s*/, '').trim(); }).filter(Boolean);
  }

  function resume() {
    return (window.CleanCV && window.CleanCV.state && window.CleanCV.state.draft.resume) || {};
  }

  /* ---------- Content ---------- */
  var TRACKS = [
    {
      id: 'trades', name: 'Trades & Operations',
      summaries: [
        'Dependable [trade/role] with [X] years of hands-on experience in [residential/commercial] [type of work]. Known for safe work practices, clean job sites, and finishing projects on schedule. Holds [certification/license].',
        'Operations and field professional with [X] years coordinating crews, schedules, and materials for [industry] jobs. Skilled at [skill], [skill], and clear communication with customers and subcontractors.'
      ],
      bullets: [
        'Completed [number] [installs/repairs/service calls] per [week/month], finishing [X]% ahead of schedule.',
        'Maintained a [X]-day safety record by leading daily briefings and following [OSHA/company] standards.',
        'Reduced material waste by [X]% by improving [ordering/cutting/inventory] processes.',
        'Trained [number] new crew members on [equipment/procedures], cutting onboarding time by [X] days.'
      ]
    },
    {
      id: 'tech', name: 'Tech & Engineering',
      summaries: [
        '[Role] with [X] years building and supporting [web apps/systems/infrastructure] using [technology], [technology], and [technology]. Focused on reliable, well-tested code and clear documentation.',
        'Detail-oriented [engineer/developer/IT specialist] experienced in [area], [area], and troubleshooting production issues. Improved [performance/uptime/delivery speed] by [X]% in most recent role.'
      ],
      bullets: [
        'Built [feature/tool] with [technology], reducing [manual work/load time] by [X]%.',
        'Automated [deployment/testing/reporting] with [tool], saving the team about [number] hours per week.',
        'Resolved [number]+ support tickets per month with a [X]% first-contact resolution rate.',
        'Improved test coverage from [X]% to [Y]%, cutting production bugs by [Z]%.'
      ]
    },
    {
      id: 'office', name: 'Office & Admin',
      summaries: [
        'Organized administrative professional with [X] years supporting [office/department] operations, scheduling, and customer communication. Proficient in [Microsoft Office/Google Workspace] and [software].',
        'Reliable office coordinator skilled in calendar management, data entry, invoicing, and records. Known for accuracy, discretion, and keeping busy offices running smoothly.'
      ],
      bullets: [
        'Managed calendars and travel for [number] staff, scheduling [number]+ meetings per week without conflicts.',
        'Processed [number] invoices per month with [X]% accuracy.',
        'Reorganized digital filing for [department], cutting document retrieval time by [X]%.',
        'Greeted and directed [number]+ visitors and callers daily, improving front-desk response time.'
      ]
    },
    {
      id: 'sales', name: 'Sales & Customer Service',
      summaries: [
        'Customer-focused [sales/service] professional with [X] years helping customers find the right solution. Consistently met or exceeded targets, including [achievement].',
        'Friendly, persistent [sales associate/account representative] skilled in [prospecting/upselling/conflict resolution]. Built repeat business through attentive follow-up and clear communication.'
      ],
      bullets: [
        'Exceeded monthly sales quota by [X]% for [number] consecutive months.',
        'Resolved [number]+ customer inquiries per day with a [X]% satisfaction rating.',
        'Grew repeat customers by [X]% through follow-up calls and personalized recommendations.',
        'Upsold [product/service] add-ons, increasing average order value by $[amount].'
      ]
    },
    {
      id: 'mgmt', name: 'Management & Leadership',
      summaries: [
        '[Role] with [X] years leading teams of [number] in [industry]. Track record of improving [metric] by [X]% through clear goals, coaching, and steady follow-through.',
        'Results-driven manager experienced in budgeting, scheduling, hiring, and process improvement. Known for building accountable teams and delivering projects on time and within budget.'
      ],
      bullets: [
        'Led a team of [number] [employees/technicians], improving [productivity/on-time delivery] by [X]%.',
        'Managed an annual budget of $[amount], reducing costs by [X]% through [vendor negotiation/process changes].',
        'Hired and coached [number] new team members, lowering turnover from [X]% to [Y]%.',
        'Launched [process/program] that cut [errors/delays] by [X]% within [timeframe].'
      ]
    },
    {
      id: 'entry', name: 'Career Change / Entry Level',
      summaries: [
        'Motivated [target role] bringing [X] years of experience in [previous field], with transferable skills in [skill], [skill], and [skill]. Eager to apply [strength] in a [industry] role.',
        'Recent [graduate/trainee] in [program/field] with hands-on experience from [coursework/internship/volunteer work]. Quick learner known for reliability, attention to detail, and a strong work ethic.'
      ],
      bullets: [
        'Applied [transferable skill] from [previous role] to [task], improving [result] by [X]%.',
        'Completed [certification/course] in [subject], gaining hands-on practice with [tool/skill].',
        'Volunteered [number] hours with [organization], coordinating [task] for [number] people.',
        'Balanced [school/work] with [project], delivering [outcome] on schedule.'
      ]
    }
  ];

  var VERBS = [
    { group: 'Leadership', words: ['Led', 'Directed', 'Supervised', 'Mentored', 'Coordinated', 'Delegated', 'Guided', 'Spearheaded'] },
    { group: 'Built / Fixed', words: ['Built', 'Installed', 'Repaired', 'Assembled', 'Developed', 'Designed', 'Fabricated', 'Restored', 'Implemented'] },
    { group: 'Improved', words: ['Improved', 'Increased', 'Reduced', 'Streamlined', 'Optimized', 'Simplified', 'Accelerated', 'Strengthened'] },
    { group: 'Managed', words: ['Managed', 'Organized', 'Scheduled', 'Planned', 'Tracked', 'Maintained', 'Administered', 'Oversaw', 'Budgeted'] },
    { group: 'Sold', words: ['Sold', 'Negotiated', 'Closed', 'Generated', 'Persuaded', 'Retained', 'Presented', 'Upsold', 'Secured'] }
  ];

  var WEAK = [
    { re: /^responsible for\b/i, label: 'Responsible for' },
    { re: /^(was |were )?responsible\b/i, label: 'Responsible' },
    { re: /^helped( with| to| out)?\b/i, label: 'Helped with' },
    { re: /^worked (on|with|in)\b/i, label: 'Worked on' },
    { re: /^duties (included|involved)\b/i, label: 'Duties included' },
    { re: /^tasked with\b/i, label: 'Tasked with' },
    { re: /^assisted( with| in)?\b/i, label: 'Assisted with' },
    { re: /^in charge of\b/i, label: 'In charge of' },
    { re: /^handled\b/i, label: 'Handled' }
  ];

  /* ---------- State ---------- */
  var open = false;
  var lastFocus = null;
  var currentTab = 'check';
  var trackId = 'trades';
  var activeRoleIndex = 0;
  var chosenRole = null; // index chosen in the role dropdown, null = follow active role
  var summaryUndo = null;

  /* Track which experience role the user last edited ("active" role). */
  document.addEventListener('focusin', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var block = t.closest('#roles .block');
    if (!block) return;
    var blocks = Array.prototype.slice.call(document.querySelectorAll('#roles .block'));
    var idx = blocks.indexOf(block);
    if (idx >= 0 && idx !== activeRoleIndex) {
      activeRoleIndex = idx;
      if (chosenRole === null) renderRoleOptions();
    } else if (idx >= 0) {
      activeRoleIndex = idx;
    }
  });

  /* ---------- Panel open/close ---------- */
  function setTab(tab, focusTarget) {
    currentTab = tab;
    ['check', 'write', 'guide'].forEach(function (t) {
      var btn = $('assist-tab-' + t);
      var pane = $('assist-pane-' + t);
      var on = t === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      pane.classList.toggle('hidden', !on);
      pane.hidden = !on;
    });
    if (tab === 'check') renderCheckup();
    if (tab === 'write') { renderRoleOptions(); }
    if (focusTarget === 'summary') {
      var s = $('assist-summaries');
      if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
    } else if (focusTarget === 'bullets') {
      var b = $('assist-bullets');
      if (b && b.scrollIntoView) b.scrollIntoView({ block: 'start' });
    }
  }

  function openPanel(tab, focusTarget, opener) {
    var panel = $('assist-panel');
    if (!open) lastFocus = opener || document.activeElement;
    open = true;
    panel.classList.remove('hidden');
    panel.hidden = false;
    $('assist-backdrop').classList.remove('hidden');
    $('assist-backdrop').hidden = false;
    document.body.classList.add('assist-open');
    $('btn-help').setAttribute('aria-expanded', 'true');
    setTab(tab || 'check', focusTarget);
    $('assist-close').focus();
  }

  function closePanel() {
    if (!open) return;
    open = false;
    $('assist-panel').classList.add('hidden');
    $('assist-panel').hidden = true;
    $('assist-backdrop').classList.add('hidden');
    $('assist-backdrop').hidden = true;
    document.body.classList.remove('assist-open');
    $('btn-help').setAttribute('aria-expanded', 'false');
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
    lastFocus = null;
  }

  function focusables() {
    return Array.prototype.filter.call(
      $('assist-panel').querySelectorAll('button, a[href], select, input, textarea, [tabindex]:not([tabindex="-1"])'),
      function (el) { return !el.disabled && el.offsetParent !== null && el.tabIndex !== -1; }
    );
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' || ev.key === 'Esc') {
      var pro = $('pro-modal');
      if (pro && !pro.classList.contains('hidden')) {
        $('pro-close').click();
        ev.preventDefault();
        return;
      }
      if (open) { closePanel(); ev.preventDefault(); }
      return;
    }
    if (ev.key === 'Tab' && open) {
      var list = focusables();
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (!$('assist-panel').contains(document.activeElement)) { first.focus(); ev.preventDefault(); }
      else if (ev.shiftKey && document.activeElement === first) { last.focus(); ev.preventDefault(); }
      else if (!ev.shiftKey && document.activeElement === last) { first.focus(); ev.preventDefault(); }
    }
    // Arrow keys move between assistant tabs
    if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && ev.target && ev.target.classList && ev.target.classList.contains('assist-tab')) {
      var order = ['check', 'write', 'guide'];
      var i = order.indexOf(currentTab);
      i = (i + (ev.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length;
      setTab(order[i]);
      $('assist-tab-' + order[i]).focus();
      ev.preventDefault();
    }
  });

  /* ---------- Smart Checkup ---------- */
  function item(level, title, detail, extraHtml) {
    var word = level === 'green' ? 'Good' : level === 'amber' ? 'Improve' : 'Fix';
    return '<li class="check-item check-' + level + '"><span class="check-dot" aria-hidden="true"></span><div class="check-text">' +
      '<strong>' + esc(title) + '</strong> <span class="check-level">' + word + '</span>' +
      (detail ? '<p>' + detail + '</p>' : '') + (extraHtml || '') + '</div></li>';
  }

  function checkup() {
    var r = resume();
    var out = [];

    // Contact basics
    var fields = [['fullName', 'name'], ['email', 'email'], ['phone', 'phone'], ['location', 'location']];
    var missing = fields.filter(function (f) { return !String(r[f[0]] || '').trim(); }).map(function (f) { return f[1]; });
    var emailBad = r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.email).trim());
    if (!missing.length && !emailBad) out.push({ level: 'green', html: item('green', 'Contact basics', 'Name, email, phone, and location are all filled in.') });
    else if (missing.length >= 3) out.push({ level: 'red', html: item('red', 'Contact basics', 'Missing: ' + esc(missing.join(', ')) + '. Recruiters need a way to reach you.') });
    else out.push({ level: 'amber', html: item('amber', 'Contact basics', (missing.length ? 'Missing: ' + esc(missing.join(', ')) + '. ' : '') + (emailBad ? 'The email address does not look complete.' : '')) });

    // Summary
    var sum = String(r.summary || '').trim();
    var words = sum ? sum.split(/\s+/).length : 0;
    var estLines = Math.max(1, Math.ceil(sum.length / 95));
    var firstPerson = /\b(i|me|my|mine|myself)\b/i.test(sum);
    if (!sum) out.push({ level: 'red', html: item('red', 'Professional summary', 'No summary yet. Aim for 2–4 lines on who you are, your experience, and what you do well. Try <button type="button" class="help-link" data-assist-tab-jump="write">a starter summary</button>.') });
    else {
      var notes = [];
      if (words < 20) notes.push('It is short (about ' + words + ' words). Aim for 2–4 lines, roughly 30–80 words.');
      else if (words > 90 || estLines > 5) notes.push('It is long (about ' + words + ' words). Trim it to 2–4 lines, roughly 30–80 words.');
      if (firstPerson) notes.push('Avoid first-person words like “I” or “my”. Start with your role instead, e.g. “Operations manager with…”.');
      if (!notes.length) out.push({ level: 'green', html: item('green', 'Professional summary', 'About ' + words + ' words (around ' + estLines + ' lines), no first-person wording.') });
      else out.push({ level: 'amber', html: item('amber', 'Professional summary', notes.join(' ')) });
    }

    // Experience bullets
    var jobs = r.experience || [];
    var bullets = [];
    jobs.forEach(function (j) { lines(j.bullets).forEach(function (b) { bullets.push(b); }); });
    if (!jobs.length || !bullets.length) {
      out.push({ level: 'red', html: item('red', 'Experience bullets', !jobs.length ? 'No work experience added yet. Add a role and 2–5 bullets.' : 'Your roles have no bullet points yet. Add 2–5 bullets per role.') });
    } else {
      var weak = [];
      bullets.forEach(function (b) {
        for (var i = 0; i < WEAK.length; i++) {
          if (WEAK[i].re.test(b)) { if (weak.indexOf(WEAK[i].label) === -1) weak.push(WEAK[i].label); break; }
        }
      });
      var withNums = bullets.filter(function (b) { return /\d/.test(b); }).length;
      var msgs = [];
      if (weak.length) msgs.push('Weak or passive openers found: “' + esc(weak.join('”, “')) + '”. Start with a strong action verb like Led, Built, Improved, or Managed.');
      if (!withNums) msgs.push('None of your ' + bullets.length + ' bullets include a number. Add measurable results such as counts, percentages, dollars, or time saved.');
      else if (withNums < Math.ceil(bullets.length / 2)) msgs.push('Only ' + withNums + ' of ' + bullets.length + ' bullets include a measurable number or result. Try to add outcomes to more of them.');
      if (bullets.length < 2) msgs.push('Add at least 2 bullets for your most recent role.');
      var level = !msgs.length ? 'green' : (weak.length && !withNums ? 'red' : 'amber');
      out.push({ level: level, html: item(level, 'Experience bullets', msgs.length ? msgs.join(' ') : bullets.length + ' bullets, strong openers, and ' + withNums + ' with measurable results.') });
    }

    // Skills
    var skills = (r.skills || []).map(function (s) { return String(s).trim(); }).filter(Boolean);
    var seen = {}, dupes = [];
    skills.forEach(function (s) { var k = s.toLowerCase(); if (seen[k] && dupes.indexOf(s) === -1) dupes.push(s); seen[k] = 1; });
    var longOnes = skills.filter(function (s) { return s.split(/\s+/).length > 5; });
    if (!skills.length) out.push({ level: 'red', html: item('red', 'Skills', 'No skills listed. Add 6–12 skills that match the jobs you want, separated by commas.') });
    else {
      var sn = [];
      if (skills.length < 5) sn.push('Only ' + skills.length + ' skill' + (skills.length === 1 ? '' : 's') + ' listed. Aim for 6–12 relevant skills.');
      if (skills.length > 15) sn.push(skills.length + ' skills is a lot. Keep the 8–15 most relevant to the job.');
      if (dupes.length) sn.push('Duplicate skills: ' + esc(dupes.join(', ')) + '.');
      if (longOnes.length) sn.push('Some skills read like sentences. Keep each skill short (1–4 words).');
      if (!sn.length) out.push({ level: 'green', html: item('green', 'Skills', skills.length + ' skills, no duplicates.') });
      else out.push({ level: 'amber', html: item('amber', 'Skills', sn.join(' ')) });
    }

    // ATS keyword check
    var jd = String(($('jd') && $('jd').value) || '').trim();
    if (!jd) {
      out.push({ level: 'amber', html: item('amber', 'Job-description keyword check', 'No job description pasted yet. Paste one to see how well your resume matches.',
        '<button type="button" class="btn btn-small btn-ghost" data-assist-jump="checker">Open ATS Keyword Checker</button>') });
    } else {
      var scoreTxt = $('score').textContent || '';
      var score = parseInt(scoreTxt, 10);
      if (isNaN(score)) score = 0;
      var miss = Array.prototype.map.call($('missing').querySelectorAll('.chip'), function (c) { return c.textContent; }).slice(0, 8);
      var lvl = score >= 70 ? 'green' : score >= 40 ? 'amber' : 'red';
      var chips = miss.length ? '<div class="chips">' + miss.map(function (k) { return '<span class="chip miss">' + esc(k) + '</span>'; }).join('') + '</div>' : '';
      out.push({ level: lvl, html: item(lvl, 'Job-description keyword check', 'Match: <strong>' + score + '%</strong>. ' + (miss.length ? 'Top missing keywords:' : 'No missing keywords found.'), chips) });
    }
    return out;
  }

  function renderCheckup() {
    if (!$('assist-checks')) return;
    var items = checkup();
    var g = items.filter(function (i) { return i.level === 'green'; }).length;
    $('assist-score').innerHTML = '<strong>' + g + ' of ' + items.length + '</strong> checks look good' +
      '<span class="assist-legend"><span class="check-dot dot-green"></span>Good <span class="check-dot dot-amber"></span>Improve <span class="check-dot dot-red"></span>Fix</span>';
    $('assist-checks').innerHTML = items.map(function (i) { return i.html; }).join('');
  }

  window.CleanCVOnResumeChange = function () {
    if (open && currentTab === 'check') renderCheckup();
    if (open && currentTab === 'write') renderRoleOptions();
  };

  /* ---------- Writing Helper ---------- */
  function track() {
    return TRACKS.filter(function (t) { return t.id === trackId; })[0] || TRACKS[0];
  }

  function renderTracks() {
    $('assist-track').innerHTML = TRACKS.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + '</option>'; }).join('');
    $('assist-track').value = trackId;
  }

  function renderWriting() {
    var t = track();
    $('assist-summaries').innerHTML = t.summaries.map(function (s, i) {
      return '<div class="starter"><p>' + esc(s) + '</p><div class="starter-actions">' +
        '<button type="button" class="btn btn-small" data-use-summary="' + i + '">Use in Summary</button>' +
        '<button type="button" class="btn btn-small btn-ghost" data-copy-summary="' + i + '">Copy</button></div></div>';
    }).join('');
    $('assist-bullets').innerHTML = t.bullets.map(function (b, i) {
      return '<div class="starter"><p>' + esc(b) + '</p><div class="starter-actions">' +
        '<button type="button" class="btn btn-small" data-add-bullet="' + i + '">Add to Experience</button>' +
        '<button type="button" class="btn btn-small btn-ghost" data-copy-bullet="' + i + '">Copy</button></div></div>';
    }).join('');
    $('assist-verbs').innerHTML = VERBS.map(function (g) {
      return '<div class="verb-group"><h4>' + esc(g.group) + '</h4><div class="chips">' + g.words.map(function (w) {
        return '<button type="button" class="chip verb-chip" data-verb="' + esc(w) + '" title="Copy ' + esc(w) + '">' + esc(w) + '</button>';
      }).join('') + '</div></div>';
    }).join('');
  }

  function roleLabel(job, i) {
    var name = [job.role, job.company].filter(Boolean).join(', ');
    return (i + 1) + '. ' + (name || 'Untitled role');
  }

  function targetRoleIndex() {
    var jobs = resume().experience || [];
    if (!jobs.length) return -1;
    var idx = chosenRole !== null ? chosenRole : activeRoleIndex;
    if (idx < 0 || idx >= jobs.length) idx = 0;
    return idx;
  }

  function renderRoleOptions() {
    var sel = $('assist-role');
    if (!sel) return;
    var jobs = resume().experience || [];
    if (chosenRole !== null && chosenRole >= jobs.length) chosenRole = null;
    if (!jobs.length) {
      sel.innerHTML = '<option value="">No roles yet — bullets will be copied</option>';
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    var idx = targetRoleIndex();
    sel.innerHTML = jobs.map(function (j, i) { return '<option value="' + i + '">' + esc(roleLabel(j, i)) + '</option>'; }).join('');
    sel.value = String(idx);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  function refreshApp() {
    if (window.CleanCV && window.CleanCV.refresh) window.CleanCV.refresh();
  }

  function useSummary(i) {
    var text = track().summaries[i];
    var r = resume();
    var prev = r.summary || '';
    r.summary = text;
    summaryUndo = prev;
    refreshApp();
    var st = $('assist-summary-status');
    st.innerHTML = (prev && prev !== text ? 'Summary replaced. ' : 'Summary added. ') + 'Edit the bracketed parts in the editor.' +
      (prev && prev !== text ? ' <button type="button" class="help-link" id="assist-undo-summary">Undo</button>' : '');
  }

  function undoSummary() {
    if (summaryUndo === null) return;
    resume().summary = summaryUndo;
    summaryUndo = null;
    refreshApp();
    $('assist-summary-status').textContent = 'Previous summary restored.';
  }

  function addBullet(i) {
    var text = track().bullets[i];
    var jobs = resume().experience || [];
    var idx = targetRoleIndex();
    var st = $('assist-bullet-status');
    if (idx < 0) {
      copyText(text).then(function (ok) {
        st.textContent = ok ? 'No work experience yet, so the bullet was copied. Click “Add role”, then paste it into Bullet points.' : 'No work experience yet. Click “Add role” first, then use Copy on the bullet.';
      });
      return;
    }
    var job = jobs[idx];
    var cur = String(job.bullets || '').replace(/\s+$/, '');
    job.bullets = cur ? cur + '\n' + text : text;
    refreshApp();
    st.textContent = 'Bullet added to ' + roleLabel(job, idx).replace(/^\d+\.\s*/, '') + '. Replace the brackets with your own details.';
  }

  /* ---------- Guide ---------- */
  function jumpToChecker() {
    closePanel();
    var sec = $('checker');
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(function () { if ($('jd')) $('jd').focus({ preventScroll: true }); }, 350);
  }

  /* ---------- Bind ---------- */
  function bind() {
    $('btn-help').addEventListener('click', function () {
      if (open) closePanel(); else openPanel('check', null, $('btn-help'));
    });
    $('assist-close').addEventListener('click', closePanel);
    $('assist-backdrop').addEventListener('click', closePanel);

    Array.prototype.forEach.call(document.querySelectorAll('[data-assist-open]'), function (btn) {
      btn.addEventListener('click', function () {
        openPanel(btn.getAttribute('data-assist-open'), btn.getAttribute('data-assist-focus'), btn);
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-assist-tab]'), function (btn) {
      btn.addEventListener('click', function () { setTab(btn.getAttribute('data-assist-tab')); });
    });

    $('assist-track').addEventListener('change', function () {
      trackId = $('assist-track').value;
      renderWriting();
      $('assist-summary-status').textContent = '';
      $('assist-bullet-status').textContent = '';
    });
    $('assist-role').addEventListener('change', function () {
      var v = $('assist-role').value;
      chosenRole = v === '' ? null : parseInt(v, 10);
    });

    $('assist-panel').addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('button') : null;
      if (!t) return;
      if (t.id === 'assist-undo-summary') { undoSummary(); return; }
      if (t.hasAttribute('data-assist-jump')) { jumpToChecker(); return; }
      if (t.hasAttribute('data-assist-tab-jump')) { setTab(t.getAttribute('data-assist-tab-jump')); $('assist-tab-write').focus(); return; }
      if (t.hasAttribute('data-use-summary')) { useSummary(+t.getAttribute('data-use-summary')); return; }
      if (t.hasAttribute('data-copy-summary')) {
        copyText(track().summaries[+t.getAttribute('data-copy-summary')]).then(function (ok) { $('assist-summary-status').textContent = ok ? 'Summary copied.' : 'Could not copy.'; });
        return;
      }
      if (t.hasAttribute('data-add-bullet')) { addBullet(+t.getAttribute('data-add-bullet')); return; }
      if (t.hasAttribute('data-copy-bullet')) {
        copyText(track().bullets[+t.getAttribute('data-copy-bullet')]).then(function (ok) { $('assist-bullet-status').textContent = ok ? 'Bullet copied.' : 'Could not copy.'; });
        return;
      }
      if (t.hasAttribute('data-verb')) {
        var v = t.getAttribute('data-verb');
        copyText(v).then(function (ok) { $('assist-verb-status').textContent = ok ? 'Copied “' + v + '”.' : 'Could not copy.'; });
      }
    });

    $('assist-pro').addEventListener('click', function () {
      closePanel();
      if (window.CleanCV && window.CleanCV.openPro) window.CleanCV.openPro();
      else $('btn-pro').click();
    });
  }

  function initAssist() {
    if (!$('assist-panel') || !$('btn-help')) return;
    renderTracks();
    renderWriting();
    renderRoleOptions();
    renderCheckup();
    bind();
    window.CleanCVAssist = { open: openPanel, close: closePanel, checkup: checkup };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAssist);
  else initAssist();
})();
