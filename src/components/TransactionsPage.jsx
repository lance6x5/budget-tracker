import { useEffect, useId, useMemo, useState } from 'react';
import { MonthPicker, PageHead, Amount, CategorySelect } from './bits.jsx';
import { sortTransactions } from '../lib/budget.js';
import { applyRulesToUncategorized, suggestPattern } from '../lib/rules.js';
import { formatDate, monthOf } from '../lib/dates.js';
import { formatMoney } from '../lib/money.js';
import { newId } from '../lib/id.js';

const PAGE = 200;

export default function TransactionsPage({ budget, updateBudget, notify, month, setMonth, openTx, saveTransaction, query }) {
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState(query.get('cat') || 'all');
  const [allTime, setAllTime] = useState(query.get('all') === '1');
  const [limit, setLimit] = useState(PAGE);
  const [suggestion, setSuggestion] = useState(null); // { pattern, categoryId }
  const ids = { search: useId(), cat: useId() };
  const cur = budget.currency;
  const names = useMemo(() => new Map(budget.categories.map((c) => [c.id, c.name])), [budget.categories]);

  useEffect(() => {
    setCat(query.get('cat') || 'all');
    if (query.get('all') === '1') setAllTime(true);
  }, [query]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortTransactions(
      budget.transactions.filter((t) => {
        if (!allTime && monthOf(t.date) !== month) return false;
        if (cat === 'none' && t.categoryId && names.has(t.categoryId)) return false;
        if (cat !== 'all' && cat !== 'none' && t.categoryId !== cat) return false;
        if (q && !`${t.description} ${t.note}`.toLowerCase().includes(q)) return false;
        return true;
      })
    );
  }, [budget.transactions, search, cat, allTime, month, names]);

  const totals = useMemo(() => {
    let out = 0;
    let inn = 0;
    for (const t of list) if (t.amount < 0) out -= t.amount;
    else inn += t.amount;
    return { out, inn };
  }, [list]);

  const uncategorised = budget.transactions.filter((t) => !t.categoryId || !names.has(t.categoryId)).length;

  function setCategory(t, categoryId) {
    saveTransaction({ ...t, categoryId });
    if (categoryId && t.description) {
      const pattern = suggestPattern(t.description);
      const exists = budget.rules.some((r) => r.pattern.toLowerCase() === pattern && r.categoryId === categoryId);
      if (pattern && !exists) setSuggestion({ pattern, categoryId });
    }
  }

  function createRule() {
    const { pattern, categoryId } = suggestion;
    const rules = [...budget.rules, { id: newId('r'), op: 'contains', pattern, categoryId, direction: 'any' }];
    const valid = new Set(budget.categories.map((c) => c.id));
    const { list: transactions, changed } = applyRulesToUncategorized(budget.transactions, rules, valid);
    updateBudget((b) => ({ ...b, rules, transactions }));
    notify(`Rule created${changed ? ` and applied to ${changed} more transaction${changed === 1 ? '' : 's'}` : ''}.`);
    setSuggestion(null);
  }

  function applyRules() {
    const valid = new Set(budget.categories.map((c) => c.id));
    const { list: transactions, changed } = applyRulesToUncategorized(budget.transactions, budget.rules, valid);
    if (changed) updateBudget((b) => ({ ...b, transactions }));
    notify(changed ? `Categorised ${changed} transaction${changed === 1 ? '' : 's'}.` : 'No uncategorised transactions matched your rules.');
  }

  // Group by date for the list.
  const groups = [];
  for (const t of list.slice(0, limit)) {
    const g = groups[groups.length - 1];
    if (g && g.date === t.date) g.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }

  return (
    <section aria-labelledby="page-title">
      <PageHead title={<span id="page-title">Transactions</span>}>
        {!allTime && <MonthPicker month={month} setMonth={setMonth} />}
      </PageHead>

      <div className="card filters">
        <div className="stack tight grow">
          <label htmlFor={ids.search}>Search</label>
          <input id={ids.search} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Payee or note" />
        </div>
        <div className="stack tight">
          <label htmlFor={ids.cat}>Category</label>
          <select id={ids.cat} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="all">All categories</option>
            <option value="none">Uncategorised</option>
            {budget.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.archived ? ' (archived)' : ''}
              </option>
            ))}
          </select>
        </div>
        <label className="check">
          <input type="checkbox" checked={allTime} onChange={(e) => setAllTime(e.target.checked)} /> All months
        </label>
      </div>

      {suggestion && (
        <div className="banner" role="status">
          <span>
            Always put descriptions containing “<strong>{suggestion.pattern}</strong>” in <strong>{names.get(suggestion.categoryId)}</strong>?
          </span>
          <span className="actions">
            <button type="button" className="btn small primary" onClick={createRule}>
              Create rule
            </button>
            <button type="button" className="btn small ghost" onClick={() => setSuggestion(null)}>
              No thanks
            </button>
          </span>
        </div>
      )}

      <div className="list-summary">
        <span>
          {list.length} transaction{list.length === 1 ? '' : 's'} · out {formatMoney(totals.out, cur)} · in {formatMoney(totals.inn, cur)}
        </span>
        {uncategorised > 0 && budget.rules.length > 0 && (
          <button type="button" className="btn small" onClick={applyRules}>
            Apply rules to {uncategorised} uncategorised
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <div className="card empty">
          <p>No transactions here yet.</p>
          <p>
            Use the <strong>+ Add</strong> button, or <a href="#/import">import a CSV from your bank</a>.
          </p>
        </div>
      ) : (
        <div className="card flush">
          {groups.map((g) => (
            <div key={g.date} className="tx-group">
              <h2 className="tx-date">{formatDate(g.date, undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</h2>
              <ul className="tx-list">
                {g.items.map((t) => (
                  <li key={t.id} className="tx-row">
                    <button type="button" className="tx-main" onClick={() => openTx(t)} aria-label={`Edit ${t.description || 'transaction'}, ${formatMoney(t.amount, cur)}`}>
                      <span className="tx-desc">{t.description || <em>No description</em>}</span>
                      {t.note && <span className="tx-note small muted">{t.note}</span>}
                    </button>
                    <CategorySelect
                      budget={budget}
                      value={names.has(t.categoryId) ? t.categoryId : null}
                      onChange={(id) => setCategory(t, id)}
                      aria-label={`Category for ${t.description || 'transaction'}`}
                      className={`tx-cat${!t.categoryId || !names.has(t.categoryId) ? ' unset' : ''}`}
                    />
                    <Amount value={t.amount} currency={cur} className="tx-amt" />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {list.length > limit && (
            <p className="center">
              <button type="button" className="btn" onClick={() => setLimit((n) => n + PAGE)}>
                Show more ({list.length - limit} left)
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
