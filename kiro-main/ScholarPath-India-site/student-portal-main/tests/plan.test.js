'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Plan = require('../plan.js');
const { RULES, ITEMS } = require('../rules.js');
const { loadData, profile } = require('./helpers.js');

const { SCHOLARSHIPS } = loadData();
const ctx = today => ({ rules: RULES, items: ITEMS, schemes: SCHOLARSHIPS, today });
const plan = (p, today) => Plan.buildPlan(profile(p), ctx(today || '2026-11-01'));
const ids = list => list.map(r => r.ruleId);

test('every rule lands in exactly one group', () => {
  const p = plan({});
  const all = [].concat(ids(p.groups.eligible), ids(p.groups.possible), ids(p.groups.closed), ids(p.groups.ineligible));
  assert.equal(all.length, RULES.length);
  assert.equal(new Set(all).size, RULES.length);
});

test('a scheme whose last date has passed goes to "closed", not "eligible"', () => {
  const open = plan({ level: 'ug-professional', income: 300000 }, '2026-11-01');
  const late = plan({ level: 'ug-professional', income: 300000 }, '2026-12-21');
  assert.ok(ids(open.groups.eligible).includes(2));   // Pragati, last date 30-Nov-2026
  assert.ok(!ids(open.groups.closed).includes(2));
  assert.ok(ids(late.groups.closed).includes(2));
  assert.ok(!ids(late.groups.eligible).includes(2));
  assert.ok(ids(late.groups.eligible).includes(1));   // CSSS runs to 31-Dec-2026
});

test('empty profile does not crash and nothing is called eligible by accident', () => {
  const p = Plan.buildPlan({ level: '', state: '', gender: '', category: '', minority: false, special: [], income: null,
    marks: null, percentile80: '', held: [], certs: {}, termEnd: '', choices: {} }, ctx('2026-11-01'));
  assert.equal(p.groups.eligible.length, 0, 'unknown answers must never produce "eligible"');
  assert.ok(p.legacy.shown.length + p.legacy.nomatch.length > 0);
});

test('conflict between CSSS and UGC PG: default is the higher amount, student can override', () => {
  const base = { level: 'pg', income: 300000 };
  const def = plan(base);
  const c = def.conflicts.find(x => x.members.includes(1) && x.members.includes(6));
  assert.ok(c && c.clique);
  assert.equal(c.choice, 6);
  assert.ok(def.selected.includes(6) && !def.selected.includes(1));

  const picked = plan(Object.assign({ choices: { [c.key]: 1 } }, base));
  assert.ok(picked.selected.includes(1) && !picked.selected.includes(6));
  assert.ok(picked.checklist.items.some(i => i.id === 'apply:1') && !picked.checklist.items.some(i => i.id === 'apply:6'));

  const none = plan(Object.assign({ choices: { [c.key]: 'none' } }, base));
  assert.ok(!none.selected.includes(1) && !none.selected.includes(6));

  // A stale choice for a scheme that is not in the group is ignored.
  const stale = plan(Object.assign({ choices: { [c.key]: 999 } }, base));
  assert.equal(stale.conflicts.find(x => x.key === c.key).choice, 6);
});

test('unknown amounts: nothing is selected until the student chooses', () => {
  const base = { level: 'ug-professional', income: 200000, minority: true, marks: 80 };
  const p = plan(base);
  const c = p.conflicts.find(x => x.members.includes(1) && x.members.includes(33));
  assert.equal(c.recommendation, null);
  assert.equal(c.choice, 'none');
  assert.ok(!p.selected.includes(1) && !p.selected.includes(33));
  const chosen = plan(Object.assign({ choices: { [c.key]: 33 } }, base));
  assert.ok(chosen.selected.includes(33));
});

test('welfare schemes are never dropped because of a merit choice', () => {
  const p = plan({ level: 'ug-professional', income: 200000, minority: true, marks: 80, special: ['pwd'] });
  assert.ok(p.selected.includes(32) || p.groups.possible.concat(p.groups.eligible).every(r => r.ruleId !== 32));
  assert.ok(p.selected.includes(3), 'Saksham (welfare) stays selected');
});

test('PwD student: checklist has UDID consent before the NSP application', () => {
  const p = plan({ level: 'ug-professional', income: 300000, special: ['pwd'] });
  const order = p.checklist.items.map(i => i.id);
  assert.ok(order.indexOf('disability-cert') < order.indexOf('udid-consent'));
  assert.ok(order.indexOf('udid-consent') < order.indexOf('apply:3'));
});

test('already holding a scheme moves the clashing one to "ineligible" with a reason', () => {
  const p = plan({ level: 'pg', income: 300000, held: [1] });
  const r = p.groups.ineligible.find(x => x.ruleId === 6);
  assert.ok(r);
  assert.equal(r.fails[0].code, 'ALREADY_HOLDS');
  assert.equal(p.conflicts.length, 0);
});

test('legacy schemes: closed ones are flagged, rule-backed ones are not repeated', () => {
  const p = plan({ level: 'ug-general', state: 'bihar', income: 100000, marks: 90 }, '2026-12-21');
  const shownIds = p.legacy.shown.concat(p.legacy.nomatch).map(x => x.scheme.id);
  RULES.forEach(r => assert.ok(!shownIds.includes(r.dataId), 'rule-backed scheme repeated in legacy: ' + r.dataId));
  const kotak = p.legacy.shown.concat(p.legacy.nomatch).find(x => x.scheme.id === 26);
  assert.equal(kotak.match.window.state, 'passed');
  // open ones are listed before closed ones
  const states = p.legacy.shown.map(x => x.match.window.state === 'passed');
  assert.deepEqual(states, states.slice().sort((a, b) => a - b));
});

test('loan hints follow income', () => {
  assert.equal(plan({ income: 300000 }).loans.csis, 'yes');
  assert.equal(plan({ income: 700000 }).loans.csis, 'no');
  assert.equal(plan({ income: 700000 }).loans.pmVidyalaxmi3, 'yes');
  assert.equal(plan({ income: null }).loans.pmVidyalaxmi3, 'unknown');
});

test('same input and same date always give the same plan', () => {
  assert.deepEqual(plan({ level: 'pg', income: 300000 }), plan({ level: 'pg', income: 300000 }));
});
