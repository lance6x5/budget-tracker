import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCSV } from '../src/lib/csv.js';
import { guessMapping, applyMapping } from '../src/lib/importer.js';
import { findDuplicates, normalizeDescription, fingerprint } from '../src/lib/dedupe.js';
import { categorize, ruleMatches, ruleError, suggestPattern, applyRulesToUncategorized } from '../src/lib/rules.js';
import { makeBudget, makeCategory, computeMonth, plannedFor, recentCategories, touchRecent } from '../src/lib/budget.js';

const fixture = (name) => readFileSync(new URL(`../test-fixtures/${name}`, import.meta.url), 'utf8');

describe('dedupe', () => {
  const rows = parseCSV(fixture('northwind-checking.csv'));
  const { items } = applyMapping(rows, guessMapping(rows).mapping);

  it('normalises descriptions', () => {
    expect(normalizeDescription('GREENLEAF MARKET #0412')).toBe('greenleaf market');
    expect(normalizeDescription('NETFLIX.COM 866-579-7172 CA')).toBe('netflix com ca');
    expect(fingerprint({ date: '2026-10-01', amount: -100, description: 'A  b' })).toBe('2026-10-01|-100|a b');
  });

  it('flags every row when the same file is imported twice', () => {
    expect(findDuplicates(items, items).every((s) => s === 'exact')).toBe(true);
  });

  it('matches one-to-one, so identical same-day purchases are kept', () => {
    const coffee = items.filter((t) => t.description.includes('BLUE KETTLE'));
    expect(coffee).toHaveLength(2);
    // Only one coffee saved so far: the second one in the file is new.
    expect(findDuplicates([coffee[0]], coffee)).toEqual(['exact', 'new']);
    // Inside a single new file, repeats are not duplicates of each other.
    expect(findDuplicates([], coffee)).toEqual(['new', 'new']);
  });

  it('flags possible duplicates when the posting date shifts', () => {
    const saved = [{ date: '2026-10-03', amount: -1549, description: 'Netflix.com' }];
    const incoming = [
      { date: '2026-10-05', amount: -1549, description: 'NETFLIX.COM 866-579-7172 CA' },
      { date: '2026-10-20', amount: -1549, description: 'NETFLIX.COM 866-579-7172 CA' },
      { date: '2026-10-04', amount: -1500, description: 'NETFLIX.COM' }
    ];
    expect(findDuplicates(saved, incoming)).toEqual(['possible', 'new', 'new']);
  });
});

describe('rules', () => {
  const rules = [
    { op: 'contains', pattern: 'netflix', categoryId: 'subs' },
    { op: 'startsWith', pattern: 'greenleaf', categoryId: 'food' },
    { op: 'regex', pattern: '^PAYROLL', categoryId: 'income', direction: 'in' },
    { op: 'equals', pattern: 'rent - maple court apts', categoryId: 'rent' },
    { op: 'contains', pattern: 'market', categoryId: 'other' }
  ];
  it('matches case-insensitively, first rule wins', () => {
    expect(categorize({ description: 'NETFLIX.COM 866', amount: -1549 }, rules)).toBe('subs');
    expect(categorize({ description: 'GREENLEAF MARKET #0412', amount: -100 }, rules)).toBe('food');
    expect(categorize({ description: 'Night market', amount: -100 }, rules)).toBe('other');
    expect(categorize({ description: 'RENT - MAPLE COURT APTS', amount: -100 }, rules)).toBe('rent');
    expect(categorize({ description: 'RENT - MAPLE COURT APTS LATE FEE', amount: -100 }, rules)).toBeNull();
  });
  it('respects direction and skips deleted categories', () => {
    expect(categorize({ description: 'PAYROLL DEPOSIT', amount: 100 }, rules)).toBe('income');
    expect(categorize({ description: 'PAYROLL CORRECTION', amount: -100 }, rules)).toBeNull();
    expect(categorize({ description: 'NETFLIX', amount: -1 }, rules, new Set(['food']))).toBeNull();
  });
  it('validates rules, including bad regular expressions', () => {
    expect(ruleError({ op: 'regex', pattern: '(', categoryId: 'x' })).toContain('not a valid');
    expect(ruleError({ op: 'contains', pattern: ' ', categoryId: 'x' })).toContain('Enter');
    expect(ruleError({ op: 'contains', pattern: 'a', categoryId: '' })).toContain('category');
    expect(ruleError({ op: 'contains', pattern: 'a', categoryId: 'x' })).toBe('');
    expect(ruleMatches({ op: 'regex', pattern: '(' }, 'x', -1)).toBe(false);
  });
  it('suggests a pattern from a bank description', () => {
    expect(suggestPattern('NETFLIX.COM 866-579-7172 CA')).toBe('netflix.com');
    expect(suggestPattern('SQ *BLUE KETTLE COFFEE')).toBe('blue kettle');
    expect(suggestPattern('GREENLEAF MARKET #0412')).toBe('greenleaf market');
  });
  it('applies rules only to uncategorised transactions', () => {
    const list = [
      { id: 1, description: 'NETFLIX', amount: -1, categoryId: null },
      { id: 2, description: 'NETFLIX', amount: -1, categoryId: 'fun' }
    ];
    const { list: out, changed } = applyRulesToUncategorized(list, rules);
    expect(changed).toBe(1);
    expect(out.map((t) => t.categoryId)).toEqual(['subs', 'fun']);
  });
});

