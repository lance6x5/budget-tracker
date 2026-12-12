# Changelog

All notable changes to Coinkeep (repo: `budget-tracker`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Changed

- A new look, drawn like an engraved banknote. Light mode is banknote paper in green and sepia inks; dark mode prints the same engraving in light ink on deep bottle green. Headings and amounts are set in Spectral and the interface in Sora, both stored with the app (no font is fetched from the internet).
- "Left to spend" now sits on a banknote-style panel with a reeded coin edge and a guilloché watermark, and amounts are set like a note's serial number, with the currency sign and cents set smaller.
- Every section heading carries a small guilloché rosette seal, and envelope and merchant bars are filled with fine engraved lines instead of flat colour.
- Charts are drawn with fine engraved lines: each category and series has its own ink and its own line angle, with a solid outline, so you can tell them apart without relying on colour. The legend swatches use the same engraving.
- A clearer first run: the welcome panel is now three short steps (choose a currency, plan this month, add or import spending) with the demo budget offered underneath.
- On phones, all six sections are always visible as a two-row menu instead of a sideways-scrolling strip, and the header scrolls away to give the page more room.
- The Add button is now a coin with a reeded edge, and the month arrows, close buttons, move up/down and lock buttons use drawn line icons instead of text symbols.
- Every button, chip, toggle and link in a list now has a touch target of at least 44 pixels, including the envelope Rollover toggle and the chart month buttons.
- When nothing is planned for the month you are looking at, the Envelopes panel says so and offers "Plan this month".
- Overspending is explained in plain words on the summary ("Over plan by $X ...") with what you can do about it.

### Added

- Daily allowance: under "Left to spend" Coinkeep shows about how much you can spend each day for the rest of the month (or across a future month), rounded down so the days never add up to more than is left.
- Month pace on envelopes: in the current month each envelope bar has a notch showing how far through the month you are, and envelopes whose spending is running ahead of the month are marked "Spending ahead of the month".
- Undo: deleting a transaction, marking a bill paid and skipping a bill now show an Undo button in the message for a few seconds.

## [1.0.1] - 2026-12-02

### Security

- Closed GHSA-g3hv-75wg-m249 in the development-only `minimatch` dependency (vulnerable >=7.0.0 <11.0.1), which arrives through `vite-plugin-pwa` → `workbox-build` → `glob`. An npm `overrides` entry moves `workbox-build`'s `glob` from 11.1.0 to 14.0.7, which depends on the patched `minimatch` 11 line (11.0.10). This also clears the `glob` advisory GHSA-3g3m-2fjr-6pw4 (vulnerable 9.0.0–13.0.6). Forcing `minimatch` 11 under `glob` 11 was tried and rejected because it silently emptied the service worker precache. Build and test tooling only; nothing in the shipped app changes, and `npm audit` now reports 0 vulnerabilities.

## [1.0.0] - 2026-11-27

### Added
- Monthly envelope budget: planned vs spent per category, month-specific plans or "use for following months", optional rollover that carries leftovers and overspending forward, and a clear "Left to spend" number with income, planned, spent and not-yet-planned totals.
- Fast transaction entry for phones: amount first with a decimal keypad, money in/out toggle, recent categories as chips, rule-based category suggestions while typing, "Save & add another", edit and delete.
- Transactions list grouped by day with search, category and month filters, inline re-categorising, and an offer to create a rule from a manual categorisation.
- Bank/credit-card CSV import with a column-mapping step (date, description, extra details; single signed amount, debit/credit columns, or amount + DR/CR type; sign convention; date order; decimal point or comma; auto-detected delimiter), saved mappings per file layout, a preview, and a review step.
- Duplicate detection on import (exact and possible duplicates, one-to-one matching) with duplicates unticked by default.
- Auto-categorise rules (contains, starts with, is exactly, regular expression; money in/out), ordered and editable, applied on import and on demand.
- Bills and subscriptions: weekly/monthly/yearly every N, month-end-safe due dates, "Mark paid" (records the transaction and advances the due date), skip, upcoming 30 days, overdue flags, yearly subscriptions total, and .ics calendar export with RRULE recurrence and reminders.
- Reports: spending by category (donut + value table), month-over-month spending vs income (bars + table view), top merchants. Validated colour-blind-safe palette for light and dark mode, labelled values, keyboard-reachable readouts.
- Multiple budgets, one currency each, with locale formatting; all money stored as integer minor units.
- Optional passcode lock: PBKDF2-SHA-256 (600,000 iterations) + AES-GCM 256 encryption of saved data via Web Crypto, auto-lock after inactivity, lock now, change or remove passcode, and a clear warning that a forgotten passcode means the data can only be restored from an unencrypted backup.
- JSON backup export/import (merge or replace) with validation, CSV and Excel-friendly TSV export with formula-injection protection, and "Reset all data" with a typed confirmation.
- Fictional demo budget and fictional sample bank exports in three formats (`test-fixtures/`).
- Branding: Coinkeep logo (a gold coin with a keyhole on a deep-teal tile), favicon, PWA icons (192, 512, maskable, Apple touch) and a teal and coin-gold palette for light and dark mode.
- Installable, offline-capable PWA with an "Install app" button in the header (shown only when the browser can install it; iPhone and iPad get Add to Home Screen steps).
- Strict production Content Security Policy: connect-src allows only the site and the visit counter.
- In-app Feedback menu that opens pre-filled GitHub issue forms (bug report and feature request), plus CONTRIBUTING.md with the triage flow.
- Anonymous visit counter in the footer via [Abacus](https://github.com/JasonLovesDoggo/abacus): one hit per session, never sends any financial data. Skipped on localhost and when Do Not Track or Global Privacy Control is on.
- Studio credit in the footer (Silverlight DevTech mark, copyright, license link, "More apps" link to https://lance6x5.github.io/), `LICENSE.md` (PolyForm Noncommercial 1.0.0), and README License and Trademarks sections.
- Unit tests for CSV parsing and mapping (against the fixtures), dedupe, rules, rollover maths, recurring dates, .ics output, currency parsing and rounding, reports, backups, encryption, CSP, feedback URLs and the visit counter.

[Unreleased]: https://github.com/lance6x5/budget-tracker/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/lance6x5/budget-tracker/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/lance6x5/budget-tracker/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lance6x5/budget-tracker/releases/tag/v1.0.0
