'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const { RULES, ITEMS, byId } = require('../rules.js');
const { profile } = require('./helpers.js');

const TODAY = '2026-12-21';
const rule = id => byId(id);
const run = (id, p, today) => E.evaluate(profile(p), rule(id), today || TODAY);
const codes = list => list.map(x => x.code);

// ── Dates ─────────────────────────────────────────────────────
test('addMonths clamps to the last day of the month', () => {
  assert.equal(E.addMonths('2025-01-31', 1), '2025-02-28');
  assert.equal(E.addMonths('2024-02-29', 12), '2025-02-28');
  assert.equal(E.addMonths('2025-12-21', 12), '2026-12-21');
});

test('parseISO rejects impossible dates', () => {
  assert.ok(isNaN(E.parseISO('2026-02-31')));
  assert.ok(isNaN(E.parseISO('21-12-2026')));
  assert.ok(!isNaN(E.parseISO('2026-12-21')));
});

test('parseDeadlineText reads the first dd-Mon-yyyy date', () => {
  assert.equal(E.parseDeadlineText('30-Nov-2026'), '2026-11-30');
  assert.equal(E.parseDeadlineText('30-Nov-2026 (Top Class College); Top Class School CLOSED (15-Nov-2026)'), '2026-11-30');
  assert.equal(E.parseDeadlineText('CLOSED (15-Nov-2026 deadline passed)'), '2026-11-15');
  assert.equal(E.parseDeadlineText('Check Rajasthan SSO portal'), null);
});

// ── evaluate: income ──────────────────────────────────────────
test('Pragati: income exactly at the limit is eligible but flagged to confirm', () => {
  const r = run(2, { income: 800000 });
  assert.equal(r.status, 'eligible');
  assert.ok(codes(r.confirm).includes('INCOME_AT_LIMIT'));
});

test('Pragati: one rupee above the limit is ineligible with the exact reason', () => {
  const r = run(2, { income: 800001 });
  assert.equal(r.status, 'ineligible');
  assert.deepEqual(r.fails.map(f => f.code), ['INCOME_ABOVE']);
  assert.equal(r.fails[0].params.max, 800000);
});

test('Ishan Uday: "below" 4.5 lakh means exactly 4.5 lakh fails', () => {
  assert.equal(run(5, { state: 'assam', level: 'ug-general', income: 450000 }).status, 'ineligible');
  assert.equal(run(5, { state: 'assam', level: 'ug-general', income: 449999 }).status, 'eligible');
});

test('missing income gives "possible" and names the missing fact', () => {
  const r = run(2, { income: null });
  assert.equal(r.status, 'possible');
  assert.deepEqual(r.missing, ['income']);
});

// ── evaluate: other criteria ──────────────────────────────────
test('Pragati: wrong gender and wrong level are both reported', () => {
  const r = run(2, { gender: 'male', level: 'ug-general' });
  assert.equal(r.status, 'ineligible');
  assert.deepEqual(codes(r.fails).sort(), ['GENDER_MISMATCH', 'LEVEL_MISMATCH']);
});

test('unknown gender is "possible", never a silent pass', () => {
  const r = run(2, { gender: '' });
  assert.equal(r.status, 'possible');
  assert.ok(r.missing.includes('gender'));
});

test('domicile: North-East region is matched through the state list', () => {
  assert.equal(run(5, { state: 'meghalaya', level: 'ug-general', income: 100000 }).status, 'eligible');
  const r = run(5, { state: 'rajasthan', level: 'ug-general', income: 100000 });
  assert.equal(r.status, 'ineligible');
  assert.equal(r.fails[0].code, 'DOMICILE_MISMATCH');
  assert.equal(run(5, { state: '', level: 'ug-general', income: 100000 }).status, 'possible');
});

