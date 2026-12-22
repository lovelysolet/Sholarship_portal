# Design

## Overview

The navigator turns scheme rules from prose into data (`rules.js`), checks a student profile against them with a pure engine (`engine.js`), joins the pieces in `plan.js`, and draws the result in `navigator.js`. Text lives in locale files, so the engine has no English or Hindi in it.

```mermaid
flowchart LR
  F[Form in index.html] --> N[navigator.js]
  N -->|profile| P[plan.js buildPlan]
  P --> E[engine.js]
  P --> L[legacy-matcher.js]
  E --> R[rules.js and states.js]
  L --> D[data.js]
  P -->|plan data| N
  N --> I[i18n.js + locales en / hi]
  N --> S[(localStorage)]
```

## Modules

| File | Role | Depends on |
|---|---|---|
| `states.js` | 36 states and UTs with English and Hindi names. Regions: North-East, J&K and Ladakh. | none |
| `rules.js` | Structured rules for 19 schemes, plus the catalog of documents and steps. | none |
| `engine.js` | `evaluate`, `evaluateAll`, `resolveConflicts`, `buildChecklist`, `topoSort`, date helpers, `loanHints`. No DOM, no clock. | `states.js` |
| `legacy-matcher.js` | Score-based matcher for schemes without rules. Returns `likely`, `possible`, `partial` or `nomatch`, never "eligible". | `engine.js`, `states.js` |
| `plan.js` | Builds groups, conflict choices, selected schemes, checklist, legacy list and loan hints for one profile. | `engine.js`, `legacy-matcher.js` |
| `i18n.js` | Text lookup, placeholder filling, formatting of reasons, warnings, money and dates. | `states.js` |
| `locales/en.js`, `locales/hi.js` | All navigator text. Keys must match. | none |
| `navigator.js` | Reads the form, calls `plan.js`, draws results, saves to `localStorage`. | all of the above |
| `app.js` | Existing site logic (directory, loans, EMI, email draft). | `data.js` |
| `data.js` | Existing directory of schemes, loans, subsidies and helplines. | none |

All logic modules use a small UMD wrapper, so the same file runs in the browser (`window.NavEngine` and so on) and in Node (`require`).

## Data model

### Profile (input)

```
level, state, gender, category, minority, special[], income, marks,
percentile80, held[], certs{ id: {have, issued} }, termEnd, choices{}
```

Empty strings and `null` mean "unknown". `special: []` means "none of these", which is a known answer.

### Rule (rules.js)

`id`, `dataId`, `name`, `kind` (merit or welfare), `exclusiveGroup`, `exclusiveWith`, `amountPerYear`, `deadline`, `criteria`, `confirm`, `notices`, `needs`, `portal`, `officialURL`, `source`, `lastVerified`, `basis`.

`criteria` keys: `levels`, `domicile`, `gender`, `groups`, `special`, `incomeMax`, `incomeStrict`, `minPercent`, `percentile80`. The full schema is documented at the top of `rules.js`, and `tests/rules.test.js` enforces it.

### Documents and steps (ITEMS)

Each item has `requires` (what must exist first), and certificate items add `cert: true`, `validityMonths` and `validityVerified`. Example chain: `disability-cert` then `udid-consent` then the NSP application.

## Key decisions

| Decision | Reason |
|---|---|
| Reason codes instead of sentences | One engine, any number of languages. Tests check that every code has text. |
| The engine gets `today` as an argument | Repeatable results and simple date tests. |
| Unknown is never a pass | A silent pass would tell a student they qualify when we do not know. |
| Conflicts are a graph, not one hard-coded rule | Supports a shared group (`exclusiveGroup`) and pairwise `exclusiveWith`. |
| No recommendation when an amount is unknown | We do not guess money. The student chooses. |
| Conditions we cannot check become "confirm before you apply" | Honest about what the tool does not know. |
| Certificate validity is per item and flagged as verified or not | The 12-month income certificate default is an assumption, and the UI says so. |
| Legacy matcher kept, labelled separately | Keeps the existing 26 other schemes visible without claiming they are checked. |
| Profile in `localStorage`, no server | Privacy and no hosting cost. |

## Conflict handling

1. `evaluateAll` marks a scheme `ineligible` (`ALREADY_HOLDS`) when it clashes with something the student already holds.
2. `resolveConflicts` takes the remaining candidates whose last date has not passed, builds a graph of clashes and finds connected groups.
3. If every amount in a group is known, it picks the independent set with the highest yearly total, preferring "eligible" over "possible" on ties.
4. If any amount is unknown, there is no recommendation and the default selection is "none".
5. `plan.js` applies the student's saved choice. For a group where every scheme clashes with every other, the choice is one scheme or none.

Source of the main rule: the NSP announcements page states that from AY 2026-27 a student may apply for one merit-based scheme and one or more welfare-based schemes.

## Checklist handling

1. Collect the needs of the selected schemes and everything they require, once each.
2. Add an "apply" step per scheme that requires its needs.
3. Sort with Kahn's algorithm. A loop returns `error.cycle` instead of hanging.
4. For certificate items, compute `expiresOn = issued + validityMonths` and set the status: `ok`, `expiring` (30 days or less), `expired`, `missing`, `nodate` or `unknown`.
5. Add warnings for expiry before the last date or the end of the academic year, passed or close last dates (14 days or less) and unknown last dates.

## Audit of the existing code

Problems found in the original ScholarPath code and what was done.

| Finding | Fix |
|---|---|
| CSSS last date in `data.js` was 30-Nov-2026. The NSP announcements page says 31-12-2026. | Updated `data.js` and the rule. |
| CSSS note said no other scholarship can be held. NSP allows one merit-based plus welfare schemes from AY 2026-27. | Note corrected. Modelled as `exclusiveGroup`. |
| Income parser knew six values only, so schemes such as "Up to ₹2 Lakh" had no income check. | Replaced with a general parser in `legacy-matcher.js`. |
| Income was compared using the top of a bucket. | The exact income is used. |
| Results with a zero score were dropped, so "Not a match" never appeared. | Non-matches are returned with a reason. |
| Closed schemes could appear as "Strong match". Cards said "Open" after the last date. | Windows are computed from the date. Cards show "date passed". |
| Matching used scheme-name text such as `name.includes('Ishan Uday')`. | Uses `data.js` tags. Added the `nos` tag for the overseas scheme. |
| A general-category student could match an ST-only fellowship. | Group check added. |
| The transgender-only scheme did not check gender. | Gender check added. |
| Loan check was only `income !== 'above1500000'`. | Uses the subsidy limits from `data.js` (₹8 lakh and ₹4.5 lakh). |
| EMI "Total Amount Payable" counted moratorium interest twice. | Fixed. A browser test checks the sum. |
| Email draft put user text into HTML and an inline `onclick`. | Built with `textContent` and an event listener. |
| `renderView` would throw if a visible section had no heading. | Null guard added. |
| Hard-coded "about 5 weeks left" text in two subsidy notes. | Removed, dates kept. |
| Form labels had no `for`/`id` link. | New form uses linked labels. |

## Known limits

- Rules marked `basis: 'data.js'` were copied from the repository's own directory and need checking against the official portal.
- Whether NSP counts UGC PG and MCM as merit-based is not confirmed, and the UI says so.
- The 12-month income certificate validity is an assumption.
- Scheme names stay in English because they are official names.
- Hindi strings need a native-speaker review.
