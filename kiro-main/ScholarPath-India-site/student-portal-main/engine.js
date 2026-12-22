// ============================================================
// engine.js — Eligibility engine (no DOM, no globals)
//
// Pure functions, so the same file runs in the browser (window.NavEngine)
// and in Node for unit tests (require).
//
//   evaluate(profile, rule, today)         -> one scheme result
//   evaluateAll(profile, rules, today)     -> results for every rule
//   resolveConflicts(results, rules)       -> mutually exclusive schemes + best pick
//   buildChecklist(ids, rules, items, profile, today)
//                                          -> ordered documents/steps + warnings
//   loanHints(income)                      -> education-loan subsidy hints
//
// A "profile" looks like:
//   { level, state, gender, category, minority, special: [], income, marks,
//     percentile80: 'yes'|'no'|'unknown', held: [ruleIds],
//     certs: { 'income-cert': { have: true, issued: 'YYYY-MM-DD' } }, termEnd }
// `today` is always an ISO date string 'YYYY-MM-DD' passed in by the caller,
// so results are repeatable in tests.
//
// Reasons are returned as { code, params } and turned into text by i18n.js,
// so the engine itself has no English or Hindi in it.
// ============================================================
(function (root, factory) {
  var deps = (typeof module === 'object' && module.exports)
    ? [require('./states.js')]
    : [root.NavStates];
  var api = factory.apply(null, deps);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NavEngine = api;
})(typeof self !== 'undefined' ? self : this, function (NavStates) {

  var DAY_MS = 86400000;
  var SOON_DAYS = 30;          // certificate "expires soon" window
  var DEADLINE_SOON_DAYS = 14; // deadline "closing soon" window

  // ── Dates (ISO strings, UTC arithmetic so time zones never shift a day) ──
  function parseISO(s) {
    if (typeof s !== 'string') return NaN;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return NaN;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(t);
    // Reject impossible dates such as 2026-02-31.
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return NaN;
    return t;
  }

  function toISO(ms) {
    var d = new Date(ms);
    var mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    var dd = String(d.getUTCDate()).padStart(2, '0');
    return d.getUTCFullYear() + '-' + mm + '-' + dd;
  }

  /** Today's date in the user's own time zone as 'YYYY-MM-DD'. */
  function todayISO(now) {
    var d = now || new Date();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  /** Whole days from `fromISO` to `toISO` (negative when `toISO` is earlier). */
  function daysBetween(fromISO, toISOStr) {
    return Math.round((parseISO(toISOStr) - parseISO(fromISO)) / DAY_MS);
  }

  /** Adds calendar months, clamping to the last day (31 Jan + 1 month = 28/29 Feb). */
  function addMonths(iso, months) {
    var t = parseISO(iso);
    if (isNaN(t)) return null;
    var d = new Date(t);
    var day = d.getUTCDate();
    var target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
    var lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(day, lastDay));
    return toISO(target.getTime());
  }

  /**
   * Parses the first dd-Mon-yyyy date in a free-text deadline from data.js,
   * e.g. "30-Nov-2026 (Top Class College); ..." -> '2026-11-30'. Returns null if none.
   */
  function parseDeadlineText(text) {
    if (typeof text !== 'string') return null;
    var months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    var m = /(\d{1,2})-([A-Za-z]{3})-(\d{4})/.exec(text);
    if (!m) return null;
    var mon = months[m[2].toLowerCase()];
    if (!mon) return null;
    var iso = m[3] + '-' + String(mon).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
    return isNaN(parseISO(iso)) ? null : iso;
  }

  // ── Application window ───────────────────────────────────────
  function windowOf(rule, today) {
    var dl = rule.deadline || {};
    if (dl.rolling) return { state: 'rolling', date: null, daysLeft: null };
    if (!dl.date) return { state: 'unknown', date: null, daysLeft: null };
    var left = daysBetween(today, dl.date);
    return { state: left < 0 ? 'passed' : 'open', date: dl.date, daysLeft: left };
  }

  // ── Profile helpers ──────────────────────────────────────────
  function isNum(n) { return typeof n === 'number' && isFinite(n); }

  function profileGroups(profile) {
    var g = [];
    if (['sc', 'st', 'obc', 'dnt'].indexOf(profile.category) !== -1) g.push(profile.category);
    if (profile.minority) g.push('minority');
    return g;
  }

  function intersect(a, b) {
    return a.filter(function (x) { return b.indexOf(x) !== -1; });
  }

  // ── evaluate ─────────────────────────────────────────────────
  /**
   * Checks one student profile against one rule's criteria.
   * Returns { ruleId, status, passed[], fails[], missing[], confirm[], notices[], window }.
   *   status 'ineligible' : at least one criterion fails (fails[] says which)
   *   status 'possible'   : nothing fails but a needed fact is unknown (missing[] says which)
   *   status 'eligible'   : every checkable criterion passes (confirm[] lists what we cannot check)
   * An unknown fact never counts as a pass.
   */
  function evaluate(profile, rule, today) {
    var c = rule.criteria || {};
    var passed = [], fails = [], missing = [], confirm = [], notices = [];

    // Study level
    if (c.levels) {
      if (!profile.level) missing.push('level');
      else if (c.levels.indexOf(profile.level) !== -1) passed.push({ code: 'LEVEL_OK' });
      else fails.push({ code: 'LEVEL_MISMATCH', params: { allowed: c.levels } });
    }

    // Domicile
    if (c.domicile) {
      if (!profile.state) missing.push('state');
      else {
        var ok = c.domicile.states
          ? c.domicile.states.indexOf(profile.state) !== -1
          : NavStates.matches(profile.state, c.domicile.region);
        if (ok) passed.push({ code: 'DOMICILE_OK' });
        else fails.push({ code: 'DOMICILE_MISMATCH', params: { states: c.domicile.states || null, region: c.domicile.region || null } });
      }
    }

    // Gender
    if (c.gender) {
      if (!profile.gender) missing.push('gender');
      else if (profile.gender === c.gender) passed.push({ code: 'GENDER_OK' });
      else fails.push({ code: 'GENDER_MISMATCH', params: { required: c.gender } });
    }

    // Social category / minority
    if (c.groups) {
      var mine = profileGroups(profile);
      var hit = intersect(mine, c.groups);
      if (hit.length) passed.push({ code: 'GROUP_OK', params: { groups: hit } });
      else if (!profile.category && !profile.minority) missing.push('category');
      else fails.push({ code: 'GROUP_MISMATCH', params: { allowed: c.groups } });
    }

    // Special status (PwD, orphan, ward of ...)
    if (c.special) {
      var sp = Array.isArray(profile.special) ? profile.special : null;
      if (sp === null) missing.push('special');
      else {
        var shit = intersect(sp, c.special);
        if (shit.length) passed.push({ code: 'SPECIAL_OK', params: { special: shit } });
        else fails.push({ code: 'SPECIAL_MISMATCH', params: { required: c.special } });
      }
    }

    // Family income
    if (isNum(c.incomeMax)) {
      if (!isNum(profile.income)) missing.push('income');
      else {
        var within = c.incomeStrict ? profile.income < c.incomeMax : profile.income <= c.incomeMax;
        if (within) {
          passed.push({ code: 'INCOME_OK', params: { income: profile.income, max: c.incomeMax } });
          if (profile.income === c.incomeMax) confirm.push({ code: 'INCOME_AT_LIMIT', params: { max: c.incomeMax } });
        } else {
          fails.push({ code: 'INCOME_ABOVE', params: { income: profile.income, max: c.incomeMax, strict: !!c.incomeStrict } });
        }
      }
    }

    // Minimum marks
    if (isNum(c.minPercent)) {
      if (!isNum(profile.marks)) missing.push('marks');
      else if (profile.marks >= c.minPercent) passed.push({ code: 'MARKS_OK', params: { marks: profile.marks, min: c.minPercent } });
      else fails.push({ code: 'MARKS_BELOW', params: { marks: profile.marks, min: c.minPercent } });
    }

    // 80th percentile (cannot be derived from a percentage, so it is asked directly)
    if (c.percentile80) {
      if (profile.percentile80 === 'yes') passed.push({ code: 'PERCENTILE_OK' });
      else if (profile.percentile80 === 'no') fails.push({ code: 'PERCENTILE_NO' });
      else missing.push('percentile80');
    }

    (rule.confirm || []).forEach(function (code) { confirm.push({ code: code }); });
    (rule.notices || []).forEach(function (n) {
      if (profile.state && n.states.indexOf(profile.state) !== -1) notices.push({ code: n.code });
    });

    if (!passed.length && !fails.length && !missing.length) passed.push({ code: 'NO_CHECKABLE_LIMITS' });

    var status = fails.length ? 'ineligible' : (missing.length ? 'possible' : 'eligible');
    return {
      ruleId: rule.id, status: status, passed: passed, fails: fails, missing: missing,
      confirm: confirm, notices: notices, window: windowOf(rule, today)
    };
  }

  // ── Conflicts ────────────────────────────────────────────────
  function conflicts(a, b) {
    if (a.id === b.id) return false;
    if (a.exclusiveGroup && a.exclusiveGroup === b.exclusiveGroup) return true;
    if (a.exclusiveWith && a.exclusiveWith.indexOf(b.id) !== -1) return true;
    if (b.exclusiveWith && b.exclusiveWith.indexOf(a.id) !== -1) return true;
    return false;
  }

  function ruleMap(rules) {
    var m = {};
    rules.forEach(function (r) { m[r.id] = r; });
    return m;
  }

  /**
   * Runs evaluate() for every rule, then applies "benefits already received".
   * A scheme that is exclusive with something the student already holds becomes
   * 'ineligible' with an ALREADY_HOLDS reason that names that scheme.
   */
  function evaluateAll(profile, rules, today) {
    var map = ruleMap(rules);
    var held = Array.isArray(profile.held) ? profile.held : [];
    return rules.map(function (rule) {
      var res = evaluate(profile, rule, today);
      res.held = held.indexOf(rule.id) !== -1;
      held.forEach(function (hid) {
        var hr = map[hid];
        if (hr && conflicts(rule, hr)) {
          res.fails.push({ code: 'ALREADY_HOLDS', params: { schemeId: hr.id, scheme: hr.name } });
          res.status = 'ineligible';
        }
      });
      return res;
    });
  }

  function* subsets(items) {
    var n = items.length;
    for (var mask = 1; mask < (1 << n); mask++) {
      var s = [];
      for (var i = 0; i < n; i++) if (mask & (1 << i)) s.push(items[i]);
      yield s;
    }
  }

  function isIndependent(set, map) {
    for (var i = 0; i < set.length; i++)
      for (var j = i + 1; j < set.length; j++)
        if (conflicts(map[set[i]], map[set[j]])) return false;
    return true;
  }

  /**
   * Finds schemes the student cannot combine and, where amounts are known,
   * the combination with the highest yearly total.
   *
   * Only schemes that are not 'ineligible', not already held and whose window
   * is not 'passed' take part. Returns:
   *   { groups: [{ members, exclusiveGroup, verify, recommendation }], free }
   *   recommendation: { keep: [ids], drop: [ids], total } when every member has a known amount,
   *                   otherwise null (the UI then asks the student to choose, we never guess).
   *   free: ids of candidates that conflict with nobody.
   */
  function resolveConflicts(results, rules) {
    var map = ruleMap(rules);
    var cand = results.filter(function (r) {
      return r.status !== 'ineligible' && !r.held && r.window.state !== 'passed';
    });
    var ids = cand.map(function (r) { return r.ruleId; });
    var statusOf = {};
    cand.forEach(function (r) { statusOf[r.ruleId] = r.status; });

    // Connected components of the conflict graph
    var seen = {}, groups = [], free = [];
    ids.forEach(function (id) {
      if (seen[id]) return;
      var comp = [], stack = [id];
      seen[id] = true;
      while (stack.length) {
        var cur = stack.pop();
        comp.push(cur);
        ids.forEach(function (other) {
          if (!seen[other] && conflicts(map[cur], map[other])) { seen[other] = true; stack.push(other); }
        });
      }
      comp.sort(function (a, b) { return a - b; });
      if (comp.length === 1) free.push(comp[0]);
      else groups.push(comp);
    });

    var out = groups.map(function (members) {
      var anyGroup = null, verify = false;
      members.forEach(function (id) {
        var r = map[id];
        if (r.exclusiveGroup) { anyGroup = anyGroup || r.exclusiveGroup; if (r.exclusiveGroupVerify) verify = true; }
      });
      var allKnown = members.every(function (id) { return typeof map[id].amountPerYear === 'number'; });
      var recommendation = null;
      if (allKnown && members.length <= 16) {
        var best = null;
        for (var s of subsets(members)) {
          if (!isIndependent(s, map)) continue;
          var total = s.reduce(function (sum, id) { return sum + map[id].amountPerYear; }, 0);
          var eligibleCount = s.filter(function (id) { return statusOf[id] === 'eligible'; }).length;
          if (!best || total > best.total || (total === best.total && eligibleCount > best.eligibleCount)) {
            best = { keep: s, total: total, eligibleCount: eligibleCount };
          }
        }
        if (best) {
          recommendation = {
            keep: best.keep,
            drop: members.filter(function (id) { return best.keep.indexOf(id) === -1; }),
            total: best.total
          };
        }
      }
      return { members: members, exclusiveGroup: anyGroup, verify: verify, recommendation: recommendation };
    });

    return { groups: out, free: free.sort(function (a, b) { return a - b; }) };
  }

  // ── Checklist ────────────────────────────────────────────────
  /**
   * Kahn's algorithm. `nodes` is { id: { requires: [ids] } }. Throws an Error with
   * `.cycle` set (list of ids) when the dependencies loop.
   */
  function topoSort(nodes, order) {
    var ids = order.filter(function (id) { return nodes[id]; });
    var indeg = {}, out = {};
    ids.forEach(function (id) { indeg[id] = 0; out[id] = []; });
    ids.forEach(function (id) {
      nodes[id].requires.forEach(function (dep) {
        if (!nodes[dep]) return;
        indeg[id]++; out[dep].push(id);
      });
    });
    var queue = ids.filter(function (id) { return indeg[id] === 0; });
    var sorted = [];
    while (queue.length) {
      var id = queue.shift();
      sorted.push(id);
      out[id].forEach(function (next) { if (--indeg[next] === 0) queue.push(next); });
    }
    if (sorted.length !== ids.length) {
      var err = new Error('Dependency cycle in checklist items');
      err.cycle = ids.filter(function (id) { return indeg[id] > 0; });
      throw err;
    }
    return sorted;
  }

  function certInfo(item, cert, today) {
    // status: 'unknown' (not answered) | 'missing' | 'ok' | 'expired' | 'expiring' | 'nodate'
    if (!item.cert) return { status: 'todo' };
    if (!cert) return { status: 'unknown' };
    if (cert.have === false) return { status: 'missing' };
    if (!cert.issued || isNaN(parseISO(cert.issued))) return { status: 'nodate' };
    var info = { issued: cert.issued };
    if (typeof item.validityMonths === 'number') {
      info.expiresOn = addMonths(cert.issued, item.validityMonths);
      var left = daysBetween(today, info.expiresOn);
      info.status = left < 0 ? 'expired' : (left <= SOON_DAYS ? 'expiring' : 'ok');
    } else {
      info.status = 'ok';
    }
    return info;
  }

  /**
   * Builds the personal checklist for the chosen schemes.
   * Returns { items, warnings, error? }.
   *   items    : ordered so every item comes after the things it requires
   *   warnings : [{ code, params, itemId?, ruleId? }]
   */
  function buildChecklist(selectedIds, rules, items, profile, today) {
    var map = ruleMap(rules);
    var chosen = selectedIds.filter(function (id) { return map[id]; });
    var nodes = {}, order = [];
    var certs = profile.certs || {};

    function addItem(id, ruleId) {
      var def = items[id];
      if (!def) throw new Error('Unknown checklist item: ' + id);
      if (!nodes[id]) {
        nodes[id] = { id: id, kind: def.kind, requires: def.requires.slice(), ruleIds: [], noteCode: def.noteCode || null,
          validityMonths: def.validityMonths, validityVerified: def.validityVerified };
        order.push(id);
        def.requires.forEach(function (dep) { addItem(dep, ruleId); });
      }
      if (nodes[id].ruleIds.indexOf(ruleId) === -1) nodes[id].ruleIds.push(ruleId);
    }

    chosen.forEach(function (rid) {
      var rule = map[rid];
      var applyId = 'apply:' + rid;
      var reqs = [];
      rule.needs.forEach(function (n) { addItem(n, rid); reqs.push(n); });
      nodes[applyId] = { id: applyId, kind: 'apply', requires: reqs, ruleIds: [rid], ruleId: rid, window: windowOf(rule, today) };
      order.push(applyId);
      // Items shared by several schemes collect every scheme id.
      var visited = {};
      reqs.forEach(function (n) { markTransitive(n, rid, visited); });
    });

    function markTransitive(id, rid, visited) {
      if (visited[id]) return; // also stops endless loops on cycles
      visited[id] = true;
      if (nodes[id].ruleIds.indexOf(rid) === -1) nodes[id].ruleIds.push(rid);
      nodes[id].requires.forEach(function (dep) { if (nodes[dep]) markTransitive(dep, rid, visited); });
    }

    var sortedIds;
    try { sortedIds = topoSort(nodes, order); }
    catch (e) {
      if (e.cycle) return { items: [], warnings: [], error: { code: 'CYCLE', cycle: e.cycle } };
      throw e;
    }

    var warnings = [];
    var list = sortedIds.map(function (id, idx) {
      var n = nodes[id];
      var out = { id: id, kind: n.kind, order: idx + 1, requires: n.requires, ruleIds: n.ruleIds, noteCode: n.noteCode };
      if (n.kind === 'apply') {
        out.ruleId = n.ruleId; out.window = n.window; out.status = 'todo';
        return out;
      }
      var info = certInfo(items[id], certs[id], today);
      out.status = info.status; out.issued = info.issued || null; out.expiresOn = info.expiresOn || null;
      out.validityVerified = items[id].validityVerified;
      return out;
    });

    // Certificate warnings
    list.forEach(function (it) {
      if (it.kind === 'apply') return;
      var def = items[it.id];
      if (!def.cert) return;
      if (it.status === 'nodate' && typeof def.validityMonths === 'number') {
        warnings.push({ code: 'CERT_DATE_MISSING', itemId: it.id });
      }
      if (it.status === 'expired') {
        warnings.push({ code: 'CERT_EXPIRED', itemId: it.id, params: { issued: it.issued, expiresOn: it.expiresOn } });
        return;
      }
      if (!it.expiresOn) return;
      var flagged = false;
      it.ruleIds.forEach(function (rid) {
        var w = windowOf(map[rid], today);
        if (w.date && it.expiresOn < w.date && w.state !== 'passed') {
          warnings.push({ code: 'CERT_EXPIRES_BEFORE_DEADLINE', itemId: it.id, ruleId: rid, params: { expiresOn: it.expiresOn, deadline: w.date } });
          flagged = true;
        }
      });
      if (profile.termEnd && !isNaN(parseISO(profile.termEnd)) && it.expiresOn < profile.termEnd) {
        warnings.push({ code: 'CERT_EXPIRES_BEFORE_TERM_END', itemId: it.id, params: { expiresOn: it.expiresOn, termEnd: profile.termEnd } });
        flagged = true;
      }
      if (!flagged && it.status === 'expiring') {
        warnings.push({ code: 'CERT_EXPIRING_SOON', itemId: it.id, params: { expiresOn: it.expiresOn } });
      }
    });

    // Deadline warnings
    chosen.forEach(function (rid) {
      var w = windowOf(map[rid], today);
      if (w.state === 'passed') warnings.push({ code: 'DEADLINE_PASSED', ruleId: rid, params: { date: w.date } });
      else if (w.state === 'open' && w.daysLeft <= DEADLINE_SOON_DAYS) warnings.push({ code: 'DEADLINE_SOON', ruleId: rid, params: { date: w.date, days: w.daysLeft } });
      else if (w.state === 'unknown') warnings.push({ code: 'DEADLINE_UNKNOWN', ruleId: rid });
    });

    return { items: list, warnings: warnings };
  }

  // ── Education loan hints ─────────────────────────────────────
  // Limits come from the SUBSIDIES records in data.js:
  //   PM-Vidyalaxmi 3% interest subvention: income up to Rs 8 lakh
  //   PM-USP CSIS (full interest subsidy):  income up to Rs 4.5 lakh
  var LOAN_LIMITS = { pmVidyalaxmi3: 800000, csis: 450000 };

  function loanHints(income) {
    function check(limit) {
      if (!isNum(income)) return 'unknown';
      return income <= limit ? 'yes' : 'no';
    }
    return { pmVidyalaxmi3: check(LOAN_LIMITS.pmVidyalaxmi3), csis: check(LOAN_LIMITS.csis), limits: LOAN_LIMITS };
  }

  return {
    parseISO: parseISO, toISO: toISO, todayISO: todayISO, daysBetween: daysBetween,
    addMonths: addMonths, parseDeadlineText: parseDeadlineText, windowOf: windowOf,
    evaluate: evaluate, evaluateAll: evaluateAll, conflicts: conflicts,
    resolveConflicts: resolveConflicts, buildChecklist: buildChecklist, topoSort: topoSort,
    loanHints: loanHints, SOON_DAYS: SOON_DAYS, DEADLINE_SOON_DAYS: DEADLINE_SOON_DAYS
  };
});
