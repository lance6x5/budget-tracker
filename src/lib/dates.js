// Calendar-date helpers. Dates are plain "YYYY-MM-DD" strings (no time, no time zone),
// months are "YYYY-MM". All maths is done in UTC so DST never shifts a day.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y, m) {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** Build "YYYY-MM-DD" from parts, or null if the parts are not a real date. */
export function makeDate(y, m, d) {
  y = Number(y);
  m = Number(m);
  d = Number(d);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function isISODate(s) {
  const m = ISO.exec(String(s || ''));
  return Boolean(m && makeDate(m[1], m[2], m[3]));
}

export function parts(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

/** Today's local calendar date. */
export function today(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function monthOf(iso) {
  return iso.slice(0, 7);
}

export function addDays(iso, n) {
  const { y, m, d } = parts(iso);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
}

export function diffDays(a, b) {
  const pa = parts(a);
  const pb = parts(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
}

/**
 * Add whole months, keeping the anchor day where possible and clamping to month end
 * (Jan 31 + 1 month = Feb 28/29; with anchorDay 31, Feb 28 + 1 month = Mar 31).
 */
export function addMonths(iso, n, anchorDay) {
  const { y, m, d } = parts(iso);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const day = Math.min(anchorDay || d, daysInMonth(ny, nm));
  return `${ny}-${pad2(nm)}-${pad2(day)}`;
}

export function addMonthKey(key, n) {
  return addMonths(`${key}-01`, n).slice(0, 7);
}

/** Inclusive list of month keys from a to b ("2026-01".."2026-03"). */
export function monthRange(a, b) {
  const out = [];
  if (!a || !b || a > b) return out;
  for (let k = a; k <= b && out.length < 1200; k = addMonthKey(k, 1)) out.push(k);
  return out;
}

export function formatMonth(key, locale, style = 'long') {
  const [y, m] = key.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(locale || undefined, { month: style, year: 'numeric', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1))
    );
  } catch {
    return key;
  }
}

export function formatDate(iso, locale, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!isISODate(iso)) return String(iso || '');
  const { y, m, d } = parts(iso);
  try {
    return new Intl.DateTimeFormat(locale || undefined, { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return iso;
  }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Two-digit years: 00-69 -> 2000s, 70-99 -> 1900s (same pivot as most spreadsheets). */
function fullYear(y) {
  const n = Number(y);
  if (String(y).length <= 2) return n < 70 ? 2000 + n : 1900 + n;
  return n;
}

/**
 * Parse a bank-export date into "YYYY-MM-DD".
 * @param {string} input e.g. "2026-03-05", "03/05/2026", "05.03.26", "5 Mar 2026", "Mar 5, 2026", "20260305"
 * @param {'auto'|'YMD'|'MDY'|'DMY'} order how to read all-numeric dates
 * @returns {string|null}
 */
export function parseDate(input, order = 'auto') {
  let s = String(input ?? '').trim();
  if (!s) return null;
  // Drop a trailing time ("2026-03-05 14:22:01", "2026-03-05T10:00:00Z").
  s = s.replace(/[T\s]+\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?\s*(am|pm)?\s*(z|[+-]\d{2}:?\d{2})?$/i, '').trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (m) return makeDate(m[1], m[2], m[3]);
  m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) return makeDate(m[1], m[2], m[3]);
  m = /^(\d{1,2})[-/. ]([A-Za-z]{3,})\.?[-/. ,]+(\d{2,4})$/.exec(s);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    return mi < 0 ? null : makeDate(fullYear(m[3]), mi + 1, m[1]);
  }
  m = /^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{2,4})$/.exec(s);
  if (m) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    return mi < 0 ? null : makeDate(fullYear(m[3]), mi + 1, m[2]);
  }
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = fullYear(m[3]);
    if (order === 'MDY') return makeDate(y, a, b);
    if (order === 'DMY') return makeDate(y, b, a);
    // auto: unambiguous when one part is > 12, otherwise assume month first.
    if (a > 12) return makeDate(y, b, a);
    return makeDate(y, a, b);
  }
  return null;
}

/**
 * Decide how to read numeric dates in a column: returns 'DMY' if any value only works
 * day-first, 'MDY' if any only works month-first, else 'YMD'/'MDY' default.
 */
export function guessDateOrder(samples) {
  let dmy = false;
  let mdy = false;
  for (const raw of samples) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(String(raw || '').trim());
    if (!m) continue;
    if (Number(m[1]) > 12) dmy = true;
    if (Number(m[2]) > 12) mdy = true;
  }
  if (dmy && !mdy) return 'DMY';
  if (mdy && !dmy) return 'MDY';
  return 'auto';
}