test('J&K scheme matches both Jammu & Kashmir and Ladakh', () => {
  assert.equal(run(17, { state: 'ladakh', income: 1 }).status, 'eligible');
  assert.equal(run(17, { state: 'jammu-kashmir', income: 1 }).status, 'eligible');
  assert.equal(run(17, { state: 'bihar', income: 1 }).status, 'ineligible');
});

test('CSSS: 80th percentile answer drives the result', () => {
  assert.equal(run(1, { percentile80: 'yes' }).status, 'eligible');
  assert.equal(run(1, { percentile80: 'no' }).fails[0].code, 'PERCENTILE_NO');
  const r = run(1, { percentile80: 'unknown' });
  assert.equal(r.status, 'possible');
  assert.deepEqual(r.missing, ['percentile80']);
});

test('CM Higher Education: marks at 60 pass, 59 fail, unknown is possible', () => {
  assert.equal(run(18, { level: 'ug-general', income: 200000, marks: 60 }).status, 'eligible');
  const low = run(18, { level: 'ug-general', income: 200000, marks: 59 });
  assert.equal(low.status, 'ineligible');
  assert.equal(low.fails[0].code, 'MARKS_BELOW');
  assert.equal(run(18, { level: 'ug-general', income: 200000, marks: null }).status, 'possible');
});

test('special status: PwD scheme needs pwd, an empty list fails, null is unknown', () => {
  assert.equal(run(3, { special: ['pwd'] }).status, 'eligible');
  assert.equal(run(3, { special: [] }).fails[0].code, 'SPECIAL_MISMATCH');
  assert.equal(run(3, { special: null }).status, 'possible');
  // A student can hold several special statuses at once.
  assert.equal(run(3, { special: ['orphan', 'pwd'] }).status, 'eligible');
});

test('groups: minority checkbox counts next to the caste category', () => {
  const base = { level: 'ug-general', state: 'rajasthan', income: 100000 };
  assert.equal(run(23, Object.assign({ category: 'general', minority: true }, base)).status, 'eligible');
  assert.equal(run(23, Object.assign({ category: 'obc', minority: false }, base)).status, 'eligible');
  assert.equal(run(23, Object.assign({ category: 'general', minority: false }, base)).fails[0].code, 'GROUP_MISMATCH');
  assert.equal(run(23, Object.assign({ category: '', minority: false }, base)).status, 'possible');
});

test('state notice: YASASVI warns Rajasthan students and nobody else', () => {
  const raj = run(7, { category: 'obc', level: 'ug-general', state: 'rajasthan' });
  assert.deepEqual(codes(raj.notices), ['YASASVI_STATES']);
  assert.deepEqual(run(7, { category: 'obc', level: 'ug-general', state: 'bihar' }).notices, []);
});

test('scheme-specific conditions we cannot check are returned as confirm items', () => {
  const r = run(2, {});
  assert.ok(codes(r.confirm).includes('FAMILY_LIMIT_2_GIRLS'));
  assert.ok(codes(r.confirm).includes('AICTE_INSTITUTE'));
});

test('no result is ever returned without a reason', () => {
  const levels = ['class9-10', 'class11-12', 'iti-diploma', 'ug-general', 'ug-professional', 'pg', 'phd', 'overseas', ''];
  const states = ['rajasthan', 'assam', 'ladakh', 'bihar', ''];
  const genders = ['female', 'male', 'other', ''];
  const cats = ['general', 'obc', 'sc', 'st', 'dnt', ''];
  const specials = [[], ['pwd'], ['orphan'], ['capf', 'pwd'], null];
  const incomes = [0, 200000, 450000, 800000, 2000000, null];
  let n = 0;
  for (const level of levels) for (const state of states) for (const gender of genders)
    for (const category of cats) for (const special of specials) for (const income of incomes) {
      const p = profile({ level, state, gender, category, special, income, minority: n % 2 === 0, marks: n % 3 === 0 ? null : 70, percentile80: ['yes', 'no', 'unknown'][n % 3] });
      n++;
      for (const res of E.evaluateAll(p, RULES, TODAY)) {
        if (res.status === 'ineligible') assert.ok(res.fails.length > 0, `rule ${res.ruleId} ineligible without a reason`);
        else if (res.status === 'possible') assert.ok(res.missing.length > 0 && res.fails.length === 0, `rule ${res.ruleId} possible without missing facts`);
        else assert.ok(res.passed.length > 0 && res.fails.length === 0 && res.missing.length === 0, `rule ${res.ruleId} eligible without a reason`);
      }
    }
  assert.ok(n > 1000);
});

