'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { RULES, ITEMS, byId } = require('../rules.js');
const { topoSort, parseISO } = require('../engine.js');
const States = require('../states.js');
const { loadData } = require('./helpers.js');

const LEVELS = ['class9-10', 'class11-12', 'iti-diploma', 'ug-general', 'ug-professional', 'pg', 'phd', 'overseas'];
const GROUPS = ['sc', 'st', 'obc', 'dnt', 'minority'];
const SPECIAL = ['pwd', 'orphan', 'covid-orphan', 'capf', 'railway', 'beedi'];
const CRITERIA_KEYS = ['levels', 'domicile', 'gender', 'groups', 'special', 'incomeMax', 'incomeStrict', 'minPercent', 'percentile80'];

test('there are structured rules and ids are unique', () => {
  assert.ok(RULES.length >= 10);
  const ids = RULES.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every rule has the required fields', () => {
  for (const r of RULES) {
    const where = `rule ${r.id}`;
    assert.equal(typeof r.id, 'number', where);
    assert.equal(typeof r.dataId, 'number', where);
    assert.ok(r.name && r.name.length > 3, where + ' name');
    assert.ok(['merit', 'welfare', 'other'].includes(r.kind), where + ' kind');
    assert.ok(r.criteria && typeof r.criteria === 'object', where + ' criteria');
    assert.ok(Array.isArray(r.needs) && r.needs.length > 0, where + ' needs');
    assert.ok(/^https?:\/\//.test(r.officialURL), where + ' officialURL');
    assert.ok(r.source && /^https?:\/\//.test(r.source.url) && r.source.note, where + ' source (url + note)');
    assert.ok(!isNaN(parseISO(r.lastVerified)), where + ' lastVerified must be YYYY-MM-DD');
    assert.ok(['official', 'data.js'].includes(r.basis), where + ' basis');
    assert.ok(r.deadline && 'date' in r.deadline && r.deadline.source, where + ' deadline');
    if (r.deadline.date !== null) assert.ok(!isNaN(parseISO(r.deadline.date)), where + ' deadline date');
    assert.ok(r.amountPerYear === null || typeof r.amountPerYear === 'number', where + ' amountPerYear');
  }
});

test('criteria use only known keys and valid values', () => {
  for (const r of RULES) {
    const c = r.criteria;
    for (const k of Object.keys(c)) assert.ok(CRITERIA_KEYS.includes(k), `rule ${r.id}: unknown criterion ${k}`);
    if (c.levels) for (const l of c.levels) assert.ok(LEVELS.includes(l), `rule ${r.id}: level ${l}`);
    if (c.groups) for (const g of c.groups) assert.ok(GROUPS.includes(g), `rule ${r.id}: group ${g}`);
    if (c.special) for (const s of c.special) assert.ok(SPECIAL.includes(s), `rule ${r.id}: special ${s}`);
    if ('incomeMax' in c) assert.ok(typeof c.incomeMax === 'number' && c.incomeMax > 0, `rule ${r.id}: incomeMax must be a number`);
    if ('minPercent' in c) assert.ok(c.minPercent > 0 && c.minPercent <= 100, `rule ${r.id}: minPercent`);
    if (c.gender) assert.equal(c.gender, 'female');
    if (c.domicile) {
      assert.ok(c.domicile.states || c.domicile.region, `rule ${r.id}: domicile needs states or region`);
      for (const s of c.domicile.states || []) assert.ok(States.byCode(s), `rule ${r.id}: unknown state ${s}`);
    }
  }
});

test('exclusiveWith ids exist and are not self references', () => {
  for (const r of RULES) {
    for (const other of r.exclusiveWith || []) {
      assert.ok(byId(other), `rule ${r.id}: exclusiveWith ${other} does not exist`);
      assert.notEqual(other, r.id);
    }
    if (r.exclusiveGroupVerify) assert.ok(r.exclusiveGroup, `rule ${r.id}: exclusiveGroupVerify without a group`);
  }
});

test('every needed item exists in ITEMS and notice states are valid', () => {
  for (const r of RULES) {
    for (const n of r.needs) assert.ok(ITEMS[n], `rule ${r.id}: unknown item ${n}`);
    for (const n of r.notices || []) for (const s of n.states) assert.ok(States.byCode(s), `rule ${r.id}: notice state ${s}`);
  }
});

test('ITEMS: requires point to real items and have no cycle', () => {
  for (const [id, def] of Object.entries(ITEMS)) {
    for (const dep of def.requires) assert.ok(ITEMS[dep], `${id} requires missing ${dep}`);
    if (def.cert) assert.ok('validityMonths' in def, `${id}: cert items must state validityMonths (null = no expiry)`);
  }
  const nodes = {};
  Object.keys(ITEMS).forEach(id => { nodes[id] = { requires: ITEMS[id].requires }; });
  assert.doesNotThrow(() => topoSort(nodes, Object.keys(ITEMS)));
});

test('UDID consent must come after the disability certificate', () => {
  assert.ok(ITEMS['udid-consent'].requires.includes('disability-cert'));
  const rule = RULES.find(r => r.criteria.special && r.criteria.special.includes('pwd'));
  assert.ok(rule.needs.includes('udid-consent'));
});

test('every rule points at a record in data.js with the same name', () => {
  const { SCHOLARSHIPS } = loadData();
  for (const r of RULES) {
    const rec = SCHOLARSHIPS.find(s => s.id === r.dataId);
    assert.ok(rec, `rule ${r.id}: data.js has no record ${r.dataId}`);
    assert.equal(rec.name.slice(0, 25), r.name.slice(0, 25), `rule ${r.id}: name differs from data.js`);
  }
});

test('income ceilings agree with the numbers written in data.js', () => {
  const { SCHOLARSHIPS } = loadData();
  for (const r of RULES) {
    if (typeof r.criteria.incomeMax !== 'number') continue;
    const rec = SCHOLARSHIPS.find(s => s.id === r.dataId);
    const lakh = /([\d.]+)\s*Lakh/i.exec(rec.income);
    assert.ok(lakh, `rule ${r.id}: data.js income text has no Lakh figure: "${rec.income}"`);
    assert.equal(Math.round(parseFloat(lakh[1]) * 100000), r.criteria.incomeMax, `rule ${r.id} income`);
  }
});
