import { describe, it, expect } from 'vitest';
import { makeState, activeBudget } from '../src/lib/budget.js';
import { makeBackup, readBackup, cleanState, mergeStates, transactionsCSV, guessCurrency } from '../src/lib/backup.js';
import { createLock, encryptJSON, unlock, isEncrypted, passcodeProblem, deriveKey, MIN_ITERATIONS } from '../src/lib/vault.js';
import { parseCSV } from '../src/lib/csv.js';

/** Await a promise that should reject and return the error. */
async function failure(promise) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('expected promise to reject');
}

function sample() {
  const s = makeState({ currency: 'EUR', now: new Date('2026-10-01T00:00:00Z') });
  const b = activeBudget(s);
  b.transactions.push(
    { id: 't1', date: '2026-10-02', amount: -4317, categoryId: b.categories[0].id, description: 'Frischmarkt', note: '' },
    { id: 't2', date: '2026-10-01', amount: 284000, categoryId: null, description: '=cmd|calc', note: 'salary' }
  );
  b.bills.push({ id: 'bill_1', name: 'Rent', amount: 98000, cycle: 'monthly', interval: 1, nextDue: '2026-11-02', anchorDay: 2, subscription: false, remindDays: 1 });
  b.rules.push({ id: 'r1', op: 'contains', pattern: 'frisch', categoryId: b.categories[0].id });
  return s;
}

describe('backup', () => {
  it('round-trips through JSON', () => {
    const s = sample();
    const back = readBackup(JSON.stringify(makeBackup(s)));
    expect(back).toEqual(cleanState(s));
    expect(activeBudget(back).transactions).toHaveLength(2);
    expect(activeBudget(back).currency).toBe('EUR');
  });
  it('rejects files that are not Coinkeep backups', () => {
    expect(() => readBackup('not json')).toThrow('not valid JSON');
    expect(() => readBackup('{"app":"other"}')).toThrow('not a Coinkeep backup');
    expect(() => readBackup('{"app":"coinkeep","schema":99,"data":{}}')).toThrow('newer version');
    expect(() => readBackup('{"app":"coinkeep","schema":1,"data":{"budgets":[]}}')).toThrow('no budgets');
    expect(() => readBackup('{"v":1,"cipher":"AES-GCM"}')).toThrow('encrypted');
  });
  it('sanitises bad values', () => {
    const s = cleanState({
      budgets: [
        {
          id: 'b1',
          name: 'X',
          currency: 'NOPE',
          categories: [{ id: 'c1', name: 'Food', planned: 12.7 }, { name: '' }],
          transactions: [
            { id: 't', date: '2026-13-01', amount: 1 },
            { id: 't2', date: '2026-10-01', amount: '12.6', description: 'x'.repeat(999) }
          ],
          bills: [{ nextDue: 'soon' }],
          rules: [{ op: 'eval', pattern: 'x', categoryId: 'c1' }]
        }
      ]
    });
    const b = s.budgets[0];
    expect(b.currency).toBe('USD');
    expect(b.categories).toHaveLength(1);
    expect(b.categories[0].planned).toBe(13);
    expect(b.transactions).toHaveLength(1);
    expect(b.transactions[0].amount).toBe(13);
    expect(b.transactions[0].description).toHaveLength(200);
    expect(b.bills).toEqual([]);
    expect(b.rules).toEqual([]);
  });
  it('merges without duplicating', () => {
    const a = sample();
    const b = JSON.parse(JSON.stringify(a));
    activeBudget(b).transactions.push({ id: 't3', date: '2026-10-05', amount: -100, categoryId: null, description: 'new' });
    const merged = mergeStates(cleanState(a), cleanState(b));
    expect(activeBudget(merged).transactions.map((t) => t.id)).toEqual(['t1', 't2', 't3']);
  });
  it('exports CSV and TSV with exact decimals and formula protection', () => {
    const b = activeBudget(sample());
    const rows = parseCSV(transactionsCSV(b));
    expect(rows[0]).toEqual(['Date', 'Description', 'Category', 'Amount (EUR)', 'Note']);
    expect(rows[1]).toEqual(['2026-10-01', "'=cmd|calc", '', '2840.00', 'salary']);
    expect(rows[2][3]).toBe('-43.17');
    expect(transactionsCSV(b, '\t').split('\r\n')[0]).toBe('Date\tDescription\tCategory\tAmount (EUR)\tNote');
  });
  it('guesses a currency from the locale', () => {
    expect(guessCurrency('en-GB')).toBe('GBP');
    expect(guessCurrency('de-DE')).toBe('EUR');
    expect(guessCurrency('en')).toBe('USD');
  });
});

describe('passcode lock (Web Crypto)', () => {
  it('encrypts with PBKDF2 >= 600k iterations + AES-GCM and decrypts with the right passcode', async () => {
    const s = sample();
    const { key, header } = await createLock('correct horse');
    expect(header.iterations).toBeGreaterThanOrEqual(600000);
    const rec = await encryptJSON(s, key, header);
    expect(isEncrypted(rec)).toBe(true);
    expect(JSON.stringify(rec)).not.toContain('Frischmarkt');
    const again = await encryptJSON(s, key, header);
    expect(again.iv).not.toBe(rec.iv);
    const out = await unlock(rec, 'correct horse');
    expect(out.value).toEqual(s);
    // The derived key keeps working for later saves.
    const rec2 = await encryptJSON({ a: 1 }, out.key, out.header);
    expect((await unlock(rec2, 'correct horse')).value).toEqual({ a: 1 });
  });
  it('rejects a wrong passcode, tampering and weak iteration counts', async () => {
    const { key, header } = await createLock('secret-pass');
    const rec = await encryptJSON({ x: 1 }, key, header);
    expect((await failure(unlock(rec, 'secret-pasS'))).message).toContain('wrong-passcode');
    const tampered = { ...rec, data: rec.data.slice(0, -4) + (rec.data.slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA') };
    expect((await failure(unlock(tampered, 'secret-pass'))).message).toContain('wrong-passcode');
    expect((await failure(unlock({ ...rec, iterations: 1000 }, 'secret-pass'))).message).toContain('too low');
    expect((await failure(deriveKey('x', new Uint8Array(16), MIN_ITERATIONS - 1))).message).toContain('too low');
  });
  it('checks new passcodes', () => {
    expect(passcodeProblem('12345')).toContain('at least 6');
    expect(passcodeProblem('123456', '123457')).toContain('do not match');
    expect(passcodeProblem('123456', '123456')).toBe('');
  });
});
