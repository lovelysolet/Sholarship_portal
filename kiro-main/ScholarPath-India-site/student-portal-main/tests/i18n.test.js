'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const en = require('../locales/en.js');
const hi = require('../locales/hi.js');
const I18n = require('../i18n.js');
const E = require('../engine.js');
const States = require('../states.js');
const Legacy = require('../legacy-matcher.js');
const { RULES, ITEMS } = require('../rules.js');
const { loadData, profile } = require('./helpers.js');

const locales = { en, hi };
const placeholders = s => (s.match(/\{(\w+)\}/g) || []).sort().join(',');

test('English and Hindi have exactly the same keys', () => {
  const a = Object.keys(en).sort(), b = Object.keys(hi).sort();
  assert.deepEqual(a.filter(k => !(k in hi)), [], 'keys missing in Hindi');
  assert.deepEqual(b.filter(k => !(k in en)), [], 'keys missing in English');
});

test('no empty strings, and both languages use the same {placeholders}', () => {
  for (const k of Object.keys(en)) {
    assert.ok(en[k].trim().length > 0, 'empty English: ' + k);
    assert.ok(hi[k].trim().length > 0, 'empty Hindi: ' + k);
    assert.equal(placeholders(hi[k]), placeholders(en[k]), 'placeholder mismatch in ' + k);
  }
});

test('Hindi strings really are Hindi (Devanagari) except short brand-like ones', () => {
  const allowedLatin = new Set(['lang.name']);
  for (const k of Object.keys(hi)) {
    if (allowedLatin.has(k) || k === 'months') continue;
    assert.ok(/[\u0900-\u097F]/.test(hi[k]), 'no Devanagari in Hindi string: ' + k + ' = ' + hi[k]);
  }
  assert.equal(hi.months.split(',').length, 12);
  assert.equal(en.months.split(',').length, 12);
});

test('every state has an English and a Hindi name', () => {
  for (const s of States.STATES) {
    assert.ok(s.en && s.hi && /[\u0900-\u097F]/.test(s.hi), s.code);
  }
  assert.equal(new Set(States.STATES.map(s => s.code)).size, States.STATES.length);
  assert.equal(States.STATES.length, 36);
});

test('every document and step has a label; every portal has a name; UDID note exists', () => {
  for (const id of Object.keys(ITEMS)) for (const l of ['en', 'hi']) assert.ok(locales[l]['item.' + id], `${l} item.${id}`);
  for (const r of RULES) for (const l of ['en', 'hi']) assert.ok(locales[l]['portal.' + r.portal], `${l} portal.${r.portal}`);
  for (const id of Object.keys(ITEMS)) {
    if (ITEMS[id].noteCode) for (const l of ['en', 'hi']) assert.ok(locales[l]['item.note.' + ITEMS[id].noteCode]);
  }
});

test('every code the engine and the legacy matcher can return has text in both languages', () => {
  const codes = { reason: new Set(), confirm: new Set(), notice: new Set() };
  const levels = ['class9-10', 'class11-12', 'iti-diploma', 'ug-general', 'ug-professional', 'pg', 'phd', 'overseas', ''];
  const states = ['rajasthan', 'assam', 'ladakh', 'bihar', ''];
  const genders = ['female', 'male', 'other', ''];
  const cats = ['general', 'obc', 'sc', 'st', 'dnt', ''];
  const specials = [[], ['pwd'], ['orphan'], ['capf', 'railway', 'beedi'], null];
  const incomes = [0, 450000, 800000, 3000000, null];
  const { SCHOLARSHIPS } = loadData();
  const ruleIds = new Set(RULES.map(r => r.id));
  let n = 0;
  for (const level of levels) for (const state of states) for (const gender of genders)
    for (const category of cats) for (const special of specials) for (const income of incomes) {
      const p = profile({ level, state, gender, category, special, income, minority: n % 2 === 0, held: n % 5 === 0 ? [1] : [], marks: n % 3 === 0 ? null : 40, percentile80: ['yes', 'no', 'unknown'][n % 3] });
      n++;
      for (const r of E.evaluateAll(p, RULES, '2026-12-21')) {
        [].concat(r.passed, r.fails).forEach(x => codes.reason.add(x.code));
        r.confirm.forEach(x => codes.confirm.add(x.code));
        r.notices.forEach(x => codes.notice.add(x.code));
      }
      for (const s of SCHOLARSHIPS) {
        if (ruleIds.has(s.id)) continue;
        const m = Legacy.match(s, p, '2026-12-21');
        [].concat(m.passed, m.fails, m.warnings).forEach(x => codes.reason.add(x.code));
      }
    }
  const i18n = I18n.make(locales, 'en');
  for (const l of ['en', 'hi']) {
    i18n.setLang(l);
    for (const c of codes.reason) {
      // Reasons with variants are checked through the formatter below; here the base or a variant must exist.
      const hasAny = Object.keys(locales[l]).some(k => k === 'reason.' + c || k.startsWith('reason.' + c + '.'));
      assert.ok(hasAny, `${l}: no text for reason ${c}`);
    }
    for (const c of codes.confirm) assert.ok(locales[l]['confirm.' + c], `${l}: confirm.${c}`);
    for (const c of codes.notice) assert.ok(locales[l]['notice.' + c], `${l}: notice.${c}`);
  }
  // Every confirm code declared in a rule must be covered too.
  for (const r of RULES) for (const c of r.confirm || []) {
    assert.ok(en['confirm.' + c] && hi['confirm.' + c], 'rule ' + r.id + ' confirm ' + c);
  }
  // Warning codes from buildChecklist
  for (const c of ['CERT_EXPIRED', 'CERT_EXPIRES_BEFORE_DEADLINE', 'CERT_EXPIRES_BEFORE_TERM_END', 'CERT_EXPIRING_SOON', 'CERT_DATE_MISSING', 'DEADLINE_PASSED', 'DEADLINE_SOON', 'DEADLINE_UNKNOWN']) {
    assert.ok(en['warn.' + c] && hi['warn.' + c], 'warn.' + c);
  }
  assert.ok(n > 1000);
});