// ── Application window ────────────────────────────────────────
test('window: open with days left, passed, unknown, rolling', () => {
  assert.deepEqual(E.windowOf(rule(1), TODAY), { state: 'open', date: '2026-12-31', daysLeft: 10 });
  assert.equal(E.windowOf(rule(1), '2026-12-31').state, 'open');     // last day still counts
  assert.equal(E.windowOf(rule(1), '2027-01-01').state, 'passed');
  assert.equal(E.windowOf(rule(2), TODAY).state, 'passed');          // 30-Nov-2026
  assert.equal(E.windowOf(rule(18), TODAY).state, 'unknown');
  assert.equal(E.windowOf({ deadline: { rolling: true, date: null } }, TODAY).state, 'rolling');
});

// ── Already-held benefits and conflicts ───────────────────────
test('a student who already holds CSSS cannot also take another NSP merit scheme', () => {
  const results = E.evaluateAll(profile({ level: 'pg', held: [1] }), RULES, '2026-11-01');
  const ugcPg = results.find(r => r.ruleId === 6);
  assert.equal(ugcPg.status, 'ineligible');
  assert.equal(ugcPg.fails[0].code, 'ALREADY_HOLDS');
  assert.match(ugcPg.fails[0].params.scheme, /CSSS/);
  assert.equal(results.find(r => r.ruleId === 1).held, true);
  // Welfare schemes are not blocked.
  assert.notEqual(results.find(r => r.ruleId === 23).fails.some(f => f.code === 'ALREADY_HOLDS'), true);
});

test('two merit schemes both open: recommends the higher yearly amount', () => {
  const res = E.evaluateAll(profile({ level: 'pg', income: 300000 }), RULES, '2026-11-01');
  const c = E.resolveConflicts(res, RULES);
  const g = c.groups.find(x => x.members.includes(1) && x.members.includes(6));
  assert.ok(g, 'CSSS and UGC PG should conflict');
  assert.equal(g.exclusiveGroup, 'nsp-merit');
  assert.equal(g.verify, true);                 // UGC PG membership is unconfirmed
  assert.deepEqual(g.recommendation.keep, [6]); // 1,50,000 beats 12,000
  assert.deepEqual(g.recommendation.drop.filter(id => [1, 6].includes(id)), [1]);
});

test('when an amount is unknown no recommendation is made', () => {
  const res = E.evaluateAll(profile({ level: 'ug-professional', income: 200000, minority: true, marks: 80 }), RULES, '2026-11-01');
  const c = E.resolveConflicts(res, RULES);
  const g = c.groups.find(x => x.members.includes(1) && x.members.includes(33));
  assert.ok(g);
  assert.equal(g.recommendation, null);
});

test('schemes whose deadline has passed do not take part in conflicts', () => {
  const res = E.evaluateAll(profile({ level: 'pg', income: 300000 }), RULES, TODAY); // UGC PG closed 30-Nov
  const c = E.resolveConflicts(res, RULES);
  assert.equal(c.groups.some(x => x.members.includes(6)), false);
  assert.ok(c.free.includes(1));
});

