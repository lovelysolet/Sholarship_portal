// ============================================================
// plan.js — Puts the engine pieces together for one student.
//
//   buildPlan(profile, { rules, items, schemes, today })
//
// Returns everything the results page shows, with no HTML in it, so the whole
// flow can be tested in Node:
//   groups     { eligible, possible, closed, ineligible }  (engine results, sorted)
//   conflicts  [{ key, members, clique, exclusiveGroup, verify, recommendation, choice }]
//   selected   ids of the schemes the checklist is built for
//   checklist  { items, warnings, error? }
//   legacy     { shown: [...], nomatch: [...] }   schemes without structured rules
//   loans      engine.loanHints(income)
//
// profile.choices maps a conflict key ("1-33") to the scheme id the student picked,
// or 'none'. Works in the browser (window.NavPlan) and in Node (require).
// ============================================================
(function (root, factory) {
  var deps = (typeof module === 'object' && module.exports)
    ? [require('./engine.js'), require('./legacy-matcher.js')]
    : [root.NavEngine, root.NavLegacy];
  var api = factory.apply(null, deps);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NavPlan = api;
})(typeof self !== 'undefined' ? self : this, function (E, Legacy) {

  function byAmountThenName(rulesById) {
    return function (a, b) {
      var A = rulesById[a.ruleId], B = rulesById[b.ruleId];
      var amtA = typeof A.amountPerYear === 'number' ? A.amountPerYear : -1;
      var amtB = typeof B.amountPerYear === 'number' ? B.amountPerYear : -1;
      if (amtA !== amtB) return amtB - amtA;
      return A.name < B.name ? -1 : (A.name > B.name ? 1 : 0);
    };
  }

  function isClique(members, rulesById) {
    for (var i = 0; i < members.length; i++)
      for (var j = i + 1; j < members.length; j++)
        if (!E.conflicts(rulesById[members[i]], rulesById[members[j]])) return false;
    return true;
  }

  function buildPlan(profile, ctx) {
    var rules = ctx.rules, today = ctx.today;
    var rulesById = {};
    rules.forEach(function (r) { rulesById[r.id] = r; });

    var results = E.evaluateAll(profile, rules, today);
    var sorter = byAmountThenName(rulesById);

    var groups = { eligible: [], possible: [], closed: [], ineligible: [] };
    results.forEach(function (r) {
      if (r.status === 'ineligible') groups.ineligible.push(r);
      else if (r.window.state === 'passed' && !r.held) groups.closed.push(r);
      else if (r.status === 'eligible') groups.eligible.push(r);
      else groups.possible.push(r);
    });
    Object.keys(groups).forEach(function (k) { groups[k].sort(sorter); });

    // Conflicts and the student's choice in each
    var choices = profile.choices || {};
    var resolved = E.resolveConflicts(results, rules);
    var selected = resolved.free.slice();
    var conflicts = resolved.groups.map(function (g) {
      var key = g.members.join('-');
      var clique = isClique(g.members, rulesById);
      var choice;
      if (clique && g.members.indexOf(choices[key]) !== -1) choice = choices[key];
      else if (clique && choices[key] === 'none') choice = 'none';
      else if (g.recommendation) choice = g.recommendation.keep[0];
      else choice = 'none';
      var picks = [];
      if (clique) { if (choice !== 'none') picks = [choice]; }
      else if (g.recommendation) picks = g.recommendation.keep.slice();
      picks.forEach(function (id) { selected.push(id); });
      return { key: key, members: g.members, clique: clique, exclusiveGroup: g.exclusiveGroup,
        verify: g.verify, recommendation: g.recommendation, choice: choice };
    });
    selected.sort(function (a, b) { return a - b; });

    var checklist = E.buildChecklist(selected, rules, ctx.items, profile, today);

    // Schemes that have no structured rules yet
    var ruleDataIds = {};
    rules.forEach(function (r) { ruleDataIds[r.dataId] = true; });
    var legacy = { shown: [], nomatch: [] };
    (ctx.schemes || []).forEach(function (s) {
      if (ruleDataIds[s.id]) return;
      var m = Legacy.match(s, profile, today);
      (m.status === 'nomatch' ? legacy.nomatch : legacy.shown).push({ scheme: s, match: m });
    });
    var order = { likely: 0, possible: 1, partial: 2 };
    legacy.shown.sort(function (a, b) {
      var pa = a.match.window.state === 'passed' ? 1 : 0, pb = b.match.window.state === 'passed' ? 1 : 0;
      if (pa !== pb) return pa - pb;
      return order[a.match.status] - order[b.match.status] || b.match.score - a.match.score;
    });

    return {
      today: today, groups: groups, conflicts: conflicts, selected: selected, checklist: checklist,
      legacy: legacy, loans: E.loanHints(typeof profile.income === 'number' ? profile.income : null)
    };
  }

  return { buildPlan: buildPlan, isClique: isClique };
});
