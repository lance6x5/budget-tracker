// Money helpers. Every amount in Coinkeep is an integer number of the currency's
// minor units (cents for USD, yen for JPY, fils for KWD...). Floats are only used
// transiently while parsing text, and are never stored.

const digitsCache = new Map();

/** Common currencies offered in the picker (any ISO 4217 code also works). */
export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'INR', 'JPY', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK',
  'MXN', 'BRL', 'ZAR', 'SGD', 'HKD', 'CNY', 'KRW', 'AED', 'KWD', 'BHD', 'ILS', 'TRY', 'PHP', 'NGN', 'KES'
];

/** Number of minor-unit digits for a currency (USD 2, JPY 0, KWD 3). */
export function minorDigits(currency) {
  const code = String(currency || 'USD').toUpperCase();
  if (digitsCache.has(code)) return digitsCache.get(code);
  let d = 2;
  try {
    d = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
  } catch {
    d = 2;
  }
  digitsCache.set(code, d);
  return d;
}

/** True if `code` is a currency the browser's Intl knows about. */
export function isValidCurrency(code) {
  if (!/^[A-Za-z]{3}$/.test(String(code || ''))) return false;
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return true;
  } catch {
    return false;
  }
}

/** Ensure a value is a safe integer number of minor units (rounds stray floats). */
export function toMinor(n) {
  const v = Math.round(Number(n));
  return Number.isSafeInteger(v) ? v : 0;
}

/**
 * Parse human or bank-export text into integer minor units.
 * Handles "1,234.56", "1.234,56" (decimal: ','), "(12.34)" and "12.34-" negatives,
 * "-$12", "€ 5", "12.34 CR" / "DR", "+5", unicode minus, spaces as thousands separators.
 * Rounds half away from zero to the currency's minor unit using string maths (no float drift).
 * @param {string|number} input
 * @param {{ digits?: number, decimal?: '.'|',' }} [opts]
 * @returns {number|null} integer minor units, or null if not a number
 */
export function parseAmount(input, { digits = 2, decimal = '.' } = {}) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    input = input.toFixed(Math.min(digits + 2, 20));
    decimal = '.';
  }
  let s = String(input ?? '').trim();
  if (!s) return null;
  let negative = false;
  // Credit/debit suffixes used by some banks.
  const suffix = s.match(/\s*(CR|DR|C|D)\.?$/i);
  if (suffix && /\d/.test(s.slice(0, suffix.index))) {
    if (/^D/i.test(suffix[1])) negative = true;
    s = s.slice(0, suffix.index).trim();
  }
  if (/^\(.*\)$/.test(s)) {
    negative = !negative;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/[−‒–—]/g, '-');
  if (s.endsWith('-')) {
    negative = !negative;
    s = s.slice(0, -1).trim();
  }
  // Strip currency symbols/codes and anything that isn't a digit, sign or separator.
  s = s.replace(/[^\d.,'\s+-]/g, '').trim();
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1).trim();
  }
  const thousands = decimal === ',' ? /[.\s']/g : /[,\s']/g;
  s = s.replace(thousands, '');
  if (decimal === ',') s = s.replace(',', '.');
  if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) return null;
  let [whole, frac = ''] = s.split('.');
  whole = whole.replace(/^0+(?=\d)/, '') || '0';
  const keep = frac.slice(0, digits).padEnd(digits, '0');
  const next = frac.charAt(digits);
  let minor = BigInt(whole + keep);
  if (next && Number(next) >= 5) minor += 1n;
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  const n = Number(minor);
  return negative && n !== 0 ? -n : n;
}

/** Minor units -> plain decimal string with a '.' separator, e.g. -123456 -> "-1234.56". */
export function toDecimalString(minor, digits = 2) {
  const n = toMinor(minor);
  const sign = n < 0 ? '-' : '';
  const abs = String(Math.abs(n)).padStart(digits + 1, '0');
  if (digits === 0) return sign + abs;
  return `${sign}${abs.slice(0, -digits)}.${abs.slice(-digits)}`;
}

/**
 * Locale-aware currency display, e.g. formatMoney(123456, 'USD') -> "$1,234.56".
 * Uses the decimal string (not minor/100) so large values never pick up float error.
 */
export function formatMoney(minor, currency = 'USD', locale, { signDisplay = 'auto', compact = false } = {}) {
  const digits = minorDigits(currency);
  const str = toDecimalString(minor, digits);
  try {
    const opts = { style: 'currency', currency, signDisplay };
    if (compact) Object.assign(opts, { notation: 'compact', maximumFractionDigits: 1 });
    // Intl accepts decimal strings exactly (no float conversion) in modern engines.
    return new Intl.NumberFormat(locale || undefined, opts).format(compact ? Number(str) : str);
  } catch {
    return `${str} ${currency}`;
  }
}

/** Value to prefill an amount input with (absolute value, no grouping). */
export function toInputString(minor, digits = 2) {
  return toDecimalString(Math.abs(toMinor(minor)), digits);
}

/** Integer maths for minor * numerator / denominator, rounding half away from zero (e.g. weekly -> yearly). */
export function scaleMinor(minor, numerator, denominator) {
  // Round half away from zero: minor * numerator / denominator.
  const p = BigInt(toMinor(minor)) * BigInt(numerator);
  const d = BigInt(denominator);
  const q = p / d;
  const r = p % d;
  const twice = (r < 0n ? -r : r) * 2n;
  let out = q;
  if (twice >= (d < 0n ? -d : d)) out += p < 0n ? -1n : 1n;
  return Number(out);
}

/** Sum integer minor units (guards against non-integers sneaking in). */
export function sumMinor(list, pick = (x) => x) {
  let total = 0;
  for (const x of list) total += toMinor(pick(x));
  return total;
}

/**
 * The same text as formatMoney, split into Intl parts ({ type, value }) so the display can
 * set the currency sign and the cents apart, like the figures on a banknote.
 */
export function formatMoneyParts(minor, currency = 'USD', locale, { signDisplay = 'auto' } = {}) {
  const str = toDecimalString(minor, minorDigits(currency));
  try {
    return new Intl.NumberFormat(locale || undefined, { style: 'currency', currency, signDisplay }).formatToParts(str);
  } catch {
    return [{ type: 'integer', value: str }, { type: 'literal', value: ' ' }, { type: 'currency', value: currency }];
  }
}
