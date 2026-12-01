// Optional passcode lock: encrypts the saved budget data at rest with the Web Crypto API.
//   key  = PBKDF2-HMAC-SHA-256(passcode, random 16-byte salt, >= 600,000 iterations) -> AES-GCM 256-bit
//   data = AES-GCM(key, random 12-byte IV, JSON) - the auth tag means a wrong passcode or any
//          tampering fails to decrypt instead of returning garbage.
// The passcode is never stored. If it is forgotten, the data cannot be recovered (only from
// an unencrypted JSON backup). This protects data on the device; it is not a server account.

export const MIN_ITERATIONS = 600000;
export const DEFAULT_ITERATIONS = 600000;
export const MIN_PASSCODE = 6;

const te = new TextEncoder();
const td = new TextDecoder();

function subtle() {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('This browser does not support the Web Crypto API (it needs a secure https:// page).');
  return s;
}

export function toB64(bytes) {
  let s = '';
  const u = new Uint8Array(bytes);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(b64) {
  const s = atob(String(b64));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

export function randomBytes(n) {
  const u = new Uint8Array(n);
  globalThis.crypto.getRandomValues(u);
  return u;
}

/** Problems with a new passcode, or '' if acceptable. */
export function passcodeProblem(pass, confirm) {
  if (String(pass || '').length < MIN_PASSCODE) return `Use at least ${MIN_PASSCODE} characters.`;
  if (confirm !== undefined && pass !== confirm) return 'The two passcodes do not match.';
  return '';
}

/** Derive a non-extractable AES-GCM key from a passcode. */
export async function deriveKey(passcode, salt, iterations = DEFAULT_ITERATIONS) {
  if (!(iterations >= MIN_ITERATIONS)) throw new Error('Iteration count too low.');
  const s = subtle();
  const base = await s.importKey('raw', te.encode(String(passcode).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return s.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt'
  ]);
}

/** Create a key + header for a brand-new lock (fresh salt). */
export async function createLock(passcode, iterations = DEFAULT_ITERATIONS) {
  const salt = randomBytes(16);
  const key = await deriveKey(passcode, salt, iterations);
  return { key, header: { v: 1, kdf: 'PBKDF2-SHA-256', iterations, salt: toB64(salt) } };
}

/** Encrypt any JSON-able value. A new random IV is used on every save. */
export async function encryptJSON(value, key, header) {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(value)));
  return { ...header, cipher: 'AES-GCM', iv: toB64(iv), data: toB64(ct) };
}

export function isEncrypted(record) {
  return Boolean(record && record.v === 1 && record.cipher === 'AES-GCM' && record.salt && record.iv && record.data);
}

/**
 * Unlock an encrypted record. Returns { value, key, header } or throws
 * Error('wrong-passcode') if the passcode is wrong or the data was altered.
 */
export async function unlock(record, passcode) {
  if (!isEncrypted(record)) throw new Error('Not an encrypted record.');
  const iterations = Number(record.iterations);
  if (!(iterations >= MIN_ITERATIONS)) throw new Error('Iteration count too low.');
  const header = { v: 1, kdf: record.kdf, iterations, salt: record.salt };
  const key = await deriveKey(passcode, fromB64(record.salt), iterations);
  let plain;
  try {
    plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(record.iv) }, key, fromB64(record.data));
  } catch {
    throw new Error('wrong-passcode');
  }
  return { value: JSON.parse(td.decode(plain)), key, header };
}
