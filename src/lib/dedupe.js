// Duplicate detection for imports.
// "exact"    = same date, same amount and same normalised description as an existing transaction.
// "possible" = same amount and similar description within a few days (banks often shift
//              the posting date between a pending and a final export).
// Matching is one-to-one: two identical coffees on the same day in the new file only count
// as duplicates if there are two matching transactions already saved.

import { diffDays } from './dates.js';

/** Lower-case, strip card numbers, reference codes, dates and punctuation. */
export function normalizeDescription(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\b\d{2}[/.-]\d{2}([/.-]\d{2,4})?\b/g, ' ')
    .replace(/\S*\d{3,}\S*/g, ' ')
    .replace(/[^a-z0-9& ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function fingerprint(t) {
  return `${t.date}|${t.amount}|${normalizeDescription(t.description)}`;
}

function similar(a, b) {
  const x = normalizeDescription(a);
  const y = normalizeDescription(b);
  if (!x || !y) return x === y;
  if (x === y || x.startsWith(y) || y.startsWith(x)) return true;
  const wa = new Set(x.split(' '));
  const wb = y.split(' ');
  const common = wb.filter((w) => wa.has(w)).length;
  return common / Math.max(wa.size, wb.length) >= 0.6;
}

/**
 * Flag incoming rows that duplicate existing transactions (or each other).
 * @param {{date:string,amount:number,description:string}[]} existing
 * @param {{date:string,amount:number,description:string}[]} incoming
 * @param {{ windowDays?: number }} [opts]
 * @returns {('new'|'exact'|'possible')[]} one status per incoming row
 */
export function findDuplicates(existing, incoming, { windowDays = 3 } = {}) {
  const used = new Set();
  const byPrint = new Map();
  existing.forEach((t, i) => {
    const k = fingerprint(t);
    if (!byPrint.has(k)) byPrint.set(k, []);
    byPrint.get(k).push(i);
  });
  const byAmount = new Map();
  existing.forEach((t, i) => {
    if (!byAmount.has(t.amount)) byAmount.set(t.amount, []);
    byAmount.get(t.amount).push(i);
  });
  const status = incoming.map(() => 'new');
  // Pass 1: exact matches.
  incoming.forEach((t, j) => {
    const list = byPrint.get(fingerprint(t)) || [];
    const i = list.find((x) => !used.has(x));
    if (i !== undefined) {
      used.add(i);
      status[j] = 'exact';
    }
  });
  // Pass 2: near matches among the rest.
  incoming.forEach((t, j) => {
    if (status[j] !== 'new') return;
    const list = byAmount.get(t.amount) || [];
    const i = list.find(
      (x) => !used.has(x) && Math.abs(diffDays(existing[x].date, t.date)) <= windowDays && similar(existing[x].description, t.description)
    );
    if (i !== undefined) {
      used.add(i);
      status[j] = 'possible';
    }
  });
  // Pass 3: repeated rows inside the same file (e.g. overlapping exports pasted together)
  // are left as "new" on purpose: identical same-day purchases are common and legitimate.
  return status;
}
