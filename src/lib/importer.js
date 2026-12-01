// Bank / credit-card CSV import: guess a column mapping, then turn rows into
// transactions { date, amount (integer minor units, negative = money out), description }.

import { parseAmount } from './money.js';
import { parseDate, guessDateOrder } from './dates.js';

export const AMOUNT_MODES = {
  single: 'One amount column',
  split: 'Separate debit (money out) and credit (money in) columns',
  indicator: 'Amount column plus a debit/credit type column'
};

export const SIGN_CONVENTIONS = {
  'negative-outflow': 'Negative amounts are money out (most bank accounts)',
  'positive-outflow': 'Positive amounts are money out (many credit cards)'
};

const H = {
  date: [/^(transaction|trans\.?|txn|booking|value)?\s*date$/i, /^date/i, /posted|post date|posting/i, /date/i],
  description: [/^(description|payee|merchant|details|narrative|name|transaction description)$/i, /description|payee|merchant|narrative|details/i, /memo|reference|text/i],
  amount: [/^amount$/i, /^amount\b|\bamount$/i, /amount|value|sum/i],
  debit: [/^(debit|debits|withdrawal|withdrawals|money out|paid out|outflow|charge|charges)(\s*\(.*\))?$/i, /debit|withdraw|money out|paid out/i],
  credit: [/^(credit|credits|deposit|deposits|money in|paid in|inflow|payment)(\s*\(.*\))?$/i, /credit|deposit|money in|paid in/i],
  indicator: [/^(type|dr\/cr|cr\/dr|debit\/credit|credit\/debit|transaction type|d\/c)$/i]
};

const OUT_WORDS = /^(d|dr|db|debit|debits|withdrawal|out|charge|purchase|sale)$/i;
const IN_WORDS = /^(c|cr|credit|credits|deposit|in|payment|refund|return)$/i;

function findCol(headers, patterns, taken) {
  for (const re of patterns) {
    const i = headers.findIndex((h, idx) => !taken.has(idx) && re.test(h.trim()));
    if (i >= 0) return i;
  }
  return -1;
}

/** A row looks like a header when most of its cells are not numbers or dates. */
export function looksLikeHeader(row) {
  if (!row || !row.length) return false;
  const textish = row.filter((c) => {
    const t = String(c).trim();
    return t && parseAmount(t) === null && parseDate(t) === null;
  }).length;
  return textish >= Math.ceil(row.length / 2);
}

/** Detect a ',' decimal separator in amount samples like "1.234,56" or "-12,30". */
export function guessDecimal(samples) {
  let comma = 0;
  let dot = 0;
  for (const raw of samples) {
    const s = String(raw || '').replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) comma++;
    else if (/\.\d{1,2}$/.test(s)) dot++;
  }
  return comma > dot ? ',' : '.';
}

/**
 * Guess a mapping from parsed rows. The user always confirms it in the mapping step.
 * @param {string[][]} rows
 */
