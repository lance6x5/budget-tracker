// Small browser helpers shared by the pages.
import { parseAmount, minorDigits } from './money.js';

/** The locale's decimal separator ('.' or ','). */
export function localeDecimal(locale) {
  try {
    const part = new Intl.NumberFormat(locale || undefined).formatToParts(1.5).find((p) => p.type === 'decimal');
    return part?.value === ',' ? ',' : '.';
  } catch {
    return '.';
  }
}

/**
 * Parse what someone typed into an amount box. Accepts "12.50" and "12,50"
 * (a comma followed by one or two digits is read as a decimal comma).
 * Returns a non-negative integer in minor units, or null.
 */
export function parseTypedAmount(text, currency) {
  const s = String(text || '').trim();
  const digits = minorDigits(currency);
  const decimal = !s.includes('.') && /,\d{1,2}$/.test(s) ? ',' : localeDecimal() === ',' && !s.includes('.') ? ',' : '.';
  const v = parseAmount(s, { digits, decimal });
  return v === null ? null : Math.abs(v);
}

/** Save text as a file download (stays on the device). */
export function download(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Read a picked File as text. */
export function readFileText(file) {
  if (typeof file?.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

export function slug(s) {
  return String(s || 'budget').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'budget';
}
