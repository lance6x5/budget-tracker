import { describe, it, expect } from 'vitest';
import { monthProgress, dailyAllowance, aheadOfPace } from '../src/lib/budget.js';
import { rosetteRings, guillocheWave } from '../src/lib/guilloche.js';

describe('month progress', () => {
  it('is 1 for past months and 0 for future months', () => {
    expect(monthProgress('2026-11', '2026-12-11')).toBe(1);
    expect(monthProgress('2027-01', '2026-12-11')).toBe(0);
  });

  it('counts today as half gone in the current month', () => {
    expect(monthProgress('2026-12', '2026-12-01')).toBeCloseTo(0.5 / 31);
    expect(monthProgress('2026-12', '2026-12-31')).toBeCloseTo(30.5 / 31);
    expect(monthProgress('2027-02', '2027-02-14')).toBeCloseTo(13.5 / 28);
  });
});

describe('daily allowance', () => {
  it('spreads what is left over today and the remaining days', () => {
    expect(dailyAllowance(20000, '2026-12', '2026-12-11')).toEqual({ daysLeft: 21, perDay: 952, current: true });
    expect(dailyAllowance(3100, '2026-12', '2026-12-31')).toEqual({ daysLeft: 1, perDay: 3100, current: true });
  });

  it('rounds down so the days never add up to more than is left', () => {
    const a = dailyAllowance(1000, '2026-12', '2026-12-29');
    expect(a.daysLeft).toBe(3);
    expect(a.perDay * a.daysLeft).toBeLessThanOrEqual(1000);
  });

  it('uses every day of a future month and nothing for past months', () => {
    expect(dailyAllowance(28000, '2027-02', '2026-12-11')).toEqual({ daysLeft: 28, perDay: 1000, current: false });
    expect(dailyAllowance(5000, '2026-11', '2026-12-11')).toBeNull();
  });

  it('is zero when the month is already overspent', () => {
    expect(dailyAllowance(-500, '2026-12', '2026-12-11').perDay).toBe(0);
    expect(dailyAllowance(0, '2026-12', '2026-12-11').perDay).toBe(0);
  });
});

describe('envelope pace', () => {
  it('flags spending that runs ahead of the month', () => {
    expect(aheadOfPace({ spent: 8000, planned: 10000 }, 0.4)).toBe(true);
    expect(aheadOfPace({ spent: 4500, planned: 10000 }, 0.4)).toBe(false);
  });

  it('counts rolled-over money as part of the envelope', () => {
    expect(aheadOfPace({ spent: 8000, planned: 10000, carry: 10000 }, 0.4)).toBe(false);
  });

  it('stays quiet for empty, overspent, past and future envelopes', () => {
    expect(aheadOfPace({ spent: 0, planned: 10000 }, 0.4)).toBe(false);
    expect(aheadOfPace({ spent: 500, planned: 0 }, 0.4)).toBe(false);
    expect(aheadOfPace({ spent: 12000, planned: 10000 }, 0.4)).toBe(false);
    expect(aheadOfPace({ spent: 9000, planned: 10000 }, 1)).toBe(false);
    expect(aheadOfPace({ spent: 9000, planned: 10000 }, 0)).toBe(false);
  });
});

describe('guilloche drawing', () => {
  it('builds closed rosette rings inside the given radius', () => {
    const rings = rosetteRings({ cx: 50, cy: 50, r: 40, rings: 3, petals: 9 });
    expect(rings).toHaveLength(3);
    for (const d of rings) {
      expect(d.startsWith('M')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
      const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
      expect(Math.max(...nums)).toBeLessThanOrEqual(90.01);
      expect(Math.min(...nums)).toBeGreaterThanOrEqual(9.99);
    }
  });

  it('builds a wave band that spans the full width', () => {
    const lines = guillocheWave({ width: 300, height: 40, lines: 4 });
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatch(/^M0 /);
    expect(lines[0]).toContain('300 ');
  });
});
