// Auto-categorise rules: "description contains NETFLIX -> Subscriptions".
// Rules are checked in order; the first match wins. Matching is case-insensitive.

export const RULE_OPS = {
  contains: 'contains',
  startsWith: 'starts with',
  equals: 'is exactly',
  regex: 'matches pattern'
};

const MAX_PATTERN = 200;

function compileRegex(pattern) {
  if (!pattern || pattern.length > MAX_PATTERN) return null;
  try {
    return new RegExp(pattern, 'i');
  } catch {
    return null;
  }
}

/** Validate a rule; returns an error message or ''. */
export function ruleError(rule) {
  const p = String(rule?.pattern || '').trim();
  if (!p) return 'Enter some text to match.';
  if (p.length > MAX_PATTERN) return 'Pattern is too long.';
  if (!RULE_OPS[rule.op]) return 'Choose how to match.';
  if (rule.op === 'regex' && !compileRegex(p)) return 'That pattern is not a valid regular expression.';
  if (!rule.categoryId) return 'Choose a category.';
  return '';
}

/** Does one rule match a description (and optional amount sign)? */
export function ruleMatches(rule, description, amount) {
  if (!rule || !rule.pattern) return false;
  if (rule.direction === 'out' && !(amount < 0)) return false;
  if (rule.direction === 'in' && !(amount > 0)) return false;
  const d = String(description || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const p = String(rule.pattern).toLowerCase().trim();
  switch (rule.op) {
    case 'startsWith':
      return d.startsWith(p);
    case 'equals':
      return d === p;
    case 'regex': {
      const re = compileRegex(rule.pattern);
      return re ? re.test(description || '') : false;
    }
    case 'contains':
    default:
      return d.includes(p);
  }
}

/**
 * First matching rule's categoryId (only for categories that still exist), else null.
 * @param {{description:string, amount:number}} tx
 * @param {{op:string,pattern:string,categoryId:string,direction?:string}[]} rules
 * @param {Set<string>} [validIds]
 */
export function categorize(tx, rules, validIds) {
  for (const r of rules || []) {
    if (validIds && !validIds.has(r.categoryId)) continue;
    if (ruleMatches(r, tx.description, tx.amount)) return r.categoryId;
  }
  return null;
}

/**
 * Suggest a "contains" pattern from a bank description:
 * "NETFLIX.COM 866-579-7172 CA" -> "netflix.com"; "SQ *BLUE BOTTLE 0423" -> "blue bottle".
 */
export function suggestPattern(description) {
  let s = String(description || '').toLowerCase();
  s = s.replace(/^(sq|tst|pp|paypal|sp|pos|dd|vis|card|purchase|debit card purchase)\s*\*\s*/i, '');
  s = s.replace(/\b(pos|debit|purchase|card|visa|mastercard|contactless|recurring|payment)\b/g, ' ');
  s = s.replace(/[#*]\S*/g, ' ').replace(/\b\d[\d-]{2,}\b/g, ' ').replace(/\b[a-z]{2}\s*$/i, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  const words = s.split(' ').filter((w) => w.length > 1 && !/^\d+$/.test(w));
  return words.slice(0, 2).join(' ') || String(description || '').trim().toLowerCase().slice(0, 30);
}

/** Apply rules to uncategorised transactions only; returns { list, changed }. */
export function applyRulesToUncategorized(transactions, rules, validIds) {
  let changed = 0;
  const list = transactions.map((t) => {
    if (t.categoryId) return t;
    const c = categorize(t, rules, validIds);
    if (!c) return t;
    changed++;
    return { ...t, categoryId: c };
  });
  return { list, changed };
}