test('exclusiveWith (not only groups) creates conflicts; best independent set is chosen', () => {
  // Chain A - B - C: {A, C} = 30000 beats {B} = 25000.
  const mk = (id, amt, ex) => ({ id, name: 'S' + id, kind: 'welfare', amountPerYear: amt, exclusiveWith: ex,
    deadline: { date: '2027-06-30' }, criteria: {}, needs: [] });
  const rules = [mk(101, 10000, [102]), mk(102, 25000, [103]), mk(103, 20000, [])];
  const res = E.evaluateAll(profile(), rules, TODAY);
  const c = E.resolveConflicts(res, rules);
  assert.equal(c.groups.length, 1);
  assert.deepEqual(c.groups[0].recommendation.keep, [101, 103]);
  assert.equal(c.groups[0].recommendation.total, 30000);
  assert.deepEqual(c.groups[0].recommendation.drop, [102]);
});

test('no conflicts: everything is free', () => {
  const rules = [
    { id: 201, name: 'A', kind: 'welfare', deadline: { date: null }, criteria: {}, needs: [] },
    { id: 202, name: 'B', kind: 'welfare', deadline: { date: null }, criteria: {}, needs: [] }
  ];
  const c = E.resolveConflicts(E.evaluateAll(profile(), rules, TODAY), rules);
  assert.deepEqual(c.groups, []);
  assert.deepEqual(c.free, [201, 202]);
});

// ── Checklist ─────────────────────────────────────────────────
const pos = (list, id) => list.findIndex(i => i.id === id);
const warnCodes = w => w.map(x => x.code);

test('checklist order follows dependencies (Aadhaar -> OTR; disability cert -> UDID consent -> apply)', () => {
  const { items, error } = E.buildChecklist([3], RULES, ITEMS, profile({ special: ['pwd'] }), '2026-11-01');
  assert.equal(error, undefined);
  assert.ok(pos(items, 'aadhaar') < pos(items, 'otr'));
  assert.ok(pos(items, 'disability-cert') < pos(items, 'udid-consent'));
  assert.ok(pos(items, 'udid-consent') < pos(items, 'apply:3'));
  assert.ok(pos(items, 'otr') < pos(items, 'apply:3'));
  assert.equal(items[items.length - 1].id, 'apply:3');
  assert.equal(items.find(i => i.id === 'udid-consent').noteCode, 'UDID_BEFORE_NSP');
  items.forEach((it, idx) => assert.equal(it.order, idx + 1));
});

test('documents shared by two schemes appear once and list both schemes', () => {
  const { items } = E.buildChecklist([2, 3], RULES, ITEMS, profile(), '2026-11-01');
  assert.equal(items.filter(i => i.id === 'income-cert').length, 1);
  assert.deepEqual(items.find(i => i.id === 'income-cert').ruleIds.sort(), [2, 3]);
  // transitive: Aadhaar is needed by both because OTR needs it
  assert.deepEqual(items.find(i => i.id === 'aadhaar').ruleIds.sort(), [2, 3]);
});

test('expired income certificate is reported', () => {
  const p = profile({ certs: { 'income-cert': { have: true, issued: '2025-10-01' } } });
  const { items, warnings } = E.buildChecklist([1], RULES, ITEMS, p, '2026-12-21');
  const it = items.find(i => i.id === 'income-cert');
  assert.equal(it.status, 'expired');
  assert.equal(it.expiresOn, '2026-10-01');
  assert.ok(warnCodes(warnings).includes('CERT_EXPIRED'));
});

test('certificate that expires before the scheme deadline is flagged', () => {
  // Valid today, but expires 2026-12-01, before CSSS closes on 2026-12-31.
  const p = profile({ certs: { 'income-cert': { have: true, issued: '2025-12-01' } } });
  const { warnings } = E.buildChecklist([1], RULES, ITEMS, p, '2026-11-20');
  const w = warnings.find(x => x.code === 'CERT_EXPIRES_BEFORE_DEADLINE');
  assert.ok(w);
  assert.equal(w.ruleId, 1);
  assert.equal(w.params.expiresOn, '2026-12-01');
  assert.equal(w.params.deadline, '2026-12-31');
});

