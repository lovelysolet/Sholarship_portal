// Browser-style smoke test for the real index.html and scripts.
//
// It serves this folder on a local port and drives the page with jsdom
// (form filling, results, Hindi switch, conflicts, clear data, EMI, email draft).
// The clock is fixed so results do not change from day to day.
//
// jsdom is NOT a project dependency. Install it without saving it:
//     npm install --no-save jsdom
//     node tests/browser/browser-check.js
//
const http = require('http'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  res.end(fs.readFileSync(p));
});
let failures = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { failures++; console.log('  FAIL: ' + msg); } else console.log('  ok: ' + msg); };

async function open(fixed) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Could not load (link|img)|Not implemented/.test(e.message)) errors.push(e.message); });
  vc.on('error', e => errors.push(String(e)));
  const dom = await JSDOM.fromURL(`http://localhost:${server.address().port}/`, {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const RealDate = w.Date, F = new RealDate(fixed).getTime();
      class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(F); else super(...a); } static now() { return F; } }
      w.Date = FakeDate;
      w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.print = () => { w.__printed = true; };
      w.HTMLElement.prototype.focus = function () {};
    }
  });
  await new Promise(r => dom.window.addEventListener('load', r));
  await new Promise(r => setTimeout(r, 50));
  return { dom, w: dom.window, d: dom.window.document, errors };
}
const set = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const submit = (w, form) => form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));