test('formatter fills every placeholder (no {name} left over) in both languages', () => {
  const i18n = I18n.make(locales, 'en');
  const samples = [
    { code: 'INCOME_ABOVE', params: { income: 900000, max: 800000 } },
    { code: 'INCOME_ABOVE', params: { income: 450000, max: 450000, strict: true } },
    { code: 'LEVEL_MISMATCH', params: { allowed: ['pg', 'phd'] } },
    { code: 'DOMICILE_MISMATCH', params: { states: ['rajasthan'], region: null } },
    { code: 'DOMICILE_MISMATCH', params: { states: null, region: 'ne-region' } },
    { code: 'GENDER_MISMATCH', params: { required: 'female' } },
    { code: 'GROUP_MISMATCH', params: { allowed: ['sc', 'minority'] } },
    { code: 'GROUP_OK', params: { groups: ['obc'] } },
    { code: 'SPECIAL_MISMATCH', params: { required: ['pwd'] } },
    { code: 'SPECIAL_OK', params: { special: ['pwd'] } },
    { code: 'MARKS_BELOW', params: { marks: 55, min: 60 } },
    { code: 'ALREADY_HOLDS', params: { scheme: 'PM-USP CSSS', schemeId: 1 } },
    { code: 'LEVEL_OK' }, { code: 'PERCENTILE_NO' }
  ];
  for (const l of ['en', 'hi']) {
    i18n.setLang(l);
    for (const s of samples) {
      const text = i18n.reason(s);
      assert.ok(text && !/\{\w+\}/.test(text), `${l} ${s.code}: ${text}`);
      assert.ok(!text.startsWith('reason.'), `${l} ${s.code} missing text`);
    }
    assert.ok(!/\{\w+\}/.test(i18n.confirm({ code: 'INCOME_AT_LIMIT', params: { max: 800000 } })));
  }
});

test('money, dates and state names are formatted per language', () => {
  const i18n = I18n.make(locales, 'en');
  assert.equal(i18n.money(1250000), '₹12,50,000');
  assert.equal(i18n.date('2026-12-31'), '31 Dec 2026');
  assert.equal(i18n.stateName('rajasthan'), 'Rajasthan');
  i18n.setLang('hi');
  assert.equal(i18n.stateName('rajasthan'), 'राजस्थान');
  assert.match(i18n.date('2026-12-31'), /^31 दिस॰ 2026$/);
  assert.equal(i18n.t('does.not.exist'), 'does.not.exist');
  i18n.setLang('xx');
  assert.equal(i18n.lang, 'hi'); // unknown language is ignored
});

test('warnings are formatted with item and scheme names', () => {
  const i18n = I18n.make(locales, 'en');
  const w = { code: 'CERT_EXPIRES_BEFORE_DEADLINE', itemId: 'income-cert', ruleId: 1, params: { expiresOn: '2026-12-01', deadline: '2026-12-31' } };
  const ctx = { ruleName: id => 'CSSS' };
  const text = i18n.warning(w, ctx);
  assert.match(text, /Family income certificate/);
  assert.match(text, /1 Dec 2026/);
  assert.match(text, /CSSS/);
  assert.ok(!/\{\w+\}/.test(text));
  i18n.setLang('hi');
  assert.ok(!/\{\w+\}/.test(i18n.warning(w, ctx)));
});

test('escapeHtml neutralises markup', () => {
  assert.equal(I18n.escapeHtml('<img src=x onerror="a()">&\''), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
});
