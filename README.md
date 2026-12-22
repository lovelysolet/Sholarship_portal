# Vernacular Scheme & Scholarship Eligibility Navigator

**SDG 1 (No Poverty) · SDG 10 (Reduced Inequalities)**

A free, static web app that tells first-generation and low-income students in India which public scholarships they qualify for, which ones they cannot combine, and what documents to arrange in what order. It works in English and Hindi and keeps all student data in the student's own browser.

It is built on top of the existing **ScholarPath India** site in `ScholarPath-India-site/student-portal-main/`.

---

## 1. Problem statement

First-generation students and low-income households often lose public scholarships and fee-reimbursement benefits. The rules sit inside long circulars, and the details that cause rejection are easy to miss:

- **Mutually exclusive benefits.** Some schemes cannot be held together. From AY 2026-27 the National Scholarship Portal (NSP) allows one merit-based scheme plus any number of welfare-based schemes. A student who applies for two merit-based schemes can lose both.
- **Income ceilings.** Limits differ by scheme. Some are "up to" a figure and some are "below" it, and a family exactly at the limit needs a closer look.
- **Domicile rules.** Some schemes are for Rajasthan, the North-East, or Jammu & Kashmir and Ladakh only.
- **Cascading document prerequisites.** A disabled student must give UDID consent on the UDID portal *before* applying on NSP, and the UDID needs the disability certificate first. NSP also needs an OTR, which needs Aadhaar.
- **Expiring certificates.** An income certificate that is valid today can expire before the last date. The student finds out mid-cycle, and the application is rejected for a whole academic term.
- **Language.** Circulars are mostly in English, and many students read Hindi or another Indian language more comfortably.

## 2. Who needs this

| User | Need |
|---|---|
| First-generation college student | Cannot ask a family member who has applied before. Needs plain steps and the right order. |
| Student from a low-income household | Cannot afford a rejected term. Needs to know early what blocks them. |
| Student more comfortable in Hindi | Needs the rules and warnings in Hindi, not only English. |

First release scope: **students only**, **central schemes plus Rajasthan**, **English plus Hindi**.

## 3. Proposed solution

The navigator turns scheme rules from prose into structured data, then checks a student's answers against them.

1. The student answers a short 3-step form (study level, state, category, income, marks, certificates, benefits already held).
2. The engine checks every scheme and returns one of three results, always with a reason:
   - **Fits the rules** (with the points the student still has to confirm).
   - **Could fit** (it names the missing answer).
   - **Does not fit** (it states the exact reason, such as "income 9,00,000 is above the limit of 8,00,000").
3. It finds **schemes that exclude each other**, recommends the best combination when the yearly amounts are known, and otherwise asks the student to choose.
4. It builds a **checklist in dependency order** (for example Aadhaar, then OTR; disability certificate, then UDID consent, then the NSP application).
5. It shows **warnings**: expired certificates, certificates that expire before the last date or before the academic year ends, and last dates that are close or already over.
6. Everything is available in **English and Hindi**, and the student can switch at any time.

Schemes that have not yet been converted into checked rules are still shown, in a separate group labelled **"rules not yet verified"**. They never say "eligible".

## 4. Requirements

### Functional

| # | Requirement |
|---|---|
| F1 | Check a student profile against each scheme and return eligible, possible, or not eligible, always with a reason. |
| F2 | Treat an unknown answer as "possible" and name the missing fact. Never count it as a pass. |
| F3 | Detect schemes that cannot be held together, including benefits the student already receives. |
| F4 | Recommend the highest-value combination only when every amount is known. Never guess an amount. |
| F5 | Build an ordered document and step checklist from document dependencies. Detect dependency loops. |
| F6 | Warn about expired certificates, certificates expiring before the last date or before the academic year ends, and last dates that are close or passed. |
| F7 | Show a source link and a "last verified" date for every rule. |
| F8 | Support English and Hindi, switchable at any time. |
| F9 | Save the profile in the browser (`localStorage`) and provide a visible **Clear my data** button. |
| F10 | Offer a print or save-as-PDF view of the results and checklist. |

### Non-functional

