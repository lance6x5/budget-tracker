import { describe, it, expect } from 'vitest';
import { makeBill, nextAfter, occurrences, annualCost, monthlyCost, billTotals, upcoming, payBill } from '../src/lib/recurring.js';
import { buildICS, rrule, escapeText, foldLine } from '../src/lib/ics.js';
import { spendingByCategory, donutSlices, monthlyTotals, topMerchants, niceScale, merchantKey } from '../src/lib/reports.js';
import { makeBudget } from '../src/lib/budget.js';

describe('recurring dates', () => {
  it('advances weekly, monthly and yearly bills', () => {
    expect(nextAfter(makeBill({ cycle: 'weekly', nextDue: '2026-12-28' }), '2026-12-28')).toBe('2027-01-04');
    expect(nextAfter(makeBill({ cycle: 'weekly', interval: 2, nextDue: '2026-12-01' }), '2026-12-01')).toBe('2026-12-15');
    expect(nextAfter(makeBill({ cycle: 'yearly', nextDue: '2026-03-15' }), '2026-03-15')).toBe('2027-03-15');
    expect(nextAfter(makeBill({ cycle: 'monthly', interval: 3, nextDue: '2026-11-30' }), '2026-11-30')).toBe('2027-02-28');
  });
  it('keeps the anchor day across short months', () => {
    const bill = makeBill({ cycle: 'monthly', nextDue: '2027-01-31' });
    expect(occurrences(bill, '2027-01-01', '2027-05-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    const leap = makeBill({ cycle: 'yearly', nextDue: '2028-02-29' });
    expect(occurrences(leap, '2028-01-01', '2032-12-31')).toEqual(['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  });
  it('limits occurrences to the window', () => {
    const bill = makeBill({ cycle: 'weekly', nextDue: '2026-11-02' });
    expect(occurrences(bill, '2026-11-10', '2026-11-30')).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
    expect(occurrences({ ...bill, nextDue: 'bad' }, '2026-01-01', '2027-01-01')).toEqual([]);
  });
  it('computes yearly and monthly cost in integer cents', () => {
    expect(annualCost(makeBill({ amount: 1549, cycle: 'monthly', nextDue: '2026-12-03' }))).toBe(18588);
    expect(annualCost(makeBill({ amount: 1000, cycle: 'weekly', nextDue: '2026-12-03' }))).toBe(52000);
    expect(annualCost(makeBill({ amount: 1000, cycle: 'weekly', interval: 2, nextDue: '2026-12-03' }))).toBe(26000);
    expect(annualCost(makeBill({ amount: 13900, cycle: 'yearly', nextDue: '2026-12-03' }))).toBe(13900);
    expect(annualCost(makeBill({ amount: 9999, cycle: 'monthly', interval: 3, nextDue: '2026-12-03' }))).toBe(39996);
    expect(monthlyCost(makeBill({ amount: 13900, cycle: 'yearly', nextDue: '2026-12-03' }))).toBe(1158);
  });
  it('totals subscriptions separately', () => {
    const bills = [
      makeBill({ name: 'Stream', amount: 1549, subscription: true, nextDue: '2026-12-03' }),
      makeBill({ name: 'Music', amount: 1099, subscription: true, nextDue: '2026-12-12' }),
      makeBill({ name: 'Rent', amount: 145000, nextDue: '2026-12-01' })
    ];
    const t = billTotals(bills);
    expect(t.subsYear).toBe(18588 + 13188);
    expect(t.allYear).toBe(18588 + 13188 + 1740000);
    expect(upcoming(bills, '2026-12-01', '2026-12-31').map((u) => u.bill.name)).toEqual(['Rent', 'Stream', 'Music']);
  });
  it('pays a bill: records money out and moves the due date', () => {
    const bill = makeBill({ name: 'Internet', amount: 5999, nextDue: '2026-12-27', categoryId: 'util' });
    const { bill: next, transaction } = payBill(bill, { now: new Date('2026-12-27T10:00:00Z') });
    expect(next.nextDue).toBe('2027-01-27');
    expect(transaction).toMatchObject({ date: '2026-12-27', amount: -5999, categoryId: 'util', description: 'Internet', source: 'bill' });
  });
});

describe('ics export', () => {
  it('builds RRULEs that match the app maths', () => {
    expect(rrule(makeBill({ cycle: 'monthly', nextDue: '2026-12-03' }))).toBe('FREQ=MONTHLY;BYMONTHDAY=3');
    expect(rrule(makeBill({ cycle: 'monthly', nextDue: '2027-01-31' }))).toBe('FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
    expect(rrule(makeBill({ cycle: 'monthly', interval: 3, nextDue: '2026-12-15' }))).toBe('FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=15');
    expect(rrule(makeBill({ cycle: 'weekly', interval: 2, nextDue: '2026-12-15' }))).toBe('FREQ=WEEKLY;INTERVAL=2');
    expect(rrule(makeBill({ cycle: 'yearly', nextDue: '2028-02-29' }))).toBe('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1');
    expect(rrule(makeBill({ cycle: 'yearly', nextDue: '2027-06-10' }))).toBe('FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=10');
  });
  it('produces a valid calendar with escaped, folded lines and alarms', () => {
    const bills = [makeBill({ id: 'bill_1', name: 'Stream; Plus, HD', amount: 1549, subscription: true, nextDue: '2026-12-03', remindDays: 2, note: 'x'.repeat(120) })];
    const ics = buildICS(bills, { currency: 'USD', locale: 'en-US', now: new Date('2026-11-30T09:08:07.123Z') });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('UID:bill_1@coinkeep.lance6x5.github.io');
    expect(ics).toContain('DTSTAMP:20261130T090807Z');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261203');
    expect(ics).toContain('DTEND;VALUE=DATE:20261204');
    expect(ics).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=3');
    expect(ics).toContain('SUMMARY:Stream\\; Plus\\, HD due ($15.49)');
    expect(ics).toContain('TRIGGER:-P2D');
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics).not.toMatch(/[^\r]\n/);
  });
  it('escapes and folds text', () => {
    expect(escapeText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
    const folded = foldLine(`DESCRIPTION:${'é'.repeat(60)}`);
    expect(folded.split('\r\n ').join('')).toBe(`DESCRIPTION:${'é'.repeat(60)}`);
    for (const l of folded.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe('reports', () => {
  const b = makeBudget({ withDefaults: false });
  b.categories = [
    { id: 'food', name: 'Food', kind: 'expense', planned: 0 },
    { id: 'rent', name: 'Rent', kind: 'expense', planned: 0 },
    { id: 'fun', name: 'Fun', kind: 'expense', planned: 0 },
    { id: 'pay', name: 'Pay', kind: 'income', planned: 0 }
  ];
  b.transactions = [
    { date: '2026-10-02', amount: -8643, categoryId: 'food', description: 'GREENLEAF MARKET #0412' },
    { date: '2026-10-09', amount: -12107, categoryId: 'food', description: 'GREENLEAF MARKET #0412' },
    { date: '2026-10-01', amount: -145000, categoryId: 'rent', description: 'RENT - MAPLE COURT APTS' },
    { date: '2026-10-22', amount: -12999, categoryId: 'fun', description: 'OUTDOOR GEAR CO' },
    { date: '2026-10-23', amount: 12999, categoryId: 'fun', description: 'OUTDOOR GEAR CO refund' },
    { date: '2026-10-15', amount: 325000, categoryId: 'pay', description: 'PAYROLL' },
    { date: '2026-11-03', amount: -1549, categoryId: null, description: 'NETFLIX.COM 866-579-7172 CA' },
    { date: '2026-11-05', amount: 500, categoryId: null, description: 'Cashback' }
  ];
  it('sums spending by category, net of refunds', () => {
    const list = spendingByCategory(b, '2026-10', '2026-11');
    expect(list.map((s) => [s.name, s.amount])).toEqual([
      ['Rent', 145000],
      ['Food', 20750],
      ['Uncategorised', 1549]
    ]);
  });
  it('assigns donut colours by category order, not rank, and folds extras into Other', () => {
    const { slices, total } = donutSlices(spendingByCategory(b, '2026-10', '2026-11'));
    expect(slices.find((s) => s.id === 'food').slot).toBe(1);
    expect(slices.find((s) => s.id === 'rent').slot).toBe(2);
    expect(slices.find((s) => s.id === '').slot).toBe(0);
    expect(total).toBe(145000 + 20750 + 1549);
    const many = Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, amount: 1000 - i, order: i }));
    const folded = donutSlices(many);
    expect(folded.slices).toHaveLength(8);
    expect(folded.slices[7]).toMatchObject({ name: 'Other (3)', amount: 993 + 992 + 991, slot: 0 });
  });
  it('totals each month', () => {
    expect(monthlyTotals(b, '2026-09', '2026-11')).toEqual([
      { month: '2026-09', spent: 0, income: 0 },
      { month: '2026-10', spent: 165750, income: 325000 },
      { month: '2026-11', spent: 1549, income: 500 }
    ]);
  });
  it('groups top merchants', () => {
    const top = topMerchants(b, '2026-10', '2026-11');
    expect(top[0]).toMatchObject({ name: 'RENT - MAPLE COURT APTS', amount: 145000, count: 1 });
    expect(top[1]).toMatchObject({ amount: 20750, count: 2 });
    expect(merchantKey('GREENLEAF MARKET #0377')).toBe(merchantKey('GREENLEAF MARKET #0412'));
  });
  it('picks a nice axis', () => {
    expect(niceScale(165750)).toEqual({ max: 200000, step: 50000 });
    expect(niceScale(0)).toEqual({ max: 1, step: 1 });
  });
});