describe('envelopes and rollover', () => {
  function setup() {
    const b = makeBudget({ now: new Date('2026-09-10T12:00:00Z'), withDefaults: false });
    const food = { ...makeCategory('Food'), id: 'food', planned: 40000, rollover: true };
    const fun = { ...makeCategory('Fun'), id: 'fun', planned: 10000 };
    const pay = { ...makeCategory('Pay', 'income'), id: 'pay' };
    b.categories = [food, fun, pay];
    b.startMonth = '2026-09';
    b.transactions = [
      { id: 't1', date: '2026-09-05', amount: -35000, categoryId: 'food', description: 'x' }, // under by 50.00
      { id: 't2', date: '2026-10-02', amount: -46000, categoryId: 'food', description: 'x' }, // over by 60.00
      { id: 't3', date: '2026-10-03', amount: 2500, categoryId: 'food', description: 'refund' },
      { id: 't4', date: '2026-10-04', amount: -12000, categoryId: 'fun', description: 'x' }, // over, no rollover
      { id: 't5', date: '2026-10-01', amount: 300000, categoryId: 'pay', description: 'salary' },
      { id: 't6', date: '2026-10-09', amount: -1999, categoryId: null, description: 'mystery' },
      { id: 't7', date: '2026-08-20', amount: -99999, categoryId: 'food', description: 'before start' }
    ];
    return b;
  }

  it('computes planned, spent (net of refunds), carry and left to spend', () => {
    const b = setup();
    const sep = computeMonth(b, '2026-09');
    expect(sep.rows.find((r) => r.id === 'food')).toMatchObject({ planned: 40000, spent: 35000, carry: 0, available: 5000 });
    const oct = computeMonth(b, '2026-10');
    const food = oct.rows.find((r) => r.id === 'food');
    expect(food).toMatchObject({ planned: 40000, spent: 43500, carry: 5000, available: 1500 });
    const fun = oct.rows.find((r) => r.id === 'fun');
    expect(fun).toMatchObject({ carry: 0, available: -2000 });
    expect(oct.income).toBe(300000);
    expect(oct.uncategorizedSpent).toBe(1999);
    expect(oct.leftToSpend).toBe(1500 - 2000 - 1999);
    expect(oct.unbudgeted).toBe(300000 - 50000);
  });

  it('carries overspending forward on rollover envelopes', () => {
    const b = setup();
    b.transactions.push({ id: 't8', date: '2026-10-20', amount: -10000, categoryId: 'food', description: 'x' });
    const nov = computeMonth(b, '2026-11');
    // Sep +50.00, Oct planned 400 - spent 535 = -135.00 -> carry -85.00
    expect(nov.rows.find((r) => r.id === 'food')).toMatchObject({ carry: -8500, available: 40000 - 8500 });
  });

  it('uses month overrides and ignores months before the start', () => {
    const b = setup();
    b.plans = { '2026-10': { food: 30000 } };
    expect(plannedFor(b, b.categories[0], '2026-10')).toBe(30000);
    expect(plannedFor(b, b.categories[0], '2026-11')).toBe(40000);
    expect(plannedFor(b, b.categories[0], '2026-08')).toBe(0);
    const nov = computeMonth(b, '2026-11');
    // Sep +50, Oct 300 - 435 = -135 -> -85
    expect(nov.rows.find((r) => r.id === 'food').carry).toBe(-8500);
  });

  it('treats transactions of deleted categories as uncategorised', () => {
    const b = setup();
    b.transactions.push({ id: 't9', date: '2026-10-11', amount: -500, categoryId: 'gone', description: 'x' });
    expect(computeMonth(b, '2026-10').uncategorizedSpent).toBe(2499);
  });

  it('orders recent categories for quick entry', () => {
    const b = setup();
    b.recent = touchRecent([], 'fun');
    expect(recentCategories(b)).toEqual(['fun', 'food', 'pay']);
    expect(touchRecent(['a', 'b'], 'b')).toEqual(['b', 'a']);
  });
});