| # | Requirement |
|---|---|
| N1 | Static site with no build step. Deploys to Vercel as it does today (`vercel.json` is kept). |
| N2 | Works on a phone. A student can finish in under 3 minutes. |
| N3 | No student data leaves the browser. No accounts, no server, no analytics. |
| N4 | The eligibility engine has no DOM code and is covered by unit tests. |
| N5 | Accessible: labelled form fields, keyboard use, visible focus, screen-reader-friendly results. |
| N6 | Dynamic text is escaped before it is put into the page. |

### Out of scope for this release

User accounts, reminders by SMS or email, document upload, counselor or admin screens, and states other than Rajasthan. These need a backend and are listed under [Future work](#11-future-work).

## 5. Technology used

| Area | Choice | Why |
|---|---|---|
| Front end | HTML, CSS, vanilla JavaScript | The existing site already uses them. No build step, easy to host and to read. |
| Hosting | Vercel static hosting (`vercel.json`) | Already configured. Adds security headers and caching. |
| Eligibility engine | Plain JavaScript modules in UMD style | The same file runs in the browser and in Node, so the tests exercise the real code. |
| Rules and data | JavaScript objects in `rules.js` and `data.js` | Readable by contributors who do not code much. Every rule carries a source and a date. |
| Languages | Locale files `locales/en.js` and `locales/hi.js`, with a small `i18n.js` | The engine returns reason codes. The locale files turn them into text, so adding a language means adding one file. |
| Fonts | Inter plus Noto Sans Devanagari | Correct Hindi rendering on every device. |
| Storage | Browser `localStorage` | Keeps student data private and needs no server. The navigator saves answers only in the browser, and "Clear my data" deletes them. |
| Tests | Node's built-in test runner (`node --test`) for unit tests, and jsdom (dev dependency only) for a browser-style test of the real page | Unit tests need no packages. jsdom is never shipped to users. |

## 6. How it works

```mermaid
flowchart LR
  A[Wizard form<br/>English / Hindi] --> B[Profile and certificate dates<br/>saved in localStorage]
  B --> C[engine.js<br/>evaluate, conflicts, checklist]
  D[rules.js<br/>structured rules with sources] --> C
  G[data.js<br/>scheme directory] --> D
  G --> L[legacy-matcher.js<br/>schemes without rules yet]
  B --> L
  C --> F[Results page]
  L --> F
  E[locales en / hi<br/>reason codes to text] --> F
```

Key design points:

- **Reason codes, not sentences.** `engine.js` returns codes such as `INCOME_ABOVE` with parameters. The locale files supply the wording in each language.
- **Dates are passed in.** The engine never reads the clock, so tests give the same answer every time.
- **Conditions we cannot check** (for example "course must be at an AICTE-approved institute") are returned as "confirm before you apply" items. They are never silently assumed.
- **Certificate validity is stated per document.** The 12-month validity assumed for the income certificate is marked as unverified, and the app tells the student to ask the issuing office.

## 7. Project structure

```
kiro/
├── README.md                          This file
├── docs/
│   ├── requirements.md                Requirements and acceptance criteria
│   ├── design.md                      Design, decisions and the audit of the existing code
│   └── tasks.md                       Task status and verification results
└── ScholarPath-India-site/
    └── student-portal-main/           The static site (open index.html)
        ├── index.html                 Page layout and all sections
        ├── style.css                  Styles (includes print styles)
        ├── app.js                     Existing page logic (directory, loans, EMI, email draft)
        ├── data.js                    Scheme, loan, subsidy and helpline directory
        ├── states.js                  States and UTs with English and Hindi names
        ├── rules.js                   Structured eligibility rules, documents and steps
        ├── engine.js                  Eligibility, conflict and checklist engine (no DOM)
        ├── legacy-matcher.js          Score-based matcher for schemes without rules yet
        ├── plan.js                    Joins the engine pieces into one plan for a student
        ├── i18n.js                    Turns reason codes into English or Hindi text
        ├── navigator.js               Form, results and saved profile (the page controller)
        ├── locales/
        │   ├── en.js                  English text
        │   └── hi.js                  Hindi text
        ├── tests/
        │   ├── *.test.js              Unit tests (node --test)
        │   └── browser/browser-check.js  Browser-style test of the real page (jsdom)
        ├── package.json               Test scripts. One dev dependency (jsdom).
        ├── package-lock.json          Locks the dev dependency
        ├── vercel.json                Hosting headers and caching
        └── .vercelignore              Keeps tests and package files out of the deployment
```

## 8. Run and test

### Dependencies

| Part | Needs |
|---|---|
| The site itself | Nothing to install. No runtime dependencies and no build step. A modern browser is enough. |
| Unit tests | Node 18 or newer. No packages. |
| Browser-style test | Node 22.22+ or 24.15+ and the dev dependency `jsdom` (installed by `npm install`). |

### Run the site

Open `ScholarPath-India-site/student-portal-main/index.html` in a browser, or serve the folder with any static server. Keep all files together. To host it, upload that folder to any static web server. Each menu opens its own view, such as `index.html#/checker` for the navigator.

```
cd ScholarPath-India-site/student-portal-main
npx serve .          # optional, any static server works
```

### Run the tests

```
cd ScholarPath-India-site/student-portal-main
npm test             # unit tests, no install needed
npm install          # only for the browser test (installs jsdom)
npm run test:browser # drives the real page with a fixed date
npm run test:all     # both
```

### Deploy

The folder deploys to Vercel as a static site. `vercel.json` adds security headers and caching. `.vercelignore` keeps `tests` and `package.json` out of the deployment.

### How to add or change a scheme

`data.js` holds the listings shown on the site, so check dates and rates against official sources before publishing. `rules.js` holds the checked rules, and its schema is documented at the top of the file. The contact forms open the visitor's own email app.

1. Add or update the record in `data.js` (display text).
2. Add a rule to `rules.js` using the schema at the top of that file. Give it a source link and a `lastVerified` date.
3. If the scheme needs a new document, add it to `ITEMS` in `rules.js`, and add its label to both locale files.
4. Run `npm test`. The tests check the schema, the labels in both languages and the numbers against `data.js`.

### How to add a language

Copy `locales/en.js` to a new file, translate the values, load it in `index.html`, and add the button in the language toggle. `tests/i18n.test.js` shows any missing key.

## 9. Data accuracy and sources

Each rule in `rules.js` records where it came from:

- `basis: 'official'` means the value was read from an official page. Examples: the NSP announcements page (the one-merit-scheme rule, the UDID-consent-first rule, and the CSSS last date of 31-12-2026) and the CBSE notice on the NSP framework for 2026-27.
- `basis: 'data.js'` means the value was copied from the directory data in this repository. Confirm it on the official portal.

Every rule also has a `lastVerified` date and a source link. Rules and dates change every year, so the app always tells the student to confirm on the official portal.

Hindi text needs a review by a native speaker before wide release.

## 10. Project status

| Part | Status |
|---|---|
| Repository connected, existing code audited and fixed (see `docs/design.md`) | Done |
| Structured rules for 19 schemes (central and Rajasthan) | Done |
| Eligibility, conflict and checklist engine | Done |
| Legacy matcher for the other 26 schemes | Done |
| English and Hindi text, language toggle | Done (Hindi needs a native-speaker review) |
| Step-by-step form, results, checklist, print view | Done |
| Unit tests | 75 passing (`npm test`) |
| Browser-style test of the real page | 54 checks passing (`npm run test:browser`) |
| `docs/` files | Done |

Remaining work is listed in [`docs/tasks.md`](docs/tasks.md).

## 11. Future work

- Add more states and languages (the engine and locale design already allow this).
- Convert the remaining schemes in `data.js` into checked rules.
- Optional backend for saved profiles and reminders by SMS or email.
- Counselor view and an admin screen to maintain rules.

## 12. Disclaimer

This project is independent and is not affiliated with any government body or bank. It gives guidance only and does not promise approval or payment. Always confirm eligibility, documents and last dates on the official portal, such as [scholarships.gov.in](https://scholarships.gov.in/). The app never asks for OTPs, passwords or payments.
