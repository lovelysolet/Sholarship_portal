// ============================================================
// legacy-matcher.js — Score-based matcher for schemes that do NOT yet have
// structured rules in rules.js.
//
// This is the original checkScholarshipMatch() from app.js, moved out of the
// page so it can be tested, with these fixes:
//   * Income limits are read for any "₹N Lakh" figure (the old parser knew only
//     six values, so schemes such as "Up to ₹2 Lakh" or "₹3 Lakh" had no income check).
//   * The student's exact income is used (the old code used the top of a bucket).
//   * Non-matches are returned with their reason (the old code dropped them).
//   * Closed schemes and passed deadlines are reported (the old code showed
//     closed schemes as "Strong match").
//   * Matching uses data.js tags, not scheme-name text.
//   * A scheme restricted to SC/ST/OBC/minority no longer matches a student who
//     said they are not in that group; the transgender-only scheme needs that gender.
//
// Results are labelled "rules not yet verified" in the UI. They never say
// "eligible"; the best they say is "likely".
// Works in the browser (window.NavLegacy) and in Node (require).
// ============================================================
(function (root, factory) {
  var deps = (typeof module === 'object' && module.exports)
    ? [require('./engine.js'), require('./states.js')]
    : [root.NavEngine, root.NavStates];
  var api = factory.apply(null, deps);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NavLegacy = api;
})(typeof self !== 'undefined' ? self : this, function (NavEngine, NavStates) {

  var LEVEL_TAGS = {
    'class9-10': ['school', 'class8', 'pre-matric'],
    'class11-12': ['school', 'class11-12', 'pre-matric', 'all-levels'],
    'iti-diploma': ['diploma', 'skill', 'all-levels'],
    'ug-general': ['ug', 'post-matric', 'higher-education', 'all-levels'],
    'ug-professional': ['ug', 'professional', 'engineering', 'medical', 'post-matric', 'higher-education', 'all-levels'],
    'pg': ['pg', 'post-matric', 'higher-education', 'all-levels'],
    'phd': ['phd', 'higher-education', 'all-levels'],
    'overseas': ['overseas', 'masters', 'all-levels']
  };

  // data.js tag -> student group
  var GROUP_TAGS = { sc: 'sc', st: 'st', obc: 'obc', ebc: 'obc', sbc: 'obc', mbc: 'obc', dnt: 'dnt', minority: 'minority' };

  /** Largest "₹N Lakh" figure in a text, in rupees. null when the text has none. */
  function incomeLimitFromText(text) {
    if (typeof text !== 'string') return null;
    var re = /([\d]+(?:\.\d+)?)\s*Lakh/gi, m, best = null;
    while ((m = re.exec(text))) {
      var v = Math.round(parseFloat(m[1]) * 100000);
      if (best === null || v > best) best = v;
    }
    return best;
  }

  /** Minimum marks written like "≥75%" in a text. null when absent. */
  function marksMinFromText(text) {
    if (typeof text !== 'string') return null;
    var m = /[≥>]=?\s*(\d{2})\s*%/.exec(text);
    return m ? parseInt(m[1], 10) : null;
  }

  /** Application window for a data.js record, using its status and deadline text. */
  function windowFor(s, today) {
    var tags = s.tags || [];
    if (s.status === 'closed' || tags.indexOf('closed') !== -1) {
      return { state: 'passed', date: NavEngine.parseDeadlineText(s.deadline), daysLeft: null };
    }
    if (tags.indexOf('rolling') !== -1) return { state: 'rolling', date: null, daysLeft: null };
    var date = NavEngine.parseDeadlineText(s.deadline);
    if (!date) return { state: 'unknown', date: null, daysLeft: null };
    var left = NavEngine.daysBetween(today, date);
    return { state: left < 0 ? 'passed' : 'open', date: date, daysLeft: left };
  }

  function has(arr, x) { return (arr || []).indexOf(x) !== -1; }

  /**
   * Matches one data.js record against a profile (same shape as engine.js).
   * Returns { schemeId, status, score, passed[], fails[], warnings[], window }
   *   status: 'likely' | 'possible' | 'partial' | 'nomatch'
   */
  function match(s, p, today) {
    var tags = s.tags || [], type = s.type || [];
    var score = 0, passed = [], fails = [], warnings = [];
    var special = Array.isArray(p.special) ? p.special : [];

    function fail(code, params) { fails.push({ code: code, params: params || {} }); }
    function done(status) {
      return { schemeId: s.id, status: status, score: Math.max(score, 0), passed: passed, fails: fails, warnings: warnings, window: windowFor(s, today) };
    }

    // Domicile
    var region = has(tags, 'northeast') ? 'ne-region' : (has(tags, 'jk') ? 'jk-ladakh' : null);
    if (has(type, 'rajasthan')) {
      if (p.state && p.state !== 'rajasthan') { fail('DOMICILE_MISMATCH', { states: ['rajasthan'] }); return done('nomatch'); }
      if (p.state) { score += 2; passed.push({ code: 'DOMICILE_OK' }); }
    } else if (region) {
      if (p.state && !NavStates.matches(p.state, region)) { fail('DOMICILE_MISMATCH', { region: region }); return done('nomatch'); }
      if (p.state) { score += 2; passed.push({ code: 'DOMICILE_OK' }); }
    } else {
      score += 1; // open to students from anywhere in India
    }

    // Gender
    if (has(type, 'girl') || s.gender === 'Female only') {
      if (p.gender && p.gender !== 'female') { fail('GENDER_MISMATCH', { required: 'female' }); return done('nomatch'); }
      if (p.gender) { score += 2; passed.push({ code: 'GENDER_OK' }); }
    }
    if (has(tags, 'other-gender')) {
      if (p.gender && p.gender !== 'other') { fail('GENDER_MISMATCH', { required: 'other' }); return done('nomatch'); }
      if (p.gender) { score += 2; passed.push({ code: 'GENDER_OK' }); }
    }

    // Special status
    var specialNeeds = [];
    if (has(type, 'pwd')) specialNeeds.push({ need: ['pwd'], pts: 3 });
    if (has(tags, 'capf')) specialNeeds.push({ need: ['capf'], pts: 3 });
    if (has(tags, 'railway')) specialNeeds.push({ need: ['railway'], pts: 3 });
    if (has(tags, 'police')) specialNeeds.push({ need: ['capf'], pts: 2 });
    if (has(tags, 'labour')) specialNeeds.push({ need: ['beedi'], pts: 3 });
    if (has(tags, 'orphan')) specialNeeds.push({ need: ['orphan', 'covid-orphan', 'capf'], pts: 3 });
    for (var i = 0; i < specialNeeds.length; i++) {
      var sn = specialNeeds[i];
      if (!sn.need.some(function (n) { return has(special, n); })) {
        fail('SPECIAL_MISMATCH', { required: sn.need });
        return done('nomatch');
      }
      score += sn.pts; passed.push({ code: 'SPECIAL_OK', params: { special: sn.need } });
    }

    // Overseas-only scheme (tag 'nos')
    if (has(tags, 'nos') && p.level && ['overseas', 'phd'].indexOf(p.level) === -1) {
      fail('LEVEL_MISMATCH', { allowed: ['overseas', 'phd'] });
      return done('nomatch');
    }

    // Social group
    var groups = [];
    tags.forEach(function (t) { if (GROUP_TAGS[t] && groups.indexOf(GROUP_TAGS[t]) === -1) groups.push(GROUP_TAGS[t]); });
    if (groups.length && (p.category || p.minority)) {
      var mine = [];
      if (GROUP_TAGS[p.category]) mine.push(GROUP_TAGS[p.category]);
      if (p.minority) mine.push('minority');
      if (!mine.some(function (g) { return groups.indexOf(g) !== -1; })) {
        fail('GROUP_MISMATCH', { allowed: groups });
        return done('nomatch');
      }
      score += 1; passed.push({ code: 'GROUP_OK', params: { groups: groups } });
    }

    // Study level
    if (p.level) {
      var wanted = LEVEL_TAGS[p.level] || [];
      if (tags.some(function (t) { return wanted.indexOf(t) !== -1; })) { score += 2; passed.push({ code: 'LEVEL_OK' }); }
      else if (has(tags, 'all-levels')) score += 1;
    }

    // Income (penalty, not a hard fail: the text limits in data.js are summaries)
    var limit = incomeLimitFromText(s.income);
    if (limit !== null && typeof p.income === 'number') {
      if (p.income > limit) { score -= 2; warnings.push({ code: 'INCOME_MAY_EXCEED', params: { income: p.income, max: limit } }); }
      else { score += 1; passed.push({ code: 'INCOME_OK', params: { income: p.income, max: limit } }); }
    }

    // Marks
    var minMarks = marksMinFromText(s.marks);
    if (minMarks !== null && typeof p.marks === 'number') {
      if (p.marks >= minMarks) { score += 1; passed.push({ code: 'MARKS_OK', params: { marks: p.marks, min: minMarks } }); }
      else { score -= 1; warnings.push({ code: 'MARKS_BELOW', params: { marks: p.marks, min: minMarks } }); }
    }

    if (score <= 0) { fail('LEGACY_NO_SIGNAL'); return done('nomatch'); }
    return done(score >= 5 ? 'likely' : (score >= 3 ? 'possible' : 'partial'));
  }

  return { match: match, windowFor: windowFor, incomeLimitFromText: incomeLimitFromText, marksMinFromText: marksMinFromText };
});
