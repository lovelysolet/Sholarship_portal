// ============================================================
// rules.js — Structured eligibility rules (machine-checkable)
//
// WHY THIS FILE EXISTS
//   data.js stores scheme details as display text ("Up to ₹4.5 Lakh / year",
//   "Cannot receive another scholarship simultaneously"). Text cannot be
//   checked by code. This file turns the rules into data that engine.js can
//   evaluate, with a source and a "last verified" date on every rule.
//
// SCHEMA (one object in RULES)
//   id            Unique rule id (number). Equals the record id in data.js (`dataId`).
//   dataId        Matching record in data.js SCHOLARSHIPS (for card/modal links).
//   name          Official scheme name (English).
//   kind          'merit' | 'welfare' | 'other'  (NSP groups merit-based schemes)
//   exclusiveGroup  Optional. Schemes sharing a group are mutually exclusive.
//   exclusiveGroupVerify  Optional true when the group membership is not
//                 confirmed by an official source yet (UI shows a caution).
//   exclusiveWith Optional list of rule ids that cannot be held together.
//   amountPerYear Optional number (Rs). Lowest figure stated. Used only to
//                 rank combinations. null = unknown (never guessed).
//   deadline      { date: 'YYYY-MM-DD'|null, rolling?: true, source }.
//   criteria      Checked by engine.evaluate():
//                   levels      allowed study levels (null = any)
//                   domicile    { states: [codes] } or { region: 'ne-region'|'jk-ladakh' }
//                   gender      'female' | null
//                   groups      any-of ['sc','st','obc','dnt','minority'] (null = any)
//                   special     any-of ['pwd','orphan','covid-orphan','capf','railway','beedi']
//                   incomeMax   number (Rs per year) | null
//                   incomeStrict  true when the limit is "below" (not "up to")
//                   minPercent  minimum previous-exam marks in % | null
//                   percentile80  true when the scheme needs the 80th percentile
//   confirm       Codes for conditions the engine cannot check (shown as
//                 "confirm before applying"; text lives in the locale files).
//   notices       [{ code, states: [codes] }] state-specific notices.
//   needs         Ids from ITEMS (documents and steps) required to apply.
//   portal        'nsp' | 'rajasthan-sso' | 'other'
//   officialURL   Where to apply.
//   source        { url, note } where the rule comes from.
//   lastVerified  'YYYY-MM-DD' date the rule was last compared with its source.
//   basis         'official' (read from an official page) | 'data.js'
//                 (copied from the directory data in this repo; confirm on portal).
//
// Works in the browser (window.NavRules) and in Node (require).
// ============================================================
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NavRules = api;
})(typeof self !== 'undefined' ? self : this, function () {

  // ── Documents and steps ──────────────────────────────────────
  // requires : items that must exist first (drives the checklist order).
  // cert     : true when the student has an issue date we can check for expiry.
  // validityMonths : how long a certificate stays valid (null = no expiry known).
  // validityVerified : false = a common default, confirm with the issuing office.
  var ITEMS = {
    'aadhaar':        { kind: 'doc',  requires: [] },
    'bank-aadhaar':   { kind: 'doc',  requires: ['aadhaar'] },   // Aadhaar-seeded bank account for DBT
    'otr':            { kind: 'step', requires: ['aadhaar'] },   // NSP One Time Registration
    'sso-id':         { kind: 'step', requires: [] },            // Rajasthan SSO ID
    'jan-aadhaar':    { kind: 'doc',  requires: [] },            // Rajasthan family ID
    'income-cert':    { kind: 'doc',  requires: [], cert: true, validityMonths: 12, validityVerified: false },
    'caste-cert':     { kind: 'doc',  requires: [], cert: true, validityMonths: null },
    'minority-cert':  { kind: 'doc',  requires: [], cert: true, validityMonths: null },
    'domicile-cert':  { kind: 'doc',  requires: [], cert: true, validityMonths: null },
    'disability-cert':{ kind: 'doc',  requires: [], cert: true, validityMonths: null },
    'udid-consent':   { kind: 'step', requires: ['disability-cert'], noteCode: 'UDID_BEFORE_NSP' },
    'marksheet':      { kind: 'doc',  requires: [] },
    'admission-proof':{ kind: 'doc',  requires: [] },            // admission letter / bonafide
    'fee-receipt':    { kind: 'doc',  requires: [] },
    'ward-proof':     { kind: 'doc',  requires: [] },            // parent service / death / employment proof
    'age-proof':      { kind: 'doc',  requires: [] }
  };

  var NSP = 'https://scholarships.gov.in/';
  var NSP_ANNOUNCE = 'https://scholarships.gov.in/student-announcements';
  var SSO = 'https://sso.rajasthan.gov.in/';

  var UG = ['ug-general', 'ug-professional'];
  var POST_MATRIC = ['class11-12', 'iti-diploma', 'ug-general', 'ug-professional', 'pg', 'phd'];

  var RULES = [
    {
      id: 1, dataId: 1,
      name: 'PM-USP Central Sector Scheme of Scholarships (CSSS)',
      kind: 'merit', exclusiveGroup: 'nsp-merit',
      amountPerYear: 12000,
      deadline: { date: '2026-12-31', source: NSP_ANNOUNCE },
      criteria: { levels: UG.concat(['pg']), incomeMax: 450000, percentile80: true },
      confirm: ['REGULAR_DEGREE'],
      needs: ['otr', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar', 'fee-receipt'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP_ANNOUNCE, note: 'Last date 31-12-2026 and the one-merit-scheme rule are from the NSP announcements page. Income limit and percentile are from data.js.' },
      lastVerified: '2026-12-21', basis: 'official'
    },
    {
      id: 2, dataId: 2,
      name: 'AICTE Pragati Scholarship for Girl Students',
      kind: 'welfare', amountPerYear: 50000,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['iti-diploma', 'ug-professional'], gender: 'female', incomeMax: 800000 },
      confirm: ['AICTE_INSTITUTE', 'FAMILY_LIMIT_2_GIRLS'],
      needs: ['otr', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: 'https://aicte-qa.aicte-india.org/sites/default/files/About%20the%20Scheme_ps_16.pdf', note: 'AICTE Pragati scheme document: family income below Rs 8 lakh, up to two girls per family.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 3, dataId: 3,
      name: 'AICTE Saksham Scholarship for Specially-Abled Students',
      kind: 'welfare', amountPerYear: 50000,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['iti-diploma', 'ug-professional'], special: ['pwd'], incomeMax: 800000 },
      confirm: ['AICTE_INSTITUTE', 'DISABILITY_40'],
      needs: ['otr', 'udid-consent', 'income-cert', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP_ANNOUNCE, note: 'UDID consent before NSP is stated on the NSP announcements page. Income limit from data.js.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 4, dataId: 4,
      name: 'AICTE Swanath Scholarship (Orphans / COVID / CAPF / Armed Forces)',
      kind: 'welfare', amountPerYear: 50000,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['iti-diploma', 'ug-professional'], special: ['orphan', 'covid-orphan', 'capf'] },
      confirm: ['AICTE_INSTITUTE', 'GROUP_DEFINITION'],
      needs: ['otr', 'ward-proof', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP, note: 'From data.js. Income is not a primary criterion for this scheme.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 5, dataId: 5,
      name: 'UGC Ishan Uday Special Scholarship (North East Region)',
      kind: 'welfare', amountPerYear: 80000,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: UG, domicile: { region: 'ne-region' }, incomeMax: 450000, incomeStrict: true },
      confirm: ['NE_CLASS12', 'REGULAR_DEGREE'],
      needs: ['otr', 'domicile-cert', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: 'https://www.ugc.gov.in/Scholarships/stu_Scholarship5',
      source: { url: 'https://www.ugc.gov.in/Scholarships/stu_Scholarship5', note: 'From data.js ("Below Rs 4.5 Lakh").' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 6, dataId: 6,
      name: 'UGC National Scholarship for Post Graduate Studies',
      kind: 'merit', exclusiveGroup: 'nsp-merit', exclusiveGroupVerify: true,
      amountPerYear: 150000,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['pg'] },
      confirm: ['AGE_30', 'INCOME_VARIES', 'MERIT_BASED'],
      needs: ['otr', 'marksheet', 'admission-proof', 'age-proof', 'income-cert', 'bank-aadhaar'],
      portal: 'nsp', officialURL: 'https://www.ugc.gov.in/Scholarships/stu_Scholarship6',
      source: { url: 'https://www.ugc.gov.in/Scholarships/stu_Scholarship6', note: 'From data.js. Whether NSP counts this as a merit-based scheme is not confirmed.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 7, dataId: 7,
      name: 'PM YASASVI Post-Matric Scholarship (OBC / EBC / DNT)',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: POST_MATRIC, groups: ['obc', 'dnt'] },
      confirm: ['INCOME_VARIES'],
      notices: [{ code: 'YASASVI_STATES', states: ['rajasthan', 'kerala', 'karnataka'] }],
      needs: ['otr', 'caste-cert', 'income-cert', 'admission-proof', 'marksheet', 'bank-aadhaar'],
      portal: 'nsp', officialURL: 'https://socialjustice.gov.in/index.php/schemes/101',
      source: { url: NSP_ANNOUNCE, note: 'Rajasthan, Kerala and Karnataka students are asked to wait for an NSP announcement (YASASVI top class school). Rest from data.js.' },
      lastVerified: '2026-12-21', basis: 'official'
    },
    {
      id: 8, dataId: 8,
      name: 'Central Sector Top Class Education Scholarship for SC Students',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: UG.concat(['pg']), groups: ['sc'] },
      confirm: ['INCOME_VARIES', 'EMPANELLED_INSTITUTE'],
      needs: ['otr', 'caste-cert', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP, note: 'From data.js. Income cap is in the 2026-27 guideline and is not copied here.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 10, dataId: 10,
      name: 'Scholarships for Students with Disabilities (Pre/Post-Matric / Top Class)',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['class9-10'].concat(POST_MATRIC), special: ['pwd'] },
      confirm: ['INCOME_VARIES', 'DISABILITY_40'],
      needs: ['otr', 'udid-consent', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP_ANNOUNCE, note: 'UDID consent before NSP is on the NSP announcements page. Pre-matric window closed 31-Oct-2026 per data.js.' },
      lastVerified: '2026-12-21', basis: 'official'
    },
    {
      id: 12, dataId: 12,
      name: 'PM Scholarship for Wards of CAPF / Assam Rifles',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['ug-professional'], special: ['capf'] },
      confirm: ['SERVICE_CATEGORY'],
      needs: ['otr', 'ward-proof', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP, note: 'From data.js. Only defined martyr / disabled / retired categories qualify.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 14, dataId: 14,
      name: 'PM Scholarship Scheme for Ministry of Railways',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['iti-diploma', 'ug-professional'], special: ['railway'] },
      confirm: ['SERVICE_CATEGORY'],
      needs: ['otr', 'ward-proof', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP, note: 'From data.js.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 16, dataId: 16,
      name: 'National Means-cum-Merit Scholarship (NMMS)',
      kind: 'merit', exclusiveGroup: 'nsp-merit', amountPerYear: null,
      deadline: { date: '2026-11-15', source: 'data.js' },
      criteria: { levels: ['class9-10'] },
      confirm: ['NMMS_TEST', 'EWS_SCHOOL'],
      needs: ['otr', 'marksheet', 'income-cert', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: 'https://www.pw.live/news/cbse-nsp-scholarship-framework-2026-27-revised', note: 'NMMSS is listed as a merit-based scheme in the CBSE NSP framework notice for 2026-27. Other details from data.js.' },
      lastVerified: '2026-12-21', basis: 'official'
    },
    {
      id: 17, dataId: 17,
      name: 'PM-USP Special Scholarship for J&K and Ladakh',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js' },
      criteria: { levels: ['iti-diploma', 'ug-professional'], domicile: { region: 'jk-ladakh' } },
      confirm: ['NOTIFIED_INSTITUTE'],
      needs: ['otr', 'domicile-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP, note: 'From data.js.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 18, dataId: 18,
      name: 'CM Higher Education Scholarship (Mukhyamantri Uchh Shiksha Chhatravritti)',
      kind: 'merit', amountPerYear: 5000,
      deadline: { date: null, source: 'Check Rajasthan SSO portal' },
      criteria: { levels: UG, domicile: { states: ['rajasthan'] }, incomeMax: 250000, minPercent: 60 },
      confirm: ['RBSE_TOP_MERIT'],
      needs: ['sso-id', 'jan-aadhaar', 'domicile-cert', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'rajasthan-sso', officialURL: 'https://scholarship.rajasthan.gov.in/',
      source: { url: 'https://scholarship.rajasthan.gov.in/', note: 'From data.js: RBSE Class 12 at least 60% and within the top 1,00,000 merit list.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 19, dataId: 19,
      name: 'Devnarayan Girls Student Incentive Scheme (UG/PG)',
      kind: 'welfare', amountPerYear: 10000,
      deadline: { date: null, source: 'Check Rajasthan SSO portal' },
      criteria: { levels: UG.concat(['pg']), domicile: { states: ['rajasthan'] }, gender: 'female', groups: ['obc'] },
      confirm: ['SBC_MBC', 'INCOME_VARIES', 'ATTENDANCE_MARKS'],
      needs: ['sso-id', 'jan-aadhaar', 'caste-cert', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'rajasthan-sso', officialURL: 'https://sje.rajasthan.gov.in/',
      source: { url: 'https://sje.rajasthan.gov.in/', note: 'From data.js. For SBC/MBC girls in Rajasthan. The wizard groups SBC under OBC.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 23, dataId: 23,
      name: 'Rajasthan Post-Matric Scholarships (SC/ST/OBC/SBC/EBC/DNT/Minority)',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: null, source: 'Check Rajasthan scholarship portal' },
      criteria: { levels: POST_MATRIC, domicile: { states: ['rajasthan'] }, groups: ['sc', 'st', 'obc', 'dnt', 'minority'] },
      confirm: ['INCOME_VARIES', 'AMOUNT_BY_CATEGORY'],
      needs: ['sso-id', 'jan-aadhaar', 'caste-cert', 'income-cert', 'marksheet', 'admission-proof', 'fee-receipt', 'bank-aadhaar'],
      portal: 'rajasthan-sso', officialURL: 'https://scholarship.rajasthan.gov.in/',
      source: { url: 'https://scholarship.rajasthan.gov.in/', note: 'From data.js. Amount and income ceiling differ by category.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 32, dataId: 32,
      name: 'Post-Matric Scholarship for Minorities (Class 11 to PhD)',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js (verify on NSP: conflicting dates reported)' },
      criteria: { levels: POST_MATRIC, groups: ['minority'], incomeMax: 200000 },
      confirm: ['FAMILY_LIMIT_2_CHILDREN', 'MARKS_CONDITION'],
      needs: ['otr', 'minority-cert', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP, note: 'From data.js (income up to Rs 2 lakh; a previous-year marks condition may apply; max 2 children per family across Minority Affairs scholarships). Dates on NSP were reported as conflicting.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 33, dataId: 33,
      name: 'Merit-cum-Means (MCM) Scholarship for Minorities (Professional & Technical)',
      kind: 'merit', exclusiveGroup: 'nsp-merit', exclusiveGroupVerify: true,
      amountPerYear: null,
      deadline: { date: '2026-11-30', source: 'data.js (verify on NSP)' },
      criteria: { levels: ['iti-diploma', 'ug-professional', 'pg'], groups: ['minority'], incomeMax: 250000, minPercent: 50 },
      confirm: ['NOTIFIED_INSTITUTE', 'FAMILY_LIMIT_2_CHILDREN'],
      needs: ['otr', 'minority-cert', 'income-cert', 'marksheet', 'admission-proof', 'bank-aadhaar'],
      portal: 'nsp', officialURL: NSP,
      source: { url: NSP, note: 'From data.js. Whether NSP counts MCM as a merit-based scheme is not confirmed.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    },
    {
      id: 34, dataId: 34,
      name: 'Begum Hazrat Mahal National Scholarship (Minority Girls, Class 9–12)',
      kind: 'welfare', amountPerYear: null,
      deadline: { date: null, source: 'Verify at maef.nic.in' },
      criteria: { levels: ['class9-10', 'class11-12'], gender: 'female', groups: ['minority'], incomeMax: 200000 },
      confirm: ['MAEF_PORTAL'],
      needs: ['minority-cert', 'income-cert', 'marksheet', 'bank-aadhaar'],
      portal: 'other', officialURL: 'https://maef.nic.in/',
      source: { url: 'https://maef.nic.in/', note: 'From data.js. Applications are made at maef.nic.in, not on NSP.' },
      lastVerified: '2026-11-25', basis: 'data.js'
    }
  ];

  function byId(id) {
    for (var i = 0; i < RULES.length; i++) if (RULES[i].id === id) return RULES[i];
    return null;
  }

  return { RULES: RULES, ITEMS: ITEMS, byId: byId };
});
