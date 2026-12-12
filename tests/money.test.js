import { describe, it, expect } from 'vitest';
import { parseAmount, toDecimalString, formatMoney, minorDigits, scaleMinor, sumMinor, isValidCurrency, toMinor, formatMoneyParts } from '../src/lib/money.js';

describe('minorDigits', () => {
  it('knows zero-, two- and three-decimal currencies', () => {
    expect(minorDigits('USD')).toBe(2);
    expect(minorDigits('EUR')).toBe(2);
    expect(minorDigits('JPY')).toBe(0);
    expect(minorDigits('KWD')).toBe(3);
  });
  it('validates currency codes', () => {
    expect(isValidCurrency('GBP')).toBe(true);
    expect(isValidCurrency('US')).toBe(false);
    expect(isValidCurrency('$$$')).toBe(false);
  });
});

describe('parseAmount', () => {
  it('parses plain and grouped numbers into integer cents', () => {
    expect(parseAmount('12.34')).toBe(1234);
    expect(parseAmount('1,234.56')).toBe(123456);
    expect(parseAmount('0.1')).toBe(10);
    expect(parseAmount('5')).toBe(500);
    expect(parseAmount('.5')).toBe(50);
  });
  it('handles negative conventions', () => {
    expect(parseAmount('-12.34')).toBe(-1234);
    expect(parseAmount('(12.34)')).toBe(-1234);
    expect(parseAmount('12.34-')).toBe(-1234);
    expect(parseAmount('−12.34')).toBe(-1234);
    expect(parseAmount('-$1,000.00')).toBe(-100000);
    expect(parseAmount('$-5.00')).toBe(-500);
    expect(parseAmount('12.34 DR')).toBe(-1234);
    expect(parseAmount('12.34 CR')).toBe(1234);
    expect(parseAmount('+7.10')).toBe(710);
  });
  it('handles decimal commas', () => {
    expect(parseAmount('1.234,56', { decimal: ',' })).toBe(123456);
    expect(parseAmount('12,3', { decimal: ',' })).toBe(1230);
    expect(parseAmount('€ 1 149,50', { decimal: ',' })).toBe(114950);
  });
  it('rounds half away from zero without float drift', () => {
    expect(parseAmount('0.005')).toBe(1);
    expect(parseAmount('0.0049')).toBe(0);
    expect(parseAmount('-2.675')).toBe(-268);
    expect(parseAmount('1.005')).toBe(101); // 1.005 is 1.00499999... as a float
    expect(parseAmount(0.1 + 0.2)).toBe(30);
  });
  it('respects currency digits', () => {
    expect(parseAmount('1,500', { digits: 0 })).toBe(1500);
    expect(parseAmount('1500.6', { digits: 0 })).toBe(1501);
    expect(parseAmount('1.2345', { digits: 3 })).toBe(1235);
  });
  it('rejects non-numbers', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('1.2.3')).toBeNull();
    expect(parseAmount(null)).toBeNull();
    expect(parseAmount(NaN)).toBeNull();
  });
});

describe('formatting', () => {
  it('converts minor units to decimal strings exactly', () => {
    expect(toDecimalString(123456)).toBe('1234.56');
    expect(toDecimalString(-5)).toBe('-0.05');
    expect(toDecimalString(0)).toBe('0.00');
    expect(toDecimalString(1500, 0)).toBe('1500');
    expect(toDecimalString(1235, 3)).toBe('1.235');
    expect(toDecimalString(900719925474099)).toBe('9007199254740.99');
  });
  it('formats currency for a locale', () => {
    expect(formatMoney(123456, 'USD', 'en-US')).toBe('$1,234.56');
    expect(formatMoney(-1999, 'USD', 'en-US')).toBe('-$19.99');
    expect(formatMoney(1500, 'JPY', 'en-US')).toBe('¥1,500');
    expect(formatMoney(123456, 'EUR', 'de-DE').replace(/\s/g, ' ')).toBe('1.234,56 €');
  });
});

describe('integer maths', () => {
  it('scales with rounding and no drift', () => {
    expect(scaleMinor(1549, 12, 1)).toBe(18588);
    expect(scaleMinor(1000, 52, 1)).toBe(52000);
    expect(scaleMinor(10000, 1, 12)).toBe(833);
    expect(scaleMinor(-10000, 1, 12)).toBe(-833);
    expect(scaleMinor(1, 1, 2)).toBe(1);
    expect(scaleMinor(-1, 1, 2)).toBe(-1);
  });
  it('sums only integers', () => {
    expect(sumMinor([10, 20, 30.4])).toBe(60);
    expect(toMinor('x')).toBe(0);
    // 0.1 + 0.2 style drift cannot happen with integer cents
    expect(sumMinor([10, 20])).toBe(30);
  });
});

describe('formatMoneyParts', () => {
  it('splits the same text formatMoney shows into parts', () => {
    for (const [v, c] of [[155190, 'USD'], [-4250, 'EUR'], [1200, 'JPY'], [123456, 'KWD']]) {
      const parts = formatMoneyParts(v, c, 'en-US');
      expect(parts.map((p) => p.value).join('')).toBe(formatMoney(v, c, 'en-US'));
    }
  });

  it('marks the currency sign and the cents', () => {
    const parts = formatMoneyParts(155190, 'USD', 'en-US');
    expect(parts.find((p) => p.type === 'currency').value).toBe('$');
    expect(parts.find((p) => p.type === 'fraction').value).toBe('90');
  });
});
