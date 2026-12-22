# Tasks

Status of the implementation plan.

| # | Task | Status | Evidence |
|---|---|---|---|
| 1 | Bring the repo in, audit existing code, add docs and README | Done | Remote `origin` pulled. Fixes listed in `docs/design.md`. |
| 2 | Rule schema, first rules, test harness | Done | `rules.js` (19 rules), `tests/rules.test.js` |
| 3 | Eligibility evaluator | Done | `engine.evaluate`, `tests/engine.test.js` |
| 4 | Exclusions and conflicts | Done | `engine.evaluateAll`, `engine.resolveConflicts`, `plan.js` |
| 5 | Document dependency checklist and expiry warnings | Done | `engine.buildChecklist`, `engine.topoSort` |
| 6 | English and Hindi | Done | `locales/`, `i18n.js`, `tests/i18n.test.js` |
| 7 | Form and results page (extends the existing site) | Done | `index.html`, `navigator.js`, `style.css`, `tests/browser/browser-check.js` |
| 8 | Final verification and docs | Done | See below |

## Verification

| Check | Command | Result |
|---|---|---|
| Unit tests (rules, engine, legacy matcher, i18n, plan) | `npm test` | 75 passed |
| Browser-style test of the real page (jsdom) | `npm run test:browser` | 54 checks passed |
| Syntax check of every script | `node --check <file>` | Passed |
| Vercel config | `vercel.json` unchanged. `.vercelignore` excludes `tests` and `package.json`. | Static deploy unaffected |

## Schemes by status

Structured rules (19): CSSS, AICTE Pragati, Saksham, Swanath, Ishan Uday, UGC PG, PM YASASVI, SC Top Class, Disability scholarships, CAPF wards, Railway wards, NMMS, J&K and Ladakh special scholarship, CM Higher Education (Rajasthan), Devnarayan Girls Incentive, Rajasthan Post-Matric, Minority Post-Matric, Minority MCM, Begum Hazrat Mahal.

Still on the legacy matcher (26): the remaining records in `data.js` (private and CSR scholarships, ST fellowship, NOS, police and Beedi wards, other Rajasthan schemes and similar).

## Next steps

1. Check each `basis: 'data.js'` rule against its official page and mark it `official`.
2. Have a native Hindi speaker review `locales/hi.js`.
3. Move more schemes from the legacy matcher to structured rules.
4. Manual keyboard and screen-reader pass on a phone.
5. Optional: more states and languages, reminders, counselor view (needs a backend).
