// Shared helpers for the tests (not a test file itself).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

/** data.js declares top-level `const`s, so run it in a sandbox and read them back. */
function loadData() {
  const src = fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8') +
    '\n;({ SCHOLARSHIPS, LOANS, SUBSIDIES, HELPLINES })';
  return vm.runInNewContext(src);
}

/** A baseline student. Tests override only what they care about. */
function profile(overrides) {
  return Object.assign({
    level: 'ug-professional',
    state: 'rajasthan',
    gender: 'female',
    category: 'general',
    minority: false,
    special: [],
    income: 300000,
    marks: 85,
    percentile80: 'yes',
    held: [],
    certs: {},
    termEnd: null
  }, overrides || {});
}

module.exports = { ROOT, loadData, profile };
