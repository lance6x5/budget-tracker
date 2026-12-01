// JSON backup export/import with strict validation, plus CSV/TSV transaction export.

import { SCHEMA, makeState } from './budget.js';
import { isISODate } from './dates.js';
import { isValidCurrency, toDecimalString, minorDigits, toMinor } from './money.js';
import { RULE_OPS } from './rules.js';
import { CYCLES } from './recurring.js';
import { toCSV } from './csv.js';
import { newId } from './id.js';

export const BACKUP_APP = 'coinkeep';

const str = (v, max = 200) => String(v ?? '').slice(0, max);
const int = (v) => (Number.isFinite(Number(v)) ? toMinor(v) : 0);
const id = (v, prefix) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : newId(prefix));
const arr = (v) => (Array.isArray(v) ? v : []);

function cleanCategory(c) {
  if (!c || typeof c !== 'object' || !str(c.name).trim()) return null;
  return {
    id: id(c.id, 'c'),
    name: str(c.name, 60).trim(),
    kind: c.kind === 'income' ? 'income' : 'expense',
    planned: Math.max(0, int(c.planned)),
    rollover: Boolean(c.rollover),
    archived: Boolean(c.archived)
  };
}

function cleanTx(t) {
  if (!t || typeof t !== 'object' || !isISODate(t.date)) return null;
  return {
    id: id(t.id, 't'),
    date: t.date,
    amount: int(t.amount),
    categoryId: typeof t.categoryId === 'string' && t.categoryId ? t.categoryId : null,
    description: str(t.description, 200),
    note: str(t.note, 500),
    source: ['manual', 'import', 'bill'].includes(t.source) ? t.source : 'manual',
    createdAt: str(t.createdAt, 40)
  };
}

function cleanRule(r) {
  if (!r || typeof r !== 'object' || !RULE_OPS[r.op] || !str(r.pattern).trim() || typeof r.categoryId !== 'string') return null;
  return { id: id(r.id, 'r'), op: r.op, pattern: str(r.pattern, 200), categoryId: r.categoryId, direction: ['in', 'out'].includes(r.direction) ? r.direction : 'any' };
}

function cleanBill(b) {
  if (!b || typeof b !== 'object' || !isISODate(b.nextDue)) return null;
  return {
    id: id(b.id, 'bill'),
    name: str(b.name, 80) || 'Bill',
    amount: Math.abs(int(b.amount)),
    cycle: CYCLES[b.cycle] ? b.cycle : 'monthly',
    interval: Math.max(1, Math.min(52, Math.round(Number(b.interval) || 1))),
    nextDue: b.nextDue,
    anchorDay: Math.max(1, Math.min(31, Math.round(Number(b.anchorDay) || Number(b.nextDue.slice(8)) || 1))),
    categoryId: typeof b.categoryId === 'string' && b.categoryId ? b.categoryId : null,
    subscription: Boolean(b.subscription),
    remindDays: Math.max(0, Math.min(30, Math.round(Number(b.remindDays) || 0))),
    note: str(b.note, 200)
  };
}

function cleanPlans(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const [m, row] of Object.entries(p)) {
    if (!/^\d{4}-\d{2}$/.test(m) || !row || typeof row !== 'object') continue;
    out[m] = {};
    for (const [cid, v] of Object.entries(row)) if (/^[\w-]{1,64}$/.test(cid)) out[m][cid] = Math.max(0, int(v));
  }
  return out;
}

function cleanProfiles(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const [k, m] of Object.entries(p).slice(0, 50)) {
    if (m && typeof m === 'object') out[str(k, 500)] = JSON.parse(JSON.stringify(m));
  }
  return out;
}

