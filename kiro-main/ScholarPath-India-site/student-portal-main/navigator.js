// ============================================================
// navigator.js — Page controller for the Eligibility Navigator.
// Reads the form, calls NavPlan.buildPlan() (all rules live in the engine),
// and draws the results. No eligibility logic belongs in this file.
//
// Privacy: the profile is stored only in localStorage on this device.
// Safety: every dynamic string is passed through escapeHtml before innerHTML.
// ============================================================
(function () {
  'use strict';

  if (typeof NavEngine === 'undefined' || typeof NavRules === 'undefined' || typeof NavPlan === 'undefined' ||
      typeof NavI18n === 'undefined' || typeof NavLocales === 'undefined') {
    return; // scripts did not load; the rest of the site still works
  }

  var E = NavEngine, R = NavRules, S = NavStates, esc = NavI18n.escapeHtml;
  var KEY_PROFILE = 'scholarpath.profile.v1';
  var KEY_LANG = 'scholarpath.lang';
  var TOTAL_STEPS = 3;
  var LEVELS = ['class9-10', 'class11-12', 'iti-diploma', 'ug-general', 'ug-professional', 'pg', 'phd', 'overseas'];
  var CATEGORIES = ['general', 'obc', 'sc', 'st', 'dnt'];
  var SPECIALS = ['pwd', 'orphan', 'covid-orphan', 'capf', 'railway', 'beedi'];

  var i18n, step = 1, resultsShown = false;
  var $ = function (id) { return document.getElementById(id); };

  // ── Safe storage (private browsing can throw) ───────────────
  function store(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* ignore */ } }
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function drop(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }

  function emptyProfile() {
    return { level: '', state: '', gender: '', category: '', minority: false, special: [], income: null, marks: null,
      percentile80: '', held: [], certs: {}, termEnd: '', choices: {} };
  }

  function loadProfile() {
    var raw = load(KEY_PROFILE);
    if (!raw) return emptyProfile();
    try { return Object.assign(emptyProfile(), JSON.parse(raw)); } catch (e) { return emptyProfile(); }
  }

  // ── Language ────────────────────────────────────────────────
  function initialLang() {
    var saved = load(KEY_LANG);
    if (saved && NavLocales[saved]) return saved;
    return (navigator.language || '').toLowerCase().indexOf('hi') === 0 ? 'hi' : 'en';
  }

  function applyLang() {
    document.documentElement.lang = i18n.lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = i18n.t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === i18n.lang));
    });
    var p = readProfile();
    buildSelects(p);
    buildChecks(p);
    buildCerts(p);
    showStep(step);
    if (resultsShown) renderResults();
  }

  // ── Form building ───────────────────────────────────────────
  function fillSelect(el, options, value) {
    el.innerHTML = options.map(function (o) {
      return '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>';
    }).join('');
    el.value = value || '';
  }

  function buildSelects(p) {
    var t = i18n.t;
    fillSelect($('nLevel'), [{ value: '', label: t('opt.select') }].concat(LEVELS.map(function (c) { return { value: c, label: t('level.' + c) }; })), p.level);
    fillSelect($('nState'), [{ value: '', label: t('opt.select') }].concat(S.STATES.map(function (s) { return { value: s.code, label: i18n.stateName(s.code) }; })), p.state);
    fillSelect($('nGender'), [{ value: '', label: t('opt.unknown') }].concat(['female', 'male', 'other'].map(function (c) { return { value: c, label: t('gender.' + c) }; })), p.gender);
    fillSelect($('nCategory'), [{ value: '', label: t('opt.unknown') }].concat(CATEGORIES.map(function (c) { return { value: c, label: t('category.' + c) }; })), p.category);
    fillSelect($('nPercentile'), [
      { value: '', label: t('percentile.unknown') }, { value: 'yes', label: t('percentile.yes') }, { value: 'no', label: t('percentile.no') }
    ], p.percentile80);
  }

  function checkbox(name, value, label, checked) {
    var id = 'chk-' + name + '-' + value;
    return '<label class="nav-check" for="' + esc(id) + '"><input type="checkbox" id="' + esc(id) + '" data-group="' + esc(name) +
      '" value="' + esc(value) + '"' + (checked ? ' checked' : '') + ' /> <span>' + esc(label) + '</span></label>';
  }

  function buildChecks(p) {
    $('nSpecial').innerHTML = SPECIALS.map(function (c) {
      return checkbox('special', c, i18n.t('special.' + c), p.special.indexOf(c) !== -1);
    }).join('');
    $('nHeld').innerHTML = R.RULES.map(function (r) {
      return checkbox('held', r.id, r.name, p.held.indexOf(r.id) !== -1);
    }).join('');
    $('nMinority').checked = !!p.minority;
    $('nIncome').value = p.income === null || p.income === undefined ? '' : p.income;
    $('nMarks').value = p.marks === null || p.marks === undefined ? '' : p.marks;
    $('nTermEnd').value = p.termEnd || '';
  }

  /** Certificates that matter for this student. Others are not asked about. */
  function relevantCerts(p) {
    var list = ['income-cert'];
    if (['sc', 'st', 'obc', 'dnt'].indexOf(p.category) !== -1) list.push('caste-cert');
    if (p.minority) list.push('minority-cert');
    if (p.special.indexOf('pwd') !== -1) list.push('disability-cert');
    if (p.state && (p.state === 'rajasthan' || S.matches(p.state, 'ne-region') || S.matches(p.state, 'jk-ladakh'))) list.push('domicile-cert');
    return list;
  }

  function buildCerts(p) {
    var wrap = $('nCerts');
    var certs = p.certs || {};
    wrap.innerHTML = relevantCerts(p).map(function (id) {
      var c = certs[id] || {};
      var mode = c.have === true ? 'yes' : (c.have === false ? 'no' : '');
      var sid = 'cert-' + id;
      return '<div class="nav-cert-row" data-cert-row="' + esc(id) + '">' +
        '<label for="' + sid + '-mode">' + esc(i18n.t('item.' + id)) + '</label>' +
        '<select id="' + sid + '-mode" data-cert-mode="' + esc(id) + '">' +
          '<option value=""' + (mode === '' ? ' selected' : '') + '>' + esc(i18n.t('opt.notsure')) + '</option>' +
          '<option value="yes"' + (mode === 'yes' ? ' selected' : '') + '>' + esc(i18n.t('f.cert.have')) + '</option>' +
          '<option value="no"' + (mode === 'no' ? ' selected' : '') + '>' + esc(i18n.t('f.cert.no')) + '</option>' +
        '</select>' +
        '<label for="' + sid + '-date" class="nav-cert-date">' + esc(i18n.t('f.cert.issued')) +
        ' <input type="date" id="' + sid + '-date" data-cert-date="' + esc(id) + '" value="' + esc(c.issued || '') + '"' +
        (mode === 'yes' ? '' : ' disabled') + ' /></label></div>';
    }).join('');
  }

  // ── Read the form ───────────────────────────────────────────
  function num(v) {
    if (v === '' || v === null || v === undefined) return null;
    var n = parseFloat(v);
    return isFinite(n) && n >= 0 ? n : null;
  }

  function readCerts() {
    var out = {};
    document.querySelectorAll('[data-cert-row]').forEach(function (row) {
      var id = row.getAttribute('data-cert-row');
      var mode = row.querySelector('[data-cert-mode]').value;
      var date = row.querySelector('[data-cert-date]').value;
      if (mode === 'yes') out[id] = { have: true, issued: date || null };
      else if (mode === 'no') out[id] = { have: false };
    });
    return out;
  }

  function readProfile() {
    var saved = loadProfile();
    // Certificates shown on screen come from the form (so "Not sure" really clears an old answer).
    // Certificates that are not shown right now keep their saved answer.
    var shown = Array.prototype.map.call(document.querySelectorAll('[data-cert-row]'), function (r) { return r.getAttribute('data-cert-row'); });
    var merged = {};
    Object.keys(saved.certs || {}).forEach(function (id) { if (shown.indexOf(id) === -1) merged[id] = saved.certs[id]; });
    Object.assign(merged, readCerts());
    var marks = num($('nMarks').value);
    return {
      level: $('nLevel').value, state: $('nState').value, gender: $('nGender').value, category: $('nCategory').value,
      minority: $('nMinority').checked,
      special: Array.prototype.map.call(document.querySelectorAll('#nSpecial input:checked'), function (c) { return c.value; }),
      income: num($('nIncome').value), marks: marks === null ? null : Math.min(marks, 100),
      percentile80: $('nPercentile').value,
      held: Array.prototype.map.call(document.querySelectorAll('#nHeld input:checked'), function (c) { return parseInt(c.value, 10); }),
      certs: merged, termEnd: $('nTermEnd').value, choices: saved.choices || {}
    };
  }

  function cleanProfile(p) { return p; }

  // ── Steps ───────────────────────────────────────────────────
  function showStep(n) {
    step = Math.max(1, Math.min(TOTAL_STEPS, n));
    document.querySelectorAll('.nav-step').forEach(function (fs) { fs.hidden = parseInt(fs.getAttribute('data-step'), 10) !== step; });
    $('navBack').hidden = step === 1;
    $('navNext').hidden = step === TOTAL_STEPS;
    $('navShow').hidden = step !== TOTAL_STEPS;
    var title = i18n.t('nav.step' + step);
    $('navProgress').innerHTML = '<div class="nav-bar" aria-hidden="true"><span style="width:' + Math.round(step / TOTAL_STEPS * 100) + '%"></span></div>' +
      '<p><strong>' + esc(i18n.t('nav.stepOf', { n: step, total: TOTAL_STEPS })) + '</strong> · ' + esc(title) + '</p>';
  }

  function notice(text) {
    var el = $('navNotice');
    if (!text) { el.classList.add('hidden'); el.textContent = ''; return; }
    el.textContent = text;
    el.classList.remove('hidden');
  }

  function validateStep1() {
    var missing = ['nLevel', 'nState'].filter(function (id) { return !$(id).value; });
    ['nLevel', 'nState'].forEach(function (id) { $(id).setAttribute('aria-invalid', String(missing.indexOf(id) !== -1)); });
    if (missing.length) { notice(i18n.t('res.incomplete')); $(missing[0]).focus(); return false; }
    notice('');
    return true;
  }

  // ── Results drawing ─────────────────────────────────────────
  function schemeRecord(rule) {
    return (typeof SCHOLARSHIPS !== 'undefined' ? SCHOLARSHIPS : []).filter(function (s) { return s.id === rule.dataId; })[0] || null;
  }

  function windowText(w) {
    if (w.state === 'passed') return i18n.t('res.passedOn', { date: i18n.date(w.date) });
    if (w.state === 'open') {
      var d = i18n.t('res.deadline', { date: i18n.date(w.date) });
      return d + ' · ' + (w.daysLeft === 0 ? i18n.t('res.lastDay') : i18n.t('res.daysLeft', { days: w.daysLeft }));
    }
    if (w.state === 'rolling') return i18n.t('res.rolling');
    return i18n.t('res.unknownDeadline');
  }

  function list(items, cls) {
    return items.length ? '<ul class="' + cls + '">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '';
  }

  function ruleCard(res, kind) {
    var rule = R.byId(res.ruleId), rec = schemeRecord(rule);
    var reasons = (res.status === 'ineligible' ? res.fails : res.passed).map(function (r) { return i18n.reason(r); });
    var html = '<article class="nav-item nav-' + kind + '"><h4>' + esc(rule.name) + '</h4>';
    if (res.held) html += '<span class="badge badge-open">' + esc(i18n.t('res.held')) + '</span>';
    html += '<p class="nav-meta">';
    if (rec) html += '<span>💰 ' + esc(i18n.t('res.amount')) + ': ' + esc(rec.amountShort) + '</span> ';
    html += '<span>📅 ' + esc(windowText(res.window)) + '</span></p>';
    html += '<p class="nav-sub">' + esc(i18n.t('res.why')) + '</p>' + list(reasons, 'nav-reasons');
    if (res.missing.length) {
      html += '<p class="nav-missing"><strong>' + esc(i18n.t('res.missing')) + ':</strong> ' +
        esc(res.missing.map(function (m) { return i18n.missing(m); }).join(', ')) + '</p>';
    }
    if (res.status !== 'ineligible') {
      var conf = res.confirm.map(function (c) { return i18n.confirm(c); }).concat(res.notices.map(function (n) { return i18n.notice(n); }));
      if (conf.length) html += '<p class="nav-sub">' + esc(i18n.t('res.confirm')) + '</p>' + list(conf, 'nav-confirm');
    }
    html += '<p class="nav-links-row"><a href="' + esc(rule.officialURL) + '" target="_blank" rel="noopener">' + esc(i18n.t('res.apply')) + '</a>';
    if (rec) html += ' <button type="button" class="nav-detail" data-detail="' + rec.id + '">' + esc(i18n.t('res.details')) + '</button>';
    html += '</p><p class="nav-src">' + esc(i18n.t('res.verified', { date: i18n.date(rule.lastVerified) })) + ' · ' +
      esc(i18n.t(rule.basis === 'official' ? 'res.basis.official' : 'res.basis.data')) + ' · <a href="' + esc(rule.source.url) +
      '" target="_blank" rel="noopener">' + esc(i18n.t('res.source')) + '</a></p></article>';
    return html;
  }

  function group(id, results, kind, collapsed) {
    var body = results.length ? results.map(function (r) { return ruleCard(r, kind); }).join('') : '<p class="nav-empty">' + esc(i18n.t('res.none')) + '</p>';
    var head = '<h3 id="g-' + id + '">' + esc(i18n.t('res.' + id + '.title')) + ' (' + results.length + ')</h3><p class="nav-help">' + esc(i18n.t('res.' + id + '.help')) + '</p>';
    if (collapsed) return '<details class="nav-group"><summary>' + head + '</summary>' + body + '</details>';
    return '<section class="nav-group" aria-labelledby="g-' + id + '">' + head + body + '</section>';
  }

  function conflictsHtml(plan) {
    if (!plan.conflicts.length) return '';
    var html = '<section class="nav-group nav-conflicts" aria-labelledby="g-conf"><h3 id="g-conf">' + esc(i18n.t('conflict.title')) + '</h3>' +
      '<p class="nav-help">' + esc(i18n.t('conflict.intro')) + '</p>';
    plan.conflicts.forEach(function (c) {
      html += '<div class="nav-conflict" role="group" aria-label="' + esc(i18n.t('conflict.choose')) + '">';
      if (c.exclusiveGroup && i18n.has('conflict.group.' + c.exclusiveGroup)) html += '<p>' + esc(i18n.t('conflict.group.' + c.exclusiveGroup)) + '</p>';
      if (c.verify) html += '<p class="nav-missing">' + esc(i18n.t('conflict.verify')) + '</p>';
      if (c.recommendation) {
        var best = R.byId(c.recommendation.keep[0]);
        html += '<p>' + esc(i18n.t('conflict.best', { scheme: best.name, total: i18n.money(c.recommendation.total) })) + '</p>';
      } else {
        html += '<p>' + esc(i18n.t('conflict.noBest')) + '</p>';
      }
      if (c.clique) {
        c.members.forEach(function (id) {
          var rid = 'conf-' + c.key + '-' + id;
          var rec = c.recommendation && c.recommendation.keep.indexOf(id) !== -1;
          html += '<label class="nav-check" for="' + rid + '"><input type="radio" id="' + rid + '" name="conf-' + esc(c.key) + '" data-conflict="' + esc(c.key) +
            '" value="' + id + '"' + (c.choice === id ? ' checked' : '') + ' /> <span>' + esc(R.byId(id).name) +
            (rec ? ' <em>(' + esc(i18n.t('conflict.recommended')) + ')</em>' : '') + '</span></label>';
        });
        var nid = 'conf-' + c.key + '-none';
        html += '<label class="nav-check" for="' + nid + '"><input type="radio" id="' + nid + '" name="conf-' + esc(c.key) + '" data-conflict="' + esc(c.key) +
          '" value="none"' + (c.choice === 'none' ? ' checked' : '') + ' /> <span>' + esc(i18n.t('conflict.none')) + '</span></label>';
      } else {
        html += list(c.members.map(function (id) { return R.byId(id).name; }), 'nav-reasons');
      }
      html += '</div>';
    });
    return html + '</section>';
  }

  function checklistHtml(plan) {
    var cl = plan.checklist;
    var html = '<section class="nav-group nav-checklist" aria-labelledby="g-list"><h3 id="g-list">' + esc(i18n.t('list.title')) + '</h3>';
    if (cl.error) return html + '<p class="nav-warn nav-warn-danger">' + esc(i18n.t('list.cycle')) + '</p></section>';
    if (!cl.items.length) return html + '<p class="nav-empty">' + esc(i18n.t('list.empty')) + '</p></section>';

    var ctx = { ruleName: function (id) { return R.byId(id).name; } };
    if (cl.warnings.length) {
      html += '<div class="nav-warnings" role="alert"><h4>' + esc(i18n.t('res.warnings')) + '</h4><ul>' + cl.warnings.map(function (w) {
        var danger = w.code === 'CERT_EXPIRED' || w.code === 'DEADLINE_PASSED' || w.code === 'CERT_EXPIRES_BEFORE_DEADLINE';
        return '<li class="' + (danger ? 'nav-warn-danger' : 'nav-warn-caution') + '">' + esc(i18n.warning(w, ctx)) + '</li>';
      }).join('') + '</ul></div>';
    }
    html += '<p class="nav-help">' + esc(i18n.t('list.intro')) + '</p><ol class="nav-steps-list">';
    cl.items.forEach(function (it) {
      var label, extra = '';
      if (it.kind === 'apply') {
        var rule = R.byId(it.ruleId);
        label = i18n.t('list.apply', { scheme: rule.name, portal: i18n.t('portal.' + rule.portal) });
        if (it.window.date) label += ' ' + i18n.t('list.applyBy', { date: i18n.date(it.window.date) });
      } else {
        label = i18n.t('item.' + it.id);
        var st = it.status;
        if (st === 'ok' && it.expiresOn) extra += '<span class="nav-st nav-st-ok">' + esc(i18n.t('status.ok', { expiresOn: i18n.date(it.expiresOn) })) + '</span>';
        else if (st === 'ok') extra += '<span class="nav-st nav-st-ok">' + esc(i18n.t('status.okNoExpiry')) + '</span>';
        else if (st === 'expired' || st === 'expiring') extra += '<span class="nav-st nav-st-bad">' + esc(i18n.t('status.' + st, { expiresOn: i18n.date(it.expiresOn) })) + '</span>';
        else if (st === 'missing' || st === 'nodate') extra += '<span class="nav-st nav-st-bad">' + esc(i18n.t('status.' + st)) + '</span>';
        if (it.expiresOn && it.validityVerified === false) extra += '<small class="nav-help">' + esc(i18n.t('status.unverifiedValidity')) + '</small>';
        if (it.noteCode) extra += '<small class="nav-note">' + esc(i18n.t('item.note.' + it.noteCode)) + '</small>';
        var names = it.ruleIds.map(function (id) { return R.byId(id).name; });
        extra += '<small class="nav-help">' + esc(i18n.t('list.neededFor', { schemes: names.join(', ') })) + '</small>';
      }
      html += '<li class="nav-li nav-li-' + it.kind + '"><span class="nav-stepno">' + esc(i18n.t('list.stepN', { n: it.order })) + '</span> <strong>' + esc(label) + '</strong> ' + extra + '</li>';
    });
    return html + '</ol></section>';
  }

  function legacyHtml(plan) {
    var html = '<section class="nav-group nav-legacy" aria-labelledby="g-legacy"><h3 id="g-legacy">' + esc(i18n.t('res.legacy.title')) + '</h3>' +
      '<p class="nav-help">' + esc(i18n.t('res.legacy.help')) + '</p>';
    var shown = plan.legacy.shown.slice(0, 10);
    html += shown.length ? shown.map(function (x) { return legacyCard(x, true); }).join('') : '<p class="nav-empty">' + esc(i18n.t('res.none')) + '</p>';
    if (plan.legacy.nomatch.length) {
      html += '<details><summary>' + esc(i18n.t('res.legacy.nomatch')) + ' (' + plan.legacy.nomatch.length + ')</summary>' +
        plan.legacy.nomatch.map(function (x) { return legacyCard(x, false); }).join('') + '</details>';
    }
    return html + '</section>';
  }

  function legacyCard(x, withLabel) {
    var s = x.scheme, m = x.match;
    var why = (m.status === 'nomatch' ? m.fails : m.passed.concat(m.warnings)).map(function (r) { return i18n.reason(r); });
    return '<article class="nav-item nav-legacy-item"><h4>' + esc(s.name) + '</h4>' +
      (withLabel ? '<span class="badge badge-verify">' + esc(i18n.t('legacy.' + m.status)) + '</span>' : '') +
      '<p class="nav-meta"><span>💰 ' + esc(i18n.t('res.amount')) + ': ' + esc(s.amountShort) + '</span> <span>📅 ' + esc(windowText(m.window)) + '</span></p>' +
      list(why, 'nav-reasons') +
      '<p class="nav-links-row"><a href="' + esc(s.officialURL) + '" target="_blank" rel="noopener">' + esc(i18n.t('res.apply')) + '</a> ' +
      '<button type="button" class="nav-detail" data-detail="' + s.id + '">' + esc(i18n.t('res.details')) + '</button></p></article>';
  }

  function loansHtml(plan) {
    var l = plan.loans, lines = [];
    if (l.pmVidyalaxmi3 === 'unknown') lines.push(i18n.t('loan.unknown'));
    else {
      lines.push(i18n.t('loan.pmv.' + l.pmVidyalaxmi3));
      lines.push(i18n.t('loan.csis.' + l.csis));
    }
    return '<section class="nav-group nav-loans"><h3>' + esc(i18n.t('loan.title')) + '</h3>' + list(lines, 'nav-reasons') +
      '<p><a href="#/loans">' + esc(i18n.t('loan.see')) + '</a></p></section>';
  }

  var lastPlan = null;

  function buildPlan() {
    var profile = cleanProfile(readProfile());
    return NavPlan.buildPlan(profile, {
      rules: R.RULES, items: R.ITEMS, today: E.todayISO(),
      schemes: typeof SCHOLARSHIPS !== 'undefined' ? SCHOLARSHIPS : []
    });
  }

  function renderResults() {
    var plan = lastPlan = buildPlan();
    var g = plan.groups;
    var html = '<div class="nav-results-head"><h3>' + esc(i18n.t('res.title')) + '</h3>' +
      '<p>' + esc(i18n.t('res.summary', { eligible: g.eligible.length, possible: g.possible.length, closed: g.closed.length, ineligible: g.ineligible.length })) + '</p>' +
      '<p class="nav-help">' + esc(i18n.t('res.asOf', { today: i18n.date(plan.today) })) + '</p>' +
      '<button type="button" id="navPrint" class="btn-ghost">' + esc(i18n.t('res.print')) + '</button></div>' +
      group('eligible', g.eligible, 'eligible') + group('possible', g.possible, 'possible') +
      '<div id="navConflicts">' + conflictsHtml(plan) + '</div>' +
      '<div id="navChecklist">' + checklistHtml(plan) + '</div>' +
      group('closed', g.closed, 'closed') + group('ineligible', g.ineligible, 'ineligible', true) +
      legacyHtml(plan) + loansHtml(plan) +
      '<p class="nav-disclaimer">' + esc(i18n.t('res.disclaimer')) + '</p>';
    var box = $('navResults');
    box.innerHTML = html;
    resultsShown = true;
  }

  function refreshChecklistOnly() {
    // Called when the student changes a choice in a conflict group.
    var profile = readProfile();
    profile.choices = loadProfile().choices;
    var plan = lastPlan = NavPlan.buildPlan(cleanProfile(profile), {
      rules: R.RULES, items: R.ITEMS, today: E.todayISO(), schemes: typeof SCHOLARSHIPS !== 'undefined' ? SCHOLARSHIPS : []
    });
    $('navChecklist').innerHTML = checklistHtml(plan);
  }

  // ── Events ──────────────────────────────────────────────────
  function save() {
    var p = cleanProfile(readProfile());
    store(KEY_PROFILE, JSON.stringify(p));
    return p;
  }

  function onFormChange(e) {
    var t = e.target;
    if (t.matches('[data-cert-mode]')) {
      var row = t.closest('[data-cert-row]');
      row.querySelector('[data-cert-date]').disabled = t.value !== 'yes';
    }
    save();
    // The list of certificates depends on category, minority, special status and state.
    if (t.id === 'nCategory' || t.id === 'nMinority' || t.id === 'nState' || t.closest('#nSpecial')) {
      buildCerts(loadProfile());
    }
  }

  function onResultsClick(e) {
    var d = e.target.closest('[data-detail]');
    if (d && typeof openScholarshipModal === 'function') {
      var rec = SCHOLARSHIPS.filter(function (s) { return s.id === parseInt(d.getAttribute('data-detail'), 10); })[0];
      if (rec) openScholarshipModal(rec);
      return;
    }
    if (e.target.id === 'navPrint') window.print();
  }

  function onResultsChange(e) {
    var r = e.target.closest('[data-conflict]');
    if (!r) return;
    var p = loadProfile();
    p.choices = p.choices || {};
    p.choices[r.getAttribute('data-conflict')] = r.value === 'none' ? 'none' : parseInt(r.value, 10);
    store(KEY_PROFILE, JSON.stringify(p));
    refreshChecklistOnly();
  }

  function clearAll() {
    drop(KEY_PROFILE);
    $('navForm').reset();
    var p = emptyProfile();
    buildSelects(p); buildChecks(p); buildCerts(p);
    $('navResults').innerHTML = '';
    resultsShown = false;
    showStep(1);
    notice(i18n.t('nav.cleared'));
  }

  function init() {
    if (!$('navForm')) return;
    i18n = NavI18n.make(NavLocales, initialLang());
    var p = loadProfile();
    buildSelects(p); buildChecks(p); buildCerts(p);
    applyLang();

    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        i18n.setLang(b.getAttribute('data-lang'));
        store(KEY_LANG, i18n.lang);
        applyLang();
      });
    });

    var form = $('navForm');
    form.addEventListener('change', onFormChange);
    form.addEventListener('input', function (e) { if (e.target.type === 'number' || e.target.type === 'date') save(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (step < TOTAL_STEPS) { if (step === 1 && !validateStep1()) return; showStep(step + 1); return; }
      if (!validateStep1()) { showStep(1); return; }
      save();
      renderResults();
      $('navResults').focus();
      $('navResults').scrollIntoView({ block: 'start' });
    });
    $('navNext').addEventListener('click', function () {
      if (step === 1 && !validateStep1()) return;
      showStep(step + 1);
    });
    $('navBack').addEventListener('click', function () { notice(''); showStep(step - 1); });
    $('navClear').addEventListener('click', clearAll);
    $('navResults').addEventListener('click', onResultsClick);
    $('navResults').addEventListener('change', onResultsChange);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
