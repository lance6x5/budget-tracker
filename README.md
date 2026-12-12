<p align="center"><img src="public/logo.svg" alt="Coinkeep logo" width="420"></p>

# Coinkeep

**A private budget. No bank login.**

![Visits](https://abacus.jasoncameron.dev/get/lance6x5.github.io/budget-tracker/shield)

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

Coinkeep (repo: `budget-tracker`) is a manual-first budget and bills tracker for people who won't link their bank. Give each category ("envelope") a monthly plan, add spending in a couple of taps or import the CSV your bank already lets you download, and always see what's left to spend. No account, no bank login, no subscription: it runs entirely in your browser (React + Vite) on GitHub Pages, and your data stays on your device.

**Live app:** https://lance6x5.github.io/budget-tracker/

## Features

- **Envelope budget per month:** planned vs spent for every category, optional **rollover** (what's left, or overspent, carries into next month), and a big **Left to spend** number with a **daily allowance** ("about $51 a day for the 21 days left"). Month-specific plans or "use for following months". In the current month each envelope bar has a **pace notch** showing how far through the month you are, and envelopes running ahead of it are flagged.
- **Fast entry built for phones:** amount first with a numeric keypad, money in/out toggle, recent categories as one-tap chips, rules suggest a category as you type the payee, "Save & add another".
- **Bank and credit-card CSV import** with a column-mapping step: date, description, optional extra details; one signed amount column, separate debit/credit columns, or an amount plus a DR/CR type column; either sign convention; month-first or day-first dates; decimal point or comma; comma, semicolon, tab or pipe delimiters. Mappings are remembered per file layout.
- **Duplicate detection** on import (exact matches, plus "possible duplicates" when the bank shifts the posting date), matched one-to-one so two identical same-day coffees are not lost.
- **Auto-categorise rules** ("description contains NETFLIX → Subscriptions"), editable and ordered, with direction (money in/out) and regular-expression options. Categorise a transaction by hand and Coinkeep offers to make the rule.
- **Bills and subscriptions:** amount, weekly/monthly/yearly cycle (every N), next due date, month-end-safe due dates (31st → Feb 28/29 → Mar 31), "Mark paid" (records the transaction and moves the due date), and **"Subscriptions cost you $X/year"**. Export reminders as **.ics** with `RRULE` recurrence and an alarm, for any calendar app.
- **Reports:** spending by category (donut with a value table), month-over-month spending vs income bars (with a table view), and top merchants. Charts are drawn with fine engraved lines: every series has its own ink **and** its own line angle with a solid outline, so nothing depends on colour alone. Labelled values, keyboard-reachable values.
- **Undo** for deleting a transaction, marking a bill paid and skipping a bill.
- **Multiple budgets**, each with its own currency, formatted for your locale. Amounts are stored as **integer minor units** (cents, yen, fils), so there is no floating-point drift.
- **Optional passcode lock:** encrypts your saved data at rest (PBKDF2-SHA-256 with 600,000 iterations + AES-GCM 256), auto-lock after inactivity. See [Passcode lock](#passcode-lock).
- **Your data:** JSON backup export/import (merge or replace), CSV export and an Excel-friendly TSV export, and "Reset all data" with a typed confirmation.
- **Install app** button (when the browser supports installing), offline-capable PWA, light and dark mode, mobile-first layout that works at 375px, 44px touch targets, labelled and keyboard-navigable controls with visible focus.
- **Banknote look:** banknote paper in green and sepia inks (light ink on bottle green in dark mode), guilloché seals and watermark, amounts set like serial numbers. Fonts (Spectral and Sora) ship with the app; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **Demo data** to try everything before entering your own numbers (all fictional).

## Passcode lock

The lock is optional and is **device-level protection**: it stops someone who opens this browser from reading your budget.

- Your passcode is turned into an encryption key with **PBKDF2-HMAC-SHA-256, 600,000 iterations** and a random 16-byte salt, using the browser's Web Crypto API. The key is non-extractable and lives only in memory while the app is unlocked.
- The whole saved budget is encrypted with **AES-GCM (256-bit)** and a fresh random 12-byte IV on every save. A wrong passcode or tampered data fails to decrypt rather than producing garbage.
- The passcode is never stored. **If you forget it, the data cannot be recovered**, by you or anyone else; the only way back is an unencrypted JSON backup you exported earlier. You can also erase and start again from the lock screen.
- It does not protect against malware on the device or someone using the app while it's unlocked. JSON backups and CSV exports are **not** encrypted.

## Security

- 100% client-side; no backend, no accounts, no API keys.
- A strict production Content Security Policy: `connect-src 'self' https://abacus.jasoncameron.dev` (the anonymous visit counter) and nothing else; no inline scripts.
- CSV exports neutralise spreadsheet formula injection (cells starting with `=`, `+`, `-` or `@` that aren't numbers get a leading `'`).
- Backups are validated and sanitised on import (types, dates, integer amounts, lengths).

## Privacy & analytics

Your budgets, transactions, bills and rules are stored only in your browser (IndexedDB). Bank CSV files are read on your device and never uploaded. **No financial data ever leaves your device.**

The only outside request is an anonymous visit counter, shown in the app footer:

- One anonymous page-load count per browser session, via the open-source [Abacus](https://github.com/JasonLovesDoggo/abacus) counter. Later loads in the same session only read the total.
- The request is always the same fixed URL (`/hit/lance6x5.github.io/budget-tracker`). It **never** includes amounts, payees, categories or any other budget data. It is sent without cookies or credentials and with `referrerPolicy: no-referrer`.
- No cookies and no personal data are stored. [Do Not Track](https://developer.mozilla.org/docs/Web/HTTP/Headers/DNT) and [Global Privacy Control](https://globalprivacycontrol.org/) are respected (nothing is counted), and local development is never counted.
- Like any web request, the call reveals your IP address to the counter service.
- The count is approximate (it includes bots and is not unique visitors) and public (see the badge above).

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the app footer, or go to the [Issues page](https://github.com/lance6x5/budget-tracker/issues):

- [Report a bug](https://github.com/lance6x5/budget-tracker/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/budget-tracker/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form. They include only the app version and your browser, never amounts, payees or any budget data. A free GitHub account is required. Please don't paste financial data into issues. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Coinkeep follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking data or schema change (e.g. saved budgets or backups need migration).
- **MINOR**: new features.
- **PATCH**: bug fixes.

The current version is shown in the app footer. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Local development

```bash
npm install
npm run dev      # start the dev server at http://localhost:5173/budget-tracker/
npm test         # run the Vitest unit tests once
npm run build    # production build into dist/
npm run preview  # serve the production build locally
```

Sample bank exports for trying the import flow (all fictional) are in [`test-fixtures/`](test-fixtures/).

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main`, and you can also start it by hand (workflow_dispatch). It installs dependencies with `npm ci`, runs the tests, builds the app and deploys it using `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`.

**One-time setup:** Repo Settings → Pages → Source: **"GitHub Actions"**.

If you fork the repo under a different name, change `base` in `vite.config.js` (and `start_url`/`scope` in the PWA manifest) to `/<your-repo-name>/`.

## Project structure

```
src/
  lib/          pure logic: money (integer minor units, parsing, formatting), dates, csv
                (parse/write, formula-injection guard), importer (mapping guess + apply),
                dedupe, rules, budget (envelopes, rollover, left to spend), recurring (bills,
                yearly cost), ics (calendar export), reports (by category, monthly, merchants),
                backup (validate/merge, CSV/TSV export), vault (PBKDF2 + AES-GCM lock), db
                (IndexedDB), guilloche (rosette and wave geometry), demo, csp, feedback, visits, ui
  components/   React views: BudgetPage, TransactionsPage, TransactionDialog, ImportPage,
                BillsPage, ReportsPage + charts, SettingsPage, LockScreen, Header, Footer,
                FeedbackMenu, VisitCounter, StudioCredit, Modal, ConfirmDialog, ornaments
                (watermark, guilloché band, line icons)
  fonts/        Spectral and Sora (woff2, Latin subset), self-hosted
  assets/       seal.svg, the section-heading rosette
  install.js    "Install app" button
  App.jsx       state, saving, lock + hash routing (#/, #/transactions, #/bills, #/reports,
                #/import, #/settings)
tests/          Vitest unit tests (CSV parsing + mapping against the fixtures, dedupe, rules,
                rollover maths, recurring dates, .ics, currency rounding, reports, backups,
                encryption, CSP, feedback URLs, visit counter, daily allowance and month pace)
test-fixtures/  fictional CSV exports in three bank formats
```

## License

Coinkeep is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/budget-tracker/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

Third-party dependencies (React, Vite, vite-plugin-pwa, Vitest) and the bundled fonts (Spectral, Sora; SIL Open Font License 1.1) keep their own licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Trademarks

Coinkeep and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
