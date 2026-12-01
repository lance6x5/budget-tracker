// Report data: spending by category, month-over-month totals, top merchants.

import { monthOf, monthRange } from './dates.js';
import { normalizeDescription } from './dedupe.js';

export const UNCATEGORIZED = { id: '', name: 'Uncategorised' };
/** The donut shows at most this many slices; the rest fold into "Other" (palette has 8 validated slots). */
export const MAX_SLICES = 7;

function inRange(t, from, to) {
  const m = monthOf(t.date);
  return m >= from && m <= to;
}

/**
 * Net spending per spending category in [from, to] months (refunds reduce it).
 * Categories with zero or negative net spending are left out.
 * @returns {{id:string,name:string,amount:number,order:number}[]} sorted by amount, largest first
 */
export function spendingByCategory(budget, from, to) {
  const cats = new Map(budget.categories.map((c, i) => [c.id, { ...c, order: i }]));
  const totals = new Map();
  for (const t of budget.transactions) {
    if (!inRange(t, from, to)) continue;
    const c = cats.get(t.categoryId);
    if (c && c.kind === 'income') continue;
    if (!c && t.amount > 0) continue; // uncategorised money in is income, not negative spending
    const id = c ? c.id : '';
    totals.set(id, (totals.get(id) || 0) - t.amount);
  }
  const out = [];
  for (const [id, amount] of totals) {
    if (amount <= 0) continue;
    const c = cats.get(id);
    out.push({ id, name: c ? c.name : UNCATEGORIZED.name, amount, order: c ? c.order : 9999 });
  }
  return out.sort((a, b) => b.amount - a.amount || a.order - b.order);
}

/**
 * Fold a category list into at most MAX_SLICES + "Other", and give each shown slice a
 * colour slot by the category's position in the user's list (colour follows the
 * category, not its rank). "Other" and "Uncategorised" use the neutral slot.
 */
export function donutSlices(list, max = MAX_SLICES) {
  const shown = list.slice(0, max);
  const rest = list.slice(max);
  const ordered = [...shown].filter((s) => s.id).sort((a, b) => a.order - b.order);
  const slot = new Map(ordered.map((s, i) => [s.id, i + 1]));
  const slices = shown.map((s) => ({ ...s, slot: s.id ? slot.get(s.id) : 0 }));
  if (rest.length) {
    slices.push({ id: '__other', name: `Other (${rest.length})`, amount: rest.reduce((n, s) => n + s.amount, 0), slot: 0, order: 99999 });
  }
  const total = slices.reduce((n, s) => n + s.amount, 0);
  return { slices, total };
}

/** Spending and income per month for [from, to]. */
export function monthlyTotals(budget, from, to) {
  const kinds = new Map(budget.categories.map((c) => [c.id, c.kind]));
  const map = new Map(monthRange(from, to).map((m) => [m, { month: m, spent: 0, income: 0 }]));
  for (const t of budget.transactions) {
    const row = map.get(monthOf(t.date));
    if (!row) continue;
    const kind = kinds.get(t.categoryId);
    if (kind === 'income' || (!kind && t.amount > 0)) row.income += t.amount;
    else row.spent -= t.amount;
  }
  return [...map.values()];
}

/** Display name for a merchant group: the most common original description, tidied. */
function tidy(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/\b\d{4,}\b/g, '')
    .trim()
    .slice(0, 40);
}

/** Merchant key: first three words of the normalised description. */
export function merchantKey(description) {
  return normalizeDescription(description).split(' ').slice(0, 3).join(' ');
}

/** Top merchants by money out in [from, to]. */
export function topMerchants(budget, from, to, limit = 8) {
  const kinds = new Map(budget.categories.map((c) => [c.id, c.kind]));
  const groups = new Map();
  for (const t of budget.transactions) {
    if (!inRange(t, from, to) || t.amount >= 0 || kinds.get(t.categoryId) === 'income') continue;
    const k = merchantKey(t.description) || '(no description)';
    if (!groups.has(k)) groups.set(k, { key: k, amount: 0, count: 0, names: new Map() });
    const g = groups.get(k);
    g.amount -= t.amount;
    g.count++;
    const n = tidy(t.description);
    g.names.set(n, (g.names.get(n) || 0) + 1);
  }
  return [...groups.values()]
    .map((g) => ({ key: g.key, name: [...g.names].sort((a, b) => b[1] - a[1])[0][0] || g.key, amount: g.amount, count: g.count }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
}

/** "Nice" axis maximum and tick step for a bar chart. */
export function niceScale(max, ticks = 4) {
  if (!(max > 0)) return { max: 1, step: 1 };
  const raw = max / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * pow).find((s) => s >= raw) || 10 * pow;
  return { max: Math.ceil(max / step) * step, step };
}
