import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCSV, detectDelimiter, toCSV, safeCell } from '../src/lib/csv.js';
import { guessMapping, applyMapping, mappingProblems, looksLikeHeader, headerSignature } from '../src/lib/importer.js';
import { parseDate, guessDateOrder, addMonths, monthRange, addDays, diffDays } from '../src/lib/dates.js';

const fixture = (name) => readFileSync(new URL(`../test-fixtures/${name}`, import.meta.url), 'utf8');

describe('parseCSV', () => {
  it('handles quotes, escaped quotes, embedded newlines and BOM', () => {
    const rows = parseCSV('﻿a,b,c\r\n"x, y","he said ""hi""","line1\nline2"\n\n1,2,3');
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'he said "hi"', 'line1\nline2'],
      ['1', '2', '3']
    ]);
  });
  it('detects delimiters', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
    expect(detectDelimiter('a\tb\n1\t2')).toBe('\t');
    expect(detectDelimiter('a,b\n"1;2",3')).toBe(',');
  });
  it('round-trips and neutralises formula injection', () => {
    const text = toCSV([['Date', 'Description', 'Amount'], ['2026-10-01', '=HYPERLINK("x")', '-12.50'], ['2026-10-02', 'a,b', '3.00']]);
    expect(text).toContain("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(text).toContain(',-12.50');
    expect(parseCSV(text)[2]).toEqual(['2026-10-02', 'a,b', '3.00']);
    expect(safeCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(safeCell('-5')).toBe('-5');
    expect(safeCell('+1 555 0100')).toBe("'+1 555 0100");
  });
  it('writes TSV for Excel', () => {
    expect(toCSV([['a', 'b'], ['1', 'x\ty']], '\t')).toBe('a\tb\r\n1\t"x\ty"\r\n');
  });
});

describe('dates', () => {
  it('parses common bank formats', () => {
    expect(parseDate('2026-03-05')).toBe('2026-03-05');
    expect(parseDate('03/05/2026')).toBe('2026-03-05');
    expect(parseDate('03/05/2026', 'DMY')).toBe('2026-05-03');
    expect(parseDate('25/12/2026')).toBe('2026-12-25');
    expect(parseDate('05.03.26', 'DMY')).toBe('2026-03-05');
    expect(parseDate('5 Mar 2026')).toBe('2026-03-05');
    expect(parseDate('Mar 5, 2026')).toBe('2026-03-05');
    expect(parseDate('20260305')).toBe('2026-03-05');
    expect(parseDate('2026-03-05T14:22:00Z')).toBe('2026-03-05');
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('hello')).toBeNull();
  });
  it('guesses day-first or month-first from samples', () => {
    expect(guessDateOrder(['01.10.2026', '24.10.2026'])).toBe('DMY');
    expect(guessDateOrder(['10/01/2026', '10/24/2026'])).toBe('MDY');
    expect(guessDateOrder(['01/02/2026'])).toBe('auto');
  });
  it('adds months with end-of-month clamping', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-02-28', 1, 31)).toBe('2026-03-31');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(monthRange('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDays('2026-03-07', '2026-03-10')).toBe(3);
  });
});

describe('import: Northwind checking (signed amount, MM/DD/YYYY)', () => {
  const rows = parseCSV(fixture('northwind-checking.csv'));
  const { mapping, headers } = guessMapping(rows);
  it('guesses the mapping', () => {
    expect(mapping.hasHeader).toBe(true);
    expect(headers[mapping.date]).toBe('Date');
    expect(headers[mapping.description]).toBe('Description');
    expect(headers[mapping.amount]).toBe('Amount');
    expect(mapping.amountMode).toBe('single');
    expect(mapping.signConvention).toBe('negative-outflow');
    expect(mapping.dateOrder).toBe('MDY');
    expect(mapping.decimal).toBe('.');
    expect(mappingProblems(mapping)).toEqual([]);
  });
  it('maps rows to signed integer cents', () => {
    const { items, errors } = applyMapping(rows, mapping);
    expect(errors).toEqual([]);
    expect(items).toHaveLength(26);
    expect(items[0]).toMatchObject({ date: '2026-10-01', amount: 325000, description: 'PAYROLL DEPOSIT - ACME WIDGETS INC' });
    expect(items[1].amount).toBe(-145000);
    expect(items[9]).toMatchObject({ description: 'Corner Bistro, Downtown', amount: -3860 });
  });
  it('totals match the running balance', () => {
    const { items } = applyMapping(rows, mapping);
    const total = items.reduce((n, t) => n + t.amount, 0);
    // Opening balance 1620.12 (4870.12 - 3250.00); closing 7117.60.
    expect(162012 + total).toBe(711760);
  });
});

