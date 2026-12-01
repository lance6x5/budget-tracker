// Fictional demo budget so people can explore Coinkeep before entering their own numbers.
// Everything here is made up.

import { makeBudget } from './budget.js';
import { makeBill } from './recurring.js';
import { addMonthKey, monthOf, today, daysInMonth, pad2 } from './dates.js';
import { newId } from './id.js';

const PLAN = {
  Groceries: 45000,
  'Rent & housing': 145000,
  Utilities: 18000,
  Transport: 12000,
  'Eating out': 15000,
  Subscriptions: 5000,
  Health: 6000,
  Shopping: 15000,
  Fun: 10000,
  Savings: 40000
};

// [day, description, amount (minor, negative = out), category]
const MONTH = [
  [1, 'PAYROLL DEPOSIT - ACME WIDGETS', 325000, 'Income'],
  [1, 'RENT - MAPLE COURT APTS', -145000, 'Rent & housing'],
  [2, 'GREENLEAF MARKET', -8643, 'Groceries'],
  [3, 'NETFLIX.COM', -1549, 'Subscriptions'],
  [4, 'BLUE KETTLE COFFEE', -475, 'Eating out'],
  [6, 'CITY WATER & POWER', -11230, 'Utilities'],
  [7, 'METRO TRANSIT FARE CARD', -4000, 'Transport'],
  [9, 'GREENLEAF MARKET', -12107, 'Groceries'],
  [11, 'CORNER BISTRO', -3860, 'Eating out'],
  [12, 'SPOTLIGHT MUSIC', -1099, 'Subscriptions'],
  [14, 'TRANSFER TO SAVINGS', -40000, 'Savings'],
  [15, 'PAYROLL DEPOSIT - ACME WIDGETS', 325000, 'Income'],
  [16, 'FUELSTOP RIVERSIDE', -4820, 'Transport'],
  [18, 'GREENLEAF MARKET', -9412, 'Groceries'],
  [19, 'PINEWOOD PHARMACY', -2345, 'Health'],
  [22, 'OUTDOOR GEAR CO', -12999, 'Shopping'],
  [24, 'CORNER BISTRO', -5210, 'Eating out'],
  [26, 'CINEMA PARADISO', -2800, 'Fun'],
  [27, 'BRIGHTWAVE INTERNET', -5999, 'Utilities'],
  [28, 'GREENLEAF MARKET', -7738, 'Groceries']
];

export function makeDemoBudget({ currency = 'USD', now = new Date() } = {}) {
  const b = makeBudget({ name: 'Demo budget', currency, now });
  const byName = new Map(b.categories.map((c) => [c.name, c]));
  for (const [name, planned] of Object.entries(PLAN)) byName.get(name).planned = planned;
  byName.get('Groceries').rollover = true;
  byName.get('Fun').rollover = true;
  const t = today(now);
  const cur = monthOf(t);
  b.startMonth = addMonthKey(cur, -2);
  const created = now.toISOString();
  for (let back = 2; back >= 0; back--) {
    const m = addMonthKey(cur, -back);
    const [y, mo] = m.split('-').map(Number);
    const wobble = [103, 91, 100][back]; // vary amounts a little month to month
    for (const [day, description, amount, cat] of MONTH) {
      const date = `${m}-${pad2(Math.min(day, daysInMonth(y, mo)))}`;
      if (date > t) continue;
      const a = amount > 0 || cat === 'Rent & housing' || cat === 'Savings' || cat === 'Subscriptions' ? amount : Math.round((amount * wobble) / 100);
      b.transactions.push({ id: newId('t'), date, amount: a, categoryId: byName.get(cat).id, description, note: '', source: 'manual', createdAt: created });
    }
  }
  const due = (day) => {
    const [y, mo] = cur.split('-').map(Number);
    let d = `${cur}-${pad2(Math.min(day, daysInMonth(y, mo)))}`;
    if (d < t) d = `${addMonthKey(cur, 1)}-${pad2(day)}`;
    return d;
  };
  b.bills = [
    makeBill({ name: 'Rent', amount: 145000, nextDue: due(1), categoryId: byName.get('Rent & housing').id, remindDays: 3 }),
    makeBill({ name: 'Netflix', amount: 1549, nextDue: due(3), categoryId: byName.get('Subscriptions').id, subscription: true }),
    makeBill({ name: 'Spotlight Music', amount: 1099, nextDue: due(12), categoryId: byName.get('Subscriptions').id, subscription: true }),
    makeBill({ name: 'BrightWave Internet', amount: 5999, nextDue: due(27), categoryId: byName.get('Utilities').id }),
    makeBill({ name: 'CloudNest storage', amount: 9999, cycle: 'yearly', nextDue: `${addMonthKey(cur, 4)}-15`, categoryId: byName.get('Subscriptions').id, subscription: true }),
    makeBill({ name: 'FitLab gym', amount: 3900, nextDue: due(20), categoryId: byName.get('Health').id, subscription: true })
  ];
  b.rules = [
    { id: newId('r'), op: 'contains', pattern: 'netflix', categoryId: byName.get('Subscriptions').id, direction: 'any' },
    { id: newId('r'), op: 'contains', pattern: 'greenleaf', categoryId: byName.get('Groceries').id, direction: 'any' },
    { id: newId('r'), op: 'startsWith', pattern: 'payroll', categoryId: byName.get('Income').id, direction: 'in' },
    { id: newId('r'), op: 'contains', pattern: 'fuelstop', categoryId: byName.get('Transport').id, direction: 'any' }
  ];
  return b;
}
