# Requirements

Project: Vernacular Scheme & Scholarship Eligibility Navigator (SDG 1, SDG 10)

## Problem

First-generation and low-income students lose public scholarships because the rules are buried in circular prose: mutually exclusive benefits, income ceilings, domicile rules, cascading document prerequisites and certificates that expire mid-cycle. A single missed rule can cost a whole academic term.

## Users and scope of the first release

| Item | Decision |
|---|---|
| Users | Students only |
| Coverage | Central schemes plus Rajasthan |
| Languages | English and Hindi, switchable at any time |
| Hosting | Static site on Vercel, no backend |
| Data storage | Browser `localStorage` only |
| Outcome | Application-ready guidance: results, conflicts, ordered checklist, expiry and deadline warnings |

## Functional requirements

| ID | Requirement | Where it is met |
|---|---|---|
| F1 | Return eligible, possible or not eligible for each scheme, always with a reason. | `engine.evaluate`, tests: "no result is ever returned without a reason" |
| F2 | An unknown answer gives "possible" and names the missing fact. It never counts as a pass. | `engine.evaluate` (`missing`) |
| F3 | Detect schemes that cannot be held together, including benefits the student already holds. | `engine.evaluateAll`, `engine.resolveConflicts` |
| F4 | Recommend the best combination only when every amount is known. Otherwise ask the student to choose. | `engine.resolveConflicts`, `plan.buildPlan` |
| F5 | Build an ordered document and step checklist from dependencies, and detect loops. | `engine.buildChecklist`, `engine.topoSort` |
| F6 | Warn about expired certificates, certificates that expire before the last date or before the academic year ends, and last dates that are close or passed. | `engine.buildChecklist` |
| F7 | Show a source link and "last verified" date for every rule. | `rules.js`, `navigator.js` |
| F8 | English and Hindi. | `locales/`, `i18n.js` |
| F9 | Save the profile in the browser and give a visible "Clear my data" button. | `navigator.js` |
| F10 | Print or save results as PDF. | `navigator.js`, print CSS in `style.css` |
| F11 | Show schemes without checked rules in a separate group labelled "rules not yet verified". They never say "eligible". | `legacy-matcher.js`, `plan.js` |
| F12 | Show education-loan subsidy hints based on income. | `engine.loanHints` |

## Non-functional requirements

| ID | Requirement | How it is checked |
|---|---|---|
| N1 | Static site, no build step, deploys to Vercel as before. | `vercel.json` unchanged. `.vercelignore` keeps tests out. |
| N2 | Works on a phone. Under 3 minutes to finish. | Single-column layout under 760px. Three short steps. |
| N3 | No student data leaves the browser. | No network calls in `navigator.js`. Data only in `localStorage`. |
| N4 | The engine has no DOM code and is unit tested. | `tests/*.test.js` |
| N5 | Accessible: labelled fields, keyboard use, visible focus, announcements for results. | `for`/`id` labels, `aria-live`, `:focus-visible` styles. Manual keyboard pass recommended. |
| N6 | Dynamic text is escaped before it goes into the page. | `escapeHtml` in `navigator.js`. Browser test checks injected markup. |

## Acceptance criteria

1. A student can complete the 3 steps and see results in English or Hindi.
2. Every "not eligible" result states the exact reason, such as "Family income ₹9,00,000 is above the limit of ₹8,00,000".
3. Holding CSSS blocks another NSP merit-based scheme with a reason that names CSSS.
4. A disability student's checklist places the disability certificate before the UDID consent and the UDID consent before the NSP application.
5. An income certificate that expires before a scheme's last date produces a warning that names the scheme and both dates.
6. "Clear my data" removes the saved profile.
7. `npm test` and `npm run test:browser` pass.

## Out of scope

User accounts, SMS or email reminders, document upload, counselor or admin screens, states other than Rajasthan, and a Hindi review by a native speaker (recommended before wide release).