test('certificate expiring within 30 days warns even without a deadline', () => {
  const p = profile({ certs: { 'income-cert': { have: true, issued: '2025-12-10' } } });
  const { warnings } = E.buildChecklist([18], RULES, ITEMS, p, '2026-11-20');
  assert.ok(warnCodes(warnings).includes('CERT_EXPIRING_SOON'));
});

test('certificate that expires before the academic term ends is flagged', () => {
  const p = profile({ termEnd: '2027-05-01', certs: { 'income-cert': { have: true, issued: '2026-03-01' } } });
  const { warnings } = E.buildChecklist([18], RULES, ITEMS, p, '2026-11-20');
  assert.ok(warnCodes(warnings).includes('CERT_EXPIRES_BEFORE_TERM_END'));
});

test('a valid certificate gives no warning; missing and undated certificates are handled', () => {
  const ok = E.buildChecklist([18], RULES, ITEMS, profile({ certs: { 'income-cert': { have: true, issued: '2026-10-01' } } }), '2026-11-20');
  assert.equal(ok.items.find(i => i.id === 'income-cert').status, 'ok');
  assert.deepEqual(ok.warnings.filter(w => w.itemId === 'income-cert'), []);

  const none = E.buildChecklist([18], RULES, ITEMS, profile({ certs: { 'income-cert': { have: false } } }), '2026-11-20');
  assert.equal(none.items.find(i => i.id === 'income-cert').status, 'missing');

  const nodate = E.buildChecklist([18], RULES, ITEMS, profile({ certs: { 'income-cert': { have: true } } }), '2026-11-20');
  assert.ok(warnCodes(nodate.warnings).includes('CERT_DATE_MISSING'));

  const unanswered = E.buildChecklist([18], RULES, ITEMS, profile({ certs: {} }), '2026-11-20');
  assert.equal(unanswered.items.find(i => i.id === 'income-cert').status, 'unknown');
});

test('deadline warnings: passed, closing soon, unknown', () => {
  const passed = E.buildChecklist([2], RULES, ITEMS, profile(), TODAY).warnings;
  assert.ok(passed.some(w => w.code === 'DEADLINE_PASSED' && w.ruleId === 2));
  const soon = E.buildChecklist([1], RULES, ITEMS, profile(), TODAY).warnings;
  const s = soon.find(w => w.code === 'DEADLINE_SOON');
  assert.ok(s);
  assert.equal(s.params.days, 10);
  const unknown = E.buildChecklist([18], RULES, ITEMS, profile(), TODAY).warnings;
  assert.ok(unknown.some(w => w.code === 'DEADLINE_UNKNOWN'));
});

test('a dependency cycle is detected and reported instead of looping', () => {
  const items = { a: { kind: 'doc', requires: ['b'] }, b: { kind: 'doc', requires: ['a'] } };
  const rules = [{ id: 1, name: 'X', deadline: { date: null }, criteria: {}, needs: ['a'] }];
  const out = E.buildChecklist([1], rules, items, profile(), TODAY);
  assert.equal(out.error.code, 'CYCLE');
  assert.deepEqual(out.error.cycle.sort(), ['a', 'apply:1', 'b']);
  assert.deepEqual(out.items, []);
});

test('unknown checklist item is a loud error, not a silent skip', () => {
  const rules = [{ id: 1, name: 'X', deadline: { date: null }, criteria: {}, needs: ['nope'] }];
  assert.throws(() => E.buildChecklist([1], rules, ITEMS, profile(), TODAY), /Unknown checklist item/);
});

// ── Loans ─────────────────────────────────────────────────────
test('loanHints use the limits in data.js subsidies', () => {
  assert.deepEqual([E.loanHints(450000).csis, E.loanHints(450001).csis], ['yes', 'no']);
  assert.deepEqual([E.loanHints(800000).pmVidyalaxmi3, E.loanHints(800001).pmVidyalaxmi3], ['yes', 'no']);
  assert.equal(E.loanHints(null).csis, 'unknown');
});
