// Budget model and the monthly envelope maths (planned vs spent, rollover, left to spend).
// All amounts are integer minor units. Transactions: negative = money out, positive = money in.

import { monthOf, monthRange, addMonthKey, today } from './dates.js';
import { newId } from './id.js';

export const SCHEMA = 1;

export const DEFAULT_CATEGORIES = [
  ['Groceries', 'expense'],
  ['Rent & housing', 'expense'],
  ['Utilities', 'expense'],
  ['Transport', 'expense'],
  ['Eating out', 'expense'],
  ['Subscriptions', 'expense'],
  ['Health', 'expense'],
  ['Shopping', 'expense'],
  ['Fun', 'expense'],
  ['Savings', 'expense'],
  ['Income', 'income']
];

export function makeCategory(name, kind = 'expense', planned = 0) {
  return { id: newId('c'), name: String(name).slice(0, 60), kind, planned, rollover: false, archived: false };
}

export function makeBudget({ name = 'My budget', currency = 'USD', now = new Date(), withDefaults = true } = {}) {
  return {
    id: newId('b'),
    name: String(name).slice(0, 60),
    currency,
    startMonth: monthOf(today(now)),
    createdAt: now.toISOString(),
    categories: withDefaults ? DEFAULT_CATEGORIES.map(([n, k]) => makeCategory(n, k)) : [],
    plans: {},
    transactions: [],
    rules: [],
    bills: [],
    importProfiles: {},
    recent: []
  };
}

export function makeState(opts) {
  const b = makeBudget(opts);
  return { schema: SCHEMA, activeBudgetId: b.id, budgets: [b], settings: { autoLockMinutes: 10 } };
}

/** Planned amount for a category in a month: a month-specific value, else the category default from startMonth on. */
export function plannedFor(budget, cat, month) {
  const p = budget.plans?.[month];
  if (p && Object.prototype.hasOwnProperty.call(p, cat.id)) return p[cat.id];
  if (month < budget.startMonth) return 0;
  return cat.planned || 0;
}

/** Map "YYYY-MM|categoryId" -> net amount (sum of signed amounts). Uncategorised uses "". */
export function indexByMonthCategory(transactions) {
  const idx = new Map();
  for (const t of transactions) {
    const k = `${monthOf(t.date)}|${t.categoryId || ''}`;
    idx.set(k, (idx.get(k) || 0) + t.amount);
  }
  return idx;
}

/**
 * Envelope figures for one month.
 * - spent = money out minus refunds in that category (so a refund lowers "spent").
 * - carry (rollover categories only) = sum of (planned - spent) for every month from the
 *   budget's start month up to the previous month. Overspending carries forward too,
 *   like a real envelope: overspend $20 in March and April starts $20 short.
 * - available = planned + carry - spent.
 * - leftToSpend = total available across spending envelopes, minus uncategorised spending.
 */
export function computeMonth(budget, month, idx = indexByMonthCategory(budget.transactions)) {
  const rows = [];
  let planned = 0;
  let spent = 0;
  let carry = 0;
  let available = 0;
  let income = 0;
  const prior = monthRange(budget.startMonth, addMonthKey(month, -1));
  for (const cat of budget.categories) {
    const net = idx.get(`${month}|${cat.id}`) || 0;
    if (cat.kind === 'income') {
      income += net;
      continue;
    }
    const p = plannedFor(budget, cat, month);
    const s = -net;
    if (cat.archived && p === 0 && s === 0) continue;
    let c = 0;
    if (cat.rollover) {
      for (const m of prior) c += plannedFor(budget, cat, m) - -(idx.get(`${m}|${cat.id}`) || 0);
    }
    const a = p + c - s;
    rows.push({ id: cat.id, name: cat.name, planned: p, spent: s, carry: c, available: a, rollover: Boolean(cat.rollover), archived: Boolean(cat.archived) });
    planned += p;
    spent += s;
    carry += c;
    available += a;
  }
  const uncategorized = idx.get(`${month}|`) || 0;
  // Uncategorised money in counts as income; money out reduces what is left.
  const uncatOut = uncategorized < 0 ? -uncategorized : 0;
  if (uncategorized > 0) income += uncategorized;
  // Transactions whose category was deleted behave like uncategorised ones.
  const known = new Set(budget.categories.map((c) => c.id));
  let orphanOut = 0;
  for (const [k, v] of idx) {
    const [m, id] = k.split('|');
    if (m !== month || !id || known.has(id)) continue;
    if (v < 0) orphanOut += -v;
    else income += v;
  }
  return {
    month,
    rows,
    planned,
    spent: spent + uncatOut + orphanOut,
    carry,
    available,
    income,
    uncategorizedSpent: uncatOut + orphanOut,
    leftToSpend: available - uncatOut - orphanOut,
    unbudgeted: income - planned
  };
}

/** Category ids ordered by most recent use, for the quick-entry picker. */
export function recentCategories(budget, limit = 6) {
  const seen = new Set();
  const out = [];
  const ok = new Set(budget.categories.filter((c) => !c.archived).map((c) => c.id));
  const byDate = [...budget.transactions].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
  for (const id of [...(budget.recent || []), ...byDate.map((t) => t.categoryId)]) {
    if (id && ok.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function touchRecent(recent, id, limit = 8) {
  if (!id) return recent || [];
  return [id, ...(recent || []).filter((x) => x !== id)].slice(0, limit);
}

export function activeBudget(state) {
  return state.budgets.find((b) => b.id === state.activeBudgetId) || state.budgets[0];
}

/** Return a new state with the active budget replaced by fn(budget). */
export function updateActive(state, fn) {
  const cur = activeBudget(state);
  return { ...state, budgets: state.budgets.map((b) => (b.id === cur.id ? fn(b) : b)) };
}

export function sortTransactions(list) {
  return [...list].sort((a, b) => (a.date === b.date ? String(b.createdAt || '').localeCompare(String(a.createdAt || '')) : b.date.localeCompare(a.date)));
}
