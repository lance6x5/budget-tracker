# Test fixtures

Realistic but entirely **fictional** CSV exports used by the importer tests. The banks,
merchants, people and amounts are made up; no real account data is included.

| File | Format it imitates |
| --- | --- |
| `northwind-checking.csv` | US checking account: `MM/DD/YYYY` dates, one signed `Amount` column (negative = money out), running balance, quoted descriptions with commas, two identical same-day purchases. |
| `harbor-visa.csv` | Credit card: ISO dates, transaction + post date, separate `Debit` / `Credit` columns, a thousands separator (`"1,249.00"`), payments and returns as credits. |
| `kestrel-eu.csv` | European bank: semicolon-delimited, CRLF line endings, `DD.MM.YYYY` dates, decimal comma with `.` thousands (`1.149,50`), unsigned amounts plus a `DR`/`CR` type column, non-ASCII payees and a quoted field containing the delimiter. |

You can also use them to try the import flow in the app (Import → choose file).