describe('import: Harbor Visa (debit/credit columns)', () => {
  const rows = parseCSV(fixture('harbor-visa.csv'));
  const { mapping, headers } = guessMapping(rows);
  it('detects split columns and the transaction date', () => {
    expect(mapping.amountMode).toBe('split');
    expect(headers[mapping.debit]).toBe('Debit');
    expect(headers[mapping.credit]).toBe('Credit');
    expect(headers[mapping.date]).toBe('Transaction Date');
    expect(headers[mapping.description]).toBe('Description');
  });
  it('makes debits negative and credits positive', () => {
    const { items, errors } = applyMapping(rows, mapping);
    expect(errors).toEqual([]);
    expect(items).toHaveLength(13);
    expect(items[1]).toMatchObject({ date: '2026-10-05', amount: -124900, description: 'TRAILHEAD OUTFITTERS, INC.' });
    expect(items[4]).toMatchObject({ amount: 50000 });
    expect(items[7]).toMatchObject({ amount: 8900 });
  });
});

describe('import: Kestrel EU (semicolons, decimal comma, DR/CR)', () => {
  const rows = parseCSV(fixture('kestrel-eu.csv'));
  const { mapping, headers } = guessMapping(rows);
  it('detects the European format', () => {
    expect(rows[0]).toHaveLength(7);
    expect(mapping.amountMode).toBe('indicator');
    expect(headers[mapping.indicator]).toBe('Type');
    expect(headers[mapping.date]).toBe('Booking date');
    expect(headers[mapping.description]).toBe('Payee');
    expect(mapping.decimal).toBe(',');
    expect(mapping.dateOrder).toBe('DMY');
  });
  it('maps amounts and signs from the type column', () => {
    const { items, errors } = applyMapping(rows, { ...mapping, memo: headers.indexOf('Details') });
    expect(errors).toEqual([]);
    expect(items).toHaveLength(12);
    expect(items[0]).toMatchObject({ date: '2026-10-01', amount: 284000 });
    expect(items[1]).toMatchObject({ date: '2026-10-02', amount: -98000 });
    expect(items[6].description).toBe('Café Morgenrot · Card payment; contactless');
    expect(items[8].amount).toBe(2499);
    expect(items[10].amount).toBe(-114950);
  });
});

describe('import: sign conventions and errors', () => {
  it('flips signs for positive-outflow credit cards', () => {
    const rows = parseCSV('Date,Description,Amount\n2026-10-01,COFFEE,4.50\n2026-10-02,BOOKS,20.00\n2026-10-03,PAYMENT,-100.00\n2026-10-04,LUNCH,12.00\n2026-10-05,TAXI,9.00\n2026-10-06,GYM,30.00');
    const { mapping } = guessMapping(rows);
    expect(mapping.signConvention).toBe('positive-outflow');
    const { items } = applyMapping(rows, mapping);
    expect(items.map((t) => t.amount)).toEqual([-450, -2000, 10000, -1200, -900, -3000]);
  });
  it('reports unreadable rows instead of guessing', () => {
    const rows = parseCSV('Date,Description,Amount\nnot a date,X,1.00\n2026-10-02,Y,\n2026-10-03,Z,2.00');
    const { mapping } = guessMapping(rows);
    const { items, errors } = applyMapping(rows, mapping);
    expect(items).toHaveLength(1);
    expect(errors.map((e) => e.row)).toEqual([2, 3]);
  });
  it('handles header-less files', () => {
    const rows = parseCSV('2026-10-01,GREENLEAF MARKET,-12.00\n2026-10-02,FUELSTOP,-30.50');
    expect(looksLikeHeader(rows[0])).toBe(false);
    const { mapping } = guessMapping(rows);
    expect(mapping).toMatchObject({ hasHeader: false, date: 0, description: 1, amount: 2 });
    expect(applyMapping(rows, mapping).items[1]).toMatchObject({ amount: -3050, description: 'FUELSTOP' });
  });
  it('uses JPY whole units', () => {
    const rows = parseCSV('Date,Description,Amount\n2026-10-01,KONBINI,-1500\n2026-10-02,SALARY,250000');
    const { mapping } = guessMapping(rows);
    expect(applyMapping(rows, mapping, { digits: 0 }).items.map((t) => t.amount)).toEqual([-1500, 250000]);
  });
  it('makes a stable header signature', () => {
    expect(headerSignature([' Date', 'Amount '])).toBe('date|amount');
  });
});