export function cleanBudget(b) {
  if (!b || typeof b !== 'object') return null;
  const categories = arr(b.categories).map(cleanCategory).filter(Boolean);
  return {
    id: id(b.id, 'b'),
    name: str(b.name, 60) || 'Budget',
    currency: isValidCurrency(b.currency) ? String(b.currency).toUpperCase() : 'USD',
    startMonth: /^\d{4}-\d{2}$/.test(b.startMonth) ? b.startMonth : new Date().toISOString().slice(0, 7),
    createdAt: str(b.createdAt, 40),
    categories,
    plans: cleanPlans(b.plans),
    transactions: arr(b.transactions).map(cleanTx).filter(Boolean),
    rules: arr(b.rules).map(cleanRule).filter(Boolean),
    bills: arr(b.bills).map(cleanBill).filter(Boolean),
    importProfiles: cleanProfiles(b.importProfiles),
    recent: arr(b.recent).filter((x) => typeof x === 'string').slice(0, 8)
  };
}

/** Validate a whole app state (from storage or a backup). Returns null if unusable. */
export function cleanState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const budgets = arr(raw.budgets).map(cleanBudget).filter(Boolean);
  if (!budgets.length) return null;
  const active = budgets.some((b) => b.id === raw.activeBudgetId) ? raw.activeBudgetId : budgets[0].id;
  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  return {
    schema: SCHEMA,
    activeBudgetId: active,
    budgets,
    settings: { autoLockMinutes: [0, 1, 5, 10, 15, 30, 60].includes(s.autoLockMinutes) ? s.autoLockMinutes : 10 }
  };
}

export function makeBackup(state, now = new Date()) {
  return { app: BACKUP_APP, schema: SCHEMA, exportedAt: now.toISOString(), data: state };
}

/** Parse backup text. Throws a friendly Error on anything invalid. */
export function readBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (raw?.cipher) throw new Error('That looks like an encrypted Coinkeep record, not a backup. Export a backup from Settings instead.');
  if (raw?.app !== BACKUP_APP) throw new Error('That file is not a Coinkeep backup.');
  if (Number(raw.schema) > SCHEMA) throw new Error('This backup was made by a newer version of Coinkeep. Update the app first.');
  const state = cleanState(raw.data);
  if (!state) throw new Error('The backup has no budgets in it.');
  return state;
}

function mergeById(a, b) {
  const seen = new Set(a.map((x) => x.id));
  return [...a, ...b.filter((x) => !seen.has(x.id))];
}

/** Merge: keep everything you have, add budgets/items from the backup that are not here yet. */
export function mergeStates(current, incoming) {
  const byId = new Map(current.budgets.map((b) => [b.id, b]));
  const budgets = current.budgets.map((b) => {
    const inc = incoming.budgets.find((x) => x.id === b.id);
    if (!inc) return b;
    return {
      ...b,
      categories: mergeById(b.categories, inc.categories),
      transactions: mergeById(b.transactions, inc.transactions),
      rules: mergeById(b.rules, inc.rules),
      bills: mergeById(b.bills, inc.bills),
      plans: { ...inc.plans, ...b.plans },
      importProfiles: { ...inc.importProfiles, ...b.importProfiles }
    };
  });
  for (const b of incoming.budgets) if (!byId.has(b.id)) budgets.push(b);
  return { ...current, budgets };
}

export function freshState() {
  return makeState({ currency: guessCurrency() });
}

/** Default currency from the browser locale's region (best effort, falls back to USD). */
export function guessCurrency(lang = typeof navigator !== 'undefined' ? navigator.language : 'en-US') {
  const region = (String(lang).split('-')[1] || '').toUpperCase();
  const map = { US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', IN: 'INR', JP: 'JPY', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', MX: 'MXN', BR: 'BRL', ZA: 'ZAR', SG: 'SGD', IE: 'EUR', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', PT: 'EUR', FI: 'EUR' };
  return map[region] || 'USD';
}

/** Transactions -> CSV (or TSV for Excel) rows with plain decimal amounts. */
export function transactionsCSV(budget, delimiter = ',') {
  const digits = minorDigits(budget.currency);
  const names = new Map(budget.categories.map((c) => [c.id, c.name]));
  const rows = [['Date', 'Description', 'Category', `Amount (${budget.currency})`, 'Note']];
  const list = [...budget.transactions].sort((a, b) => a.date.localeCompare(b.date));
  for (const t of list) rows.push([t.date, t.description, names.get(t.categoryId) || '', toDecimalString(t.amount, digits), t.note || '']);
  return toCSV(rows, delimiter);
}