async function scenarioA() {
  console.log('A. Page load, form, results (date 2026-12-21)');
  const { w, d, errors } = await open('2026-12-21T10:00:00');
  ok(errors.length === 0, 'no script errors on load ' + JSON.stringify(errors));
  ok(d.querySelectorAll('#nLevel option').length === 9, 'level select has 9 options');
  ok(d.querySelectorAll('#nState option').length === 37, 'state select has 37 options (36 + placeholder)');
  ok(d.querySelectorAll('#nHeld input').length === 19, '19 "already hold" checkboxes');
  ok(d.querySelector('.nav-step[data-step="1"]').hidden === false && d.querySelector('.nav-step[data-step="2"]').hidden === true, 'only step 1 visible');
  // Step 1 validation
  click(w, d.getElementById('navNext'));
  ok(!d.getElementById('navNotice').classList.contains('hidden'), 'blocks step 2 until level and state are chosen');
  set(w, d.getElementById('nLevel'), 'ug-professional');
  set(w, d.getElementById('nState'), 'rajasthan');
  set(w, d.getElementById('nGender'), 'female');
  set(w, d.getElementById('nCategory'), 'obc');
  click(w, d.getElementById('navNext'));
  ok(d.querySelector('.nav-step[data-step="2"]').hidden === false, 'moves to step 2');
  set(w, d.getElementById('nIncome'), '300000');
  set(w, d.getElementById('nMarks'), '85');
  set(w, d.getElementById('nPercentile'), 'yes');
  click(w, d.getElementById('navNext'));
  ok(d.querySelector('.nav-step[data-step="3"]').hidden === false, 'moves to step 3');
  ok(d.querySelectorAll('[data-cert-row]').length === 3, 'certificate rows: income, caste, domicile (' + d.querySelectorAll('[data-cert-row]').length + ')');
  set(w, d.querySelector('[data-cert-mode="income-cert"]'), 'yes');
  set(w, d.querySelector('[data-cert-date="income-cert"]'), '2025-12-25');
  ok(d.querySelector('[data-cert-date="income-cert"]').disabled === false, 'date enabled when certificate is held');
  submit(w, d.getElementById('navForm'));
  const res = d.getElementById('navResults');
  const text = res.textContent;
  ok(res.querySelectorAll('.nav-item').length > 10, 'results drawn (' + res.querySelectorAll('.nav-item').length + ' cards)');
  ok(/PM-USP Central Sector Scheme of Scholarships/.test(text), 'CSSS shown');
  ok(res.querySelector('#g-eligible') && /Rajasthan Post-Matric/.test(res.querySelector('#g-eligible').parentElement.textContent), 'Rajasthan Post-Matric is in the "fit" group');
  ok(/Last date has passed|Closed on/.test(text) && res.querySelector('#g-closed'), 'closed group present for passed deadlines');
  ok(/Rules last checked/.test(text) && res.querySelector('a[href*="scholarships.gov.in"]'), 'source and official link shown');
  ok(res.querySelector('#g-legacy') && /rules not yet verified/i.test(text), 'legacy group labelled "rules not yet verified"');
  ok(/income certificate/i.test(res.querySelector('#navChecklist').textContent) && res.querySelector('#navChecklist').querySelectorAll('li.nav-li').length > 3, 'checklist drawn');
  ok(/expires on|Valid until/i.test(res.querySelector('#navChecklist').textContent), 'income certificate expiry shown (issued 25-Dec-2025 -> 25-Dec-2026)');
  ok(/CSSS|PM-USP/.test(res.querySelector('.nav-warnings') ? res.querySelector('.nav-warnings').textContent : ''), 'warning mentions CSSS (certificate expires before 31 Dec)');
  ok(!res.querySelector('img') && !res.querySelector('script'), 'no injected elements');
  // Storage
  const saved = JSON.parse(w.localStorage.getItem('scholarpath.profile.v1'));
  ok(saved && saved.level === 'ug-professional' && saved.income === 300000 && saved.certs['income-cert'].issued === '2025-12-25', 'profile saved in localStorage');
  // Print
  click(w, d.getElementById('navPrint'));
  ok(w.__printed === true, 'print button calls window.print');
  // Hindi
  click(w, d.querySelector('.lang-btn[data-lang="hi"]'));
  ok(d.documentElement.lang === 'hi', '<html lang> becomes hi');
  ok(/छात्रवृत्ति पात्रता मार्गदर्शक/.test(d.querySelector('#checker h2').textContent), 'section title is Hindi');
  ok(/आपके नतीजे/.test(d.getElementById('navResults').textContent), 'results re-drawn in Hindi');
  ok(d.querySelector('#nState option[value="rajasthan"]').textContent === 'राजस्थान', 'state names are Hindi');
  ok(d.querySelector('#navLinks a[href="#/checker"]').textContent === 'पात्रता जाँचें', 'nav link is Hindi');
  ok(w.localStorage.getItem('scholarpath.lang') === 'hi', 'language remembered');
  ok(d.getElementById('nLevel').value === 'ug-professional' && d.getElementById('nIncome').value === '300000', 'answers survive a language switch');
  ok(!/\{\w+\}/.test(d.getElementById('navResults').textContent), 'no unfilled {placeholders} in Hindi results');
  click(w, d.querySelector('.lang-btn[data-lang="en"]'));
  ok(/Your results/.test(d.getElementById('navResults').textContent), 'switch back to English');
  // Clear
  click(w, d.getElementById('navClear'));
  ok(w.localStorage.getItem('scholarpath.profile.v1') === null, 'clear removes saved profile');
  ok(d.getElementById('navResults').innerHTML === '' && d.getElementById('nLevel').value === '' && d.getElementById('nIncome').value === '', 'clear resets form and results');
  ok(!d.getElementById('navNotice').classList.contains('hidden'), 'clear confirms to the user');
  // Directory badges are computed from the date
  const cards = [...d.querySelectorAll('.scholarship-card')];
  const badge = name => (cards.find(c => c.textContent.includes(name)) || { textContent: '' }).textContent;
  ok(/Open/.test(badge('PM-USP Central Sector Scheme of Scholarships')) && !/date passed/.test(badge('PM-USP Central Sector Scheme of Scholarships')), 'CSSS card still "Open" (last date 31-Dec-2026)');
  ok(/date passed/.test(badge('AICTE Pragati')), 'Pragati card shows date passed instead of stale "Open"');
  w.close();
}

