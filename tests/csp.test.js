import { describe, it, expect } from 'vitest';
import { CONNECT_SRC } from '../src/lib/csp.js';
import { COUNTER_ORIGIN } from '../src/lib/visits.js';

describe('Content Security Policy', () => {
  it('allows connections only to the site and the anonymous visit counter', () => {
    expect(CONNECT_SRC).toEqual(["'self'", 'https://abacus.jasoncameron.dev']);
    expect(CONNECT_SRC).toContain(COUNTER_ORIGIN);
    expect(CONNECT_SRC.some((s) => s.includes('*'))).toBe(false);
  });
});
