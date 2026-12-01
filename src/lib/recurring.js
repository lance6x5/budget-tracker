// Recurring bills and subscriptions: due-date generation and yearly cost.
// A bill: { id, name, amount (positive minor units), cycle: 'weekly'|'monthly'|'yearly',
//           interval (every N cycles), nextDue 'YYYY-MM-DD', anchorDay, categoryId,
//           subscription (bool), remindDays, note }

import { addDays, addMonths, parts, isISODate } from './dates.js';
import { scaleMinor } from './money.js';
import { newId } from './id.js';

export const CYCLES = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };

export function makeBill(fields = {}) {
  const nextDue = fields.nextDue;
  return {
    id: fields.id || newId('bill'),
    name: String(fields.name || 'Bill').slice(0, 80),
    amount: Math.abs(Math.round(fields.amount || 0)),
    cycle: CYCLES[fields.cycle] ? fields.cycle : 'monthly',
    interval: clampInterval(fields.interval),
    nextDue,
    anchorDay: fields.anchorDay || (isISODate(nextDue) ? parts(nextDue).d : 1),
    categoryId: fields.categoryId || null,
    subscription: Boolean(fields.subscription),
    remindDays: Math.max(0, Math.min(30, Math.round(fields.remindDays ?? 1))),
    note: String(fields.note || '').slice(0, 200)
  };
}

function clampInterval(n) {
  const v = Math.round(Number(n) || 1);
  return Math.max(1, Math.min(52, v));
}

/** The due date after `date` for this bill (month-end safe: 31st -> Feb 28/29 -> Mar 31). */
export function nextAfter(bill, date) {
  const n = clampInterval(bill.interval);
  if (bill.cycle === 'weekly') return addDays(date, 7 * n);
  if (bill.cycle === 'yearly') return addMonths(date, 12 * n, bill.anchorDay);
  return addMonths(date, n, bill.anchorDay);
}

/** All due dates in [from, to] (inclusive), starting from bill.nextDue. */
export function occurrences(bill, from, to, max = 500) {
  const out = [];
  if (!isISODate(bill.nextDue)) return out;
  let d = bill.nextDue;
  let guard = 0;
  while (d <= to && guard++ < 5000 && out.length < max) {
    if (d >= from) out.push(d);
    d = nextAfter(bill, d);
  }
  return out;
}

/** Cost per year in minor units: weekly x52, monthly x12, yearly x1, divided by the interval. */
export function annualCost(bill) {
  const per = bill.cycle === 'weekly' ? 52 : bill.cycle === 'yearly' ? 1 : 12;
  return scaleMinor(bill.amount, per, clampInterval(bill.interval));
}

export function monthlyCost(bill) {
  return scaleMinor(annualCost(bill), 1, 12);
}

/** Totals for the bills page. */
export function billTotals(bills) {
  let subsYear = 0;
  let allYear = 0;
  for (const b of bills) {
    const y = annualCost(b);
    allYear += y;
    if (b.subscription) subsYear += y;
  }
  return { subsYear, allYear, allMonth: scaleMinor(allYear, 1, 12), subsMonth: scaleMinor(subsYear, 1, 12) };
}

/** Upcoming dues for all bills between from and to, sorted by date. */
export function upcoming(bills, from, to) {
  const list = [];
  for (const b of bills) for (const date of occurrences(b, from, to, 60)) list.push({ bill: b, date });
  return list.sort((a, b) => a.date.localeCompare(b.date) || a.bill.name.localeCompare(b.bill.name));
}

/** Mark the current due date paid: returns { bill (advanced), transaction }. */
export function payBill(bill, { date, now = new Date() } = {}) {
  const tx = {
    id: newId('t'),
    date: date || bill.nextDue,
    amount: -Math.abs(bill.amount),
    categoryId: bill.categoryId || null,
    description: bill.name,
    note: 'Bill payment',
    source: 'bill',
    createdAt: now.toISOString()
  };
  return { bill: { ...bill, nextDue: nextAfter(bill, bill.nextDue) }, transaction: tx };
}