async function scenarioB() {
  console.log('B. Conflicts, choice and checklist (date 2026-11-01)');
  const { w, d, errors } = await open('2026-11-01T10:00:00');
  ok(errors.length === 0, 'no script errors on load');
  set(w, d.getElementById('nLevel'), 'pg');
  set(w, d.getElementById('nState'), 'bihar');
  set(w, d.getElementById('nCategory'), 'general');
  click(w, d.getElementById('navNext'));
  set(w, d.getElementById('nIncome'), '300000');
  set(w, d.getElementById('nMarks'), '85');
  set(w, d.getElementById('nPercentile'), 'yes');
  click(w, d.getElementById('navNext'));
  submit(w, d.getElementById('navForm'));
  const res = d.getElementById('navResults');
  const radios = [...res.querySelectorAll('input[data-conflict]')];
  ok(radios.length === 3, 'conflict group shows 2 schemes + "none" (' + radios.length + ')');
  ok(/only one merit-based scheme/i.test(res.querySelector('.nav-conflicts').textContent), 'explains the NSP one-merit-scheme rule');
  ok(/Check the scheme page|not confirmed/i.test(res.querySelector('.nav-conflicts').textContent), 'cautions that membership is unconfirmed');
  const checked = radios.find(r => r.checked);
  ok(checked && /National Scholarship for Post Graduate/.test(checked.parentElement.textContent), 'higher-paying UGC PG scheme recommended by default');
  let list = res.querySelector('#navChecklist').textContent;
  ok(/apply for UGC National Scholarship/i.test(list) && !/apply for PM-USP Central Sector Scheme/i.test(list), 'checklist follows the recommended scheme');
  const csss = radios.find(r => /PM-USP/.test(r.parentElement.textContent));
  csss.checked = true; csss.dispatchEvent(new w.Event('change', { bubbles: true }));
  list = d.getElementById('navChecklist').textContent;
  ok(/apply for PM-USP Central Sector Scheme/i.test(list) && !/apply for UGC National Scholarship/i.test(list), 'choosing CSSS rebuilds the checklist');
  const none = radios.find(r => r.value === 'none');
  none.checked = true; none.dispatchEvent(new w.Event('change', { bubbles: true }));
  ok(!/apply for (PM-USP Central Sector Scheme|UGC National)/i.test(d.getElementById('navChecklist').textContent), 'choosing "none" removes both from the checklist');
  const saved = JSON.parse(w.localStorage.getItem('scholarpath.profile.v1'));
  ok(saved.choices && Object.values(saved.choices)[0] === 'none', 'choice saved');
  // Benefits already held
  const held = d.querySelector('#nHeld input[value="1"]');
  held.checked = true; held.dispatchEvent(new w.Event('change', { bubbles: true }));
  submit(w, d.getElementById('navForm'));
  const t = d.getElementById('navResults');
  ok(/Cannot be combined with PM-USP Central Sector Scheme of Scholarships/.test(t.textContent), 'already-held CSSS blocks the other merit scheme with a named reason');
  ok(t.querySelectorAll('input[data-conflict]').length === 0, 'no conflict panel once the clash is settled');
  w.close();
}

async function scenarioC() {
  console.log('C. Existing features fixed (date 2026-12-21)');
  const { w, d, errors } = await open('2026-12-21T10:00:00');
  // EMI
  d.getElementById('calcAmount').value = '1000000'; d.getElementById('calcRate').value = '10';
  d.getElementById('calcTenure').value = '5'; d.getElementById('calcMoratorium').value = '12';
  w.calculateEMI();
  const rows = Object.fromEntries([...d.querySelectorAll('#calcResult .calc-row')].map(r => [r.children[0].textContent.trim(), r.children[1].textContent.trim()]));
  const n = s => parseInt(s.replace(/[^\d]/g, ''), 10);
  const emi = n(rows['📌 Estimated Monthly EMI']), total = n(rows['Total Amount Payable']), interest = n(rows['Total Interest Payable']);
  ok(Math.abs(total - emi * 60) <= 60, `total payable (${total}) equals EMI x 60 (${emi * 60})`);
  ok(Math.abs((total - 1000000) - interest) <= 2, `total interest (${interest}) equals total payable - loan`);
  // Email draft: user text must not become HTML
  d.getElementById('emailDept').value = 'nsp';
  d.getElementById('emailName').value = '<img src=x onerror="window.__xss=1">, App#1';
  w.draftEmail();
  const box = d.getElementById('emailDraft');
  ok(box.querySelector('img') === null && !w.__xss, 'email draft does not inject HTML');
  ok(/<img src=x/.test(box.querySelector('pre').textContent), 'email draft shows the typed text literally');
  let copied = null;
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: t => { copied = t; return Promise.resolve(); } }, configurable: true });
  click(w, box.querySelector('.copy-btn'));
  ok(copied && /App#1/.test(copied), 'copy button copies the full draft');
  // Routing still works
  w.location.hash = '#/checker';
  await new Promise(r => setTimeout(r, 30));
  ok(d.getElementById('checker').hidden === false && d.getElementById('loans').hidden === true, 'hash routing shows the navigator view');
  ok(errors.length === 0, 'no script errors: ' + JSON.stringify(errors));
  w.close();
}

server.listen(0, async () => {
  try { await scenarioA(); await scenarioB(); await scenarioC(); }
  catch (e) { failures++; console.log('CRASH', e); }
  console.log(`\n${checks} checks, ${failures} failed`);
  server.close(); process.exit(failures ? 1 : 0);
});