export function guessMapping(rows) {
  const hasHeader = looksLikeHeader(rows[0]);
  const headers = hasHeader ? rows[0].map(String) : rows[0].map((_, i) => `Column ${i + 1}`);
  const body = rows.slice(hasHeader ? 1 : 0, 60);
  const taken = new Set();
  const take = (key) => {
    const i = hasHeader ? findCol(headers, H[key], taken) : -1;
    if (i >= 0) taken.add(i);
    return i;
  };
  const m = {
    hasHeader,
    date: take('date'),
    description: -1,
    memo: -1,
    amountMode: 'single',
    amount: -1,
    debit: -1,
    credit: -1,
    indicator: -1,
    signConvention: 'negative-outflow',
    dateOrder: 'auto',
    decimal: '.'
  };
  m.debit = take('debit');
  m.credit = take('credit');
  m.amount = take('amount');
  m.indicator = take('indicator');
  m.description = take('description');
  if (m.debit >= 0 && m.credit >= 0 && m.amount < 0) m.amountMode = 'split';
  else if (m.amount >= 0 && m.indicator >= 0) {
    const vals = body.map((r) => String(r[m.indicator] || '').trim()).filter(Boolean);
    if (vals.length && vals.every((v) => OUT_WORDS.test(v) || IN_WORDS.test(v))) m.amountMode = 'indicator';
  }

  // Header-less files: infer by content.
  if (!hasHeader && body.length) {
    const width = rows[0].length;
    for (let c = 0; c < width; c++) {
      const col = body.map((r) => r[c]);
      if (m.date < 0 && col.every((v) => parseDate(v))) m.date = c;
    }
    for (let c = 0; c < width; c++) {
      if (c === m.date) continue;
      const col = body.map((r) => r[c]);
      if (m.amount < 0 && col.every((v) => parseAmount(v) !== null)) m.amount = c;
    }
    let longest = -1;
    for (let c = 0; c < width; c++) {
      if (c === m.date || c === m.amount) continue;
      const len = body.reduce((n, r) => n + String(r[c] || '').length, 0);
      if (len > longest) {
        longest = len;
        m.description = c;
      }
    }
  }
  if (m.description < 0) {
    // Fall back to the first unused text column.
    const i = headers.findIndex((_, idx) => !taken.has(idx) && idx !== m.date && body.some((r) => parseAmount(r[idx]) === null && String(r[idx] || '').trim()));
    m.description = i;
  }

  const amountSamples = m.amountMode === 'split' ? body.flatMap((r) => [r[m.debit], r[m.credit]]) : body.map((r) => r[m.amount]);
  m.decimal = guessDecimal(amountSamples);
  if (m.date >= 0) m.dateOrder = guessDateOrder(body.map((r) => r[m.date]));
  if (m.amountMode === 'single' && m.amount >= 0) {
    const vals = body.map((r) => parseAmount(r[m.amount], { decimal: m.decimal })).filter((v) => v !== null && v !== 0);
    const positive = vals.filter((v) => v > 0).length;
    // A spending account where most rows are positive is almost always "charges are positive".
    if (vals.length >= 3 && positive / vals.length > 0.8) m.signConvention = 'positive-outflow';
  }
  return { mapping: m, headers };
}

/** Which mapping fields are required but missing. */
export function mappingProblems(m) {
  const p = [];
  if (m.date < 0) p.push('Choose the date column.');
  if (m.description < 0) p.push('Choose the description column.');
  if (m.amountMode === 'split') {
    if (m.debit < 0 && m.credit < 0) p.push('Choose the debit and/or credit column.');
  } else if (m.amount < 0) p.push('Choose the amount column.');
  if (m.amountMode === 'indicator' && m.indicator < 0) p.push('Choose the debit/credit type column.');
  return p;
}

/**
 * Apply a mapping to parsed rows.
 * @returns {{ items: {row:number,date:string,amount:number,description:string}[], errors: {row:number,reason:string}[] }}
 */
export function applyMapping(rows, m, { digits = 2 } = {}) {
  const items = [];
  const errors = [];
  const start = m.hasHeader ? 1 : 0;
  const opts = { digits, decimal: m.decimal || '.' };
  for (let r = start; r < rows.length; r++) {
    const row = rows[r];
    const line = r + 1;
    const date = parseDate(row[m.date], m.dateOrder || 'auto');
    if (!date) {
      errors.push({ row: line, reason: `Unreadable date "${String(row[m.date] ?? '').slice(0, 30)}"` });
      continue;
    }
    let amount = null;
    if (m.amountMode === 'split') {
      const out = m.debit >= 0 ? parseAmount(row[m.debit], opts) : null;
      const inn = m.credit >= 0 ? parseAmount(row[m.credit], opts) : null;
      if (out === null && inn === null) amount = null;
      else amount = (inn ? Math.abs(inn) : 0) - (out ? Math.abs(out) : 0);
    } else {
      const v = parseAmount(row[m.amount], opts);
      if (v !== null) {
        if (m.amountMode === 'indicator') {
          const t = String(row[m.indicator] || '').trim();
          if (OUT_WORDS.test(t)) amount = -Math.abs(v);
          else if (IN_WORDS.test(t)) amount = Math.abs(v);
          else amount = m.signConvention === 'positive-outflow' ? -v : v;
        } else {
          amount = m.signConvention === 'positive-outflow' ? -v : v;
        }
      }
    }
    if (amount === null) {
      errors.push({ row: line, reason: 'No amount' });
      continue;
    }
    if (Object.is(amount, -0)) amount = 0;
    const desc = [row[m.description], m.memo >= 0 ? row[m.memo] : '']
      .map((x) => String(x ?? '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' · ');
    items.push({ row: line, date, amount, description: desc.slice(0, 200) || '(no description)' });
  }
  return { items, errors };
}

/** Stable signature of a file's header row, used to remember a mapping per bank. */
export function headerSignature(headers) {
  return headers.map((h) => String(h).trim().toLowerCase()).join('|');
}
