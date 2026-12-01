// iCalendar (.ics, RFC 5545) export of bill reminders with RRULE recurrence.
// All-day events on the due date, optional display alarm N days before.

import { addDays, parts } from './dates.js';
import { formatMoney } from './money.js';

/** Escape TEXT values: backslash, semicolon, comma and newlines. */
export function escapeText(s) {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold a content line to at most 75 octets (UTF-8), continuation lines start with a space. */
export function foldLine(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines lose one octet to the leading space
    if (curBytes + b > limit) {
      out.push(cur);
      cur = '';
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const ymd = (iso) => iso.replace(/-/g, '');

function stamp(now) {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** BYMONTHDAY list for anchor days 29-31 so short months fall on their last day. */
function monthDayRule(day) {
  if (day <= 28) return `BYMONTHDAY=${day}`;
  const days = [];
  for (let d = 28; d <= day; d++) days.push(d);
  return `BYMONTHDAY=${days.join(',')};BYSETPOS=-1`;
}

/** RRULE value for a bill. */
export function rrule(bill) {
  const n = Math.max(1, Math.round(bill.interval || 1));
  const iv = n > 1 ? `;INTERVAL=${n}` : '';
  const day = bill.anchorDay || parts(bill.nextDue).d;
  if (bill.cycle === 'weekly') return `FREQ=WEEKLY${iv}`;
  if (bill.cycle === 'yearly') {
    const { m } = parts(bill.nextDue);
    const maxDay = m === 2 ? Math.min(day, 29) : day;
    return `FREQ=YEARLY${iv};BYMONTH=${m};${monthDayRule(maxDay)}`;
  }
  return `FREQ=MONTHLY${iv};${monthDayRule(day)}`;
}

/**
 * Build an .ics calendar for bills.
 * @param {object[]} bills
 * @param {{ currency?: string, locale?: string, now?: Date, calName?: string }} [opts]
 */
export function buildICS(bills, { currency = 'USD', locale, now = new Date(), calName = 'Coinkeep bills' } = {}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Silverlight DevTech//Coinkeep//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(calName)}`
  ];
  for (const b of bills) {
    if (!b.nextDue) continue;
    const amount = formatMoney(b.amount, currency, locale);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${b.id}@coinkeep.lance6x5.github.io`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${ymd(b.nextDue)}`,
      `DTEND;VALUE=DATE:${ymd(addDays(b.nextDue, 1))}`,
      `RRULE:${rrule(b)}`,
      `SUMMARY:${escapeText(`${b.name} due (${amount})`)}`,
      `DESCRIPTION:${escapeText(`${b.subscription ? 'Subscription' : 'Bill'}: ${b.name}, ${amount}.${b.note ? ` ${b.note}` : ''} Exported from Coinkeep.`)}`,
      'TRANSP:TRANSPARENT'
    );
    if (b.remindDays > 0) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeText(`${b.name} is due in ${b.remindDays} day${b.remindDays === 1 ? '' : 's'}`)}`,
        `TRIGGER:-P${b.remindDays}D`,
        'END:VALARM'
      );
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
