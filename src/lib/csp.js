// The only hosts the production Content Security Policy lets the app connect to:
// the site itself and the anonymous Abacus visit counter (see visits.js). No financial data is ever sent anywhere.
export const CONNECT_SRC = ["'self'", 'https://abacus.jasoncameron.dev'];
