'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../legacy-matcher.js');
const { RULES } = require('../rules.js');
const { loadData, profile } = require('./helpers.js');

const { SCHOLARSHIPS } = loadData();
const rec = id => SCHOLARSHIPS.find(s => s.id === id);
const TODAY = '2026-12-21';
const ids = res => res.fails.map(f => f.code);

test('income limits are read for every "Lakh" figure (the old parser knew only six)', () => {
  assert.equal(L.incomeLimitFromText('Up to ₹2 Lakh / year'), 200000);
  assert.equal(L.incomeLimitFromText('Up to ₹3 Lakh (school) · Up to ₹6 Lakh (higher education)'), 600000);
  assert.equal(L.incomeLimitFromText('Below ₹15 Lakh / year'), 1500000);
  assert.equal(L.incomeLimitFromText('Up to ₹4 Lakh (salaried) · Up to ₹2.5 Lakh (others)'), 400000);
  assert.equal(L.incomeLimitFromText('As per scheme'), null);
  assert.equal(L.incomeLimitFromText(undefined), null);
});

test('minimum marks are read from "≥NN%" text', () => {
  assert.equal(L.marksMinFromText('Class 12 ≥75%'), 75);
  assert.equal(L.marksMinFromText('Previous qualifying marks ≥55%'), 55);
  assert.equal(L.marksMinFromText('Merit-based'), null);
});

test('closed schemes and passed deadlines are reported, not shown as open', () => {
  assert.equal(L.windowFor(rec(26), TODAY).state, 'passed');   // Kotak, status closed
  assert.equal(L.windowFor(rec(28), TODAY).state, 'passed');   // SDEF 30-Nov-2026
  assert.equal(L.windowFor(rec(28), '2026-11-01').state, 'open');
  assert.equal(L.windowFor(rec(31), TODAY).state, 'rolling');  // Sitaram Jindal
  assert.equal(L.windowFor(rec(35), TODAY).state, 'unknown');  // verify, no date
});

test('a student not in the scheme\'s group is told so (general student, ST fellowship)', () => {
  const r = L.match(rec(9), profile({ level: 'pg', category: 'general', minority: false }), TODAY);
  assert.equal(r.status, 'nomatch');
  assert.deepEqual(ids(r), ['GROUP_MISMATCH']);
  assert.notEqual(L.match(rec(9), profile({ level: 'pg', category: 'st' }), TODAY).status, 'nomatch');
  // Unknown category is not treated as a mismatch.
  assert.notEqual(L.match(rec(9), profile({ level: 'pg', category: '', minority: false }), TODAY).status, 'nomatch');
});

test('non-matches come back with a reason instead of being dropped', () => {
  const r = L.match(rec(20), profile({ gender: 'male' }), TODAY);     // Rajasthan girls scooty
  assert.equal(r.status, 'nomatch');
  assert.ok(r.fails.length > 0);
  const raj = L.match(rec(22), profile({ state: 'bihar' }), TODAY);   // Rajasthan-only
  assert.equal(raj.fails[0].code, 'DOMICILE_MISMATCH');
});

test('special-status schemes need the matching status', () => {
  assert.equal(L.match(rec(15), profile({ special: [] }), TODAY).fails[0].code, 'SPECIAL_MISMATCH');
  assert.notEqual(L.match(rec(15), profile({ special: ['beedi'], level: 'class11-12' }), TODAY).status, 'nomatch');
  assert.equal(L.match(rec(13), profile({ special: ['capf'] }), TODAY).fails.length, 0);
});

test('the transgender-only scheme needs that gender; the overseas-only scheme needs overseas/PhD level', () => {
  assert.equal(L.match(rec(43), profile({ gender: 'female' }), TODAY).fails[0].code, 'GENDER_MISMATCH');
  assert.equal(L.match(rec(43), profile({ gender: 'other' }), TODAY).fails.length, 0);
  assert.equal(L.match(rec(11), profile({ category: 'sc', level: 'ug-general' }), TODAY).fails[0].code, 'LEVEL_MISMATCH');
  assert.equal(L.match(rec(11), profile({ category: 'sc', level: 'overseas' }), TODAY).fails.length, 0);
});

test('income above a parsed limit lowers the match and is reported as a warning', () => {
  const low = L.match(rec(25), profile({ income: 100000, level: 'ug-general', state: 'bihar' }), TODAY);   // up to 2.5 lakh
  const high = L.match(rec(25), profile({ income: 900000, level: 'ug-general', state: 'bihar' }), TODAY);
  assert.ok(low.score > high.score);
  assert.ok(high.warnings.some(w => w.code === 'INCOME_MAY_EXCEED'));
});

test('legacy results never use the word "eligible" as a status', () => {
  const allowed = new Set(['likely', 'possible', 'partial', 'nomatch']);
  const ruleIds = new Set(RULES.map(r => r.id));
  for (const s of SCHOLARSHIPS) {
    if (ruleIds.has(s.id)) continue;
    const r = L.match(s, profile(), TODAY);
    assert.ok(allowed.has(r.status), s.id + ' ' + r.status);
    assert.equal(r.schemeId, s.id);
    if (r.status === 'nomatch') assert.ok(r.fails.length > 0, 'nomatch without reason: ' + s.id);
  }
});
