import { useMemo, useState } from 'react';
import { MonthPicker, PageHead } from './bits.jsx';
import { computeMonth } from '../lib/budget.js';
import { formatMoney, toInputString, minorDigits, CURRENCIES } from '../lib/money.js';
import { formatMonth, formatDate, today, monthOf, addDays } from '../lib/dates.js';
import { parseTypedAmount } from '../lib/ui.js';
import { makeDemoBudget } from '../lib/demo.js';
import { upcoming } from '../lib/recurring.js';

export default function BudgetPage({ budget, updateBudget, setState, notify, month, setMonth }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [asDefault, setAsDefault] = useState(true);
  const data = useMemo(() => computeMonth(budget, month), [budget, month]);
  const cur = budget.currency;
  const fm = (v) => formatMoney(v, cur);
  const digits = minorDigits(cur);
  const isEmpty = budget.transactions.length === 0 && budget.categories.every((c) => !c.planned);
  const soon = useMemo(() => upcoming(budget.bills, today(), addDays(today(), 7)), [budget.bills]);

  function startEdit() {
    const d = {};
    for (const r of data.rows) d[r.id] = r.planned ? toInputString(r.planned, digits) : '';
    setDraft(d);
    setAsDefault(month >= monthOf(today()));
    setEditing(true);
  }

  function savePlans(e) {
    e.preventDefault();
    updateBudget((b) => {
      const plans = { ...b.plans, [month]: { ...(b.plans[month] || {}) } };
      const categories = b.categories.map((c) => {
        if (!(c.id in draft)) return c;
        const v = parseTypedAmount(draft[c.id], cur) || 0;
        plans[month][c.id] = v;
        return asDefault ? { ...c, planned: v } : c;
      });
      if (asDefault) {
        // Future months follow the new defaults: drop their old overrides for these categories.
        for (const m of Object.keys(plans)) if (m > month) for (const id of Object.keys(draft)) delete plans[m][id];
      }
      return { ...b, categories, plans };
    });
    setEditing(false);
    notify('Plan saved.');
  }

  function toggleRollover(id) {
    updateBudget((b) => ({ ...b, categories: b.categories.map((c) => (c.id === id ? { ...c, rollover: !c.rollover } : c)) }));
  }

  function loadDemo() {
    const demo = makeDemoBudget({ currency: cur });
    setState((s) => ({ ...s, budgets: [...s.budgets.filter((b) => b.id !== budget.id || !isEmpty), demo], activeBudgetId: demo.id }));
    setMonth(monthOf(today()));
    notify('Demo budget loaded. Switch or delete it in Settings.');
  }

  const left = data.leftToSpend;
  return (
    <section aria-labelledby="page-title">
      <PageHead title={<span id="page-title">{budget.name}</span>}>
        <MonthPicker month={month} setMonth={setMonth} />
      </PageHead>

      {isEmpty && (
        <div className="card welcome">
          <h2>Welcome to Coinkeep</h2>
          <p>
            A private budget that lives only in this browser. Give each category a monthly plan, add spending as it happens (or
            import a CSV from your bank), and watch what's left to spend.
          </p>
          <div className="actions wrap">
            <label className="inline">
              Currency{' '}
              <select
                value={cur}
                onChange={(e) => updateBudget((b) => ({ ...b, currency: e.target.value }))}
                aria-label="Budget currency"
              >
                {[...new Set([cur, ...CURRENCIES])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <button type="button" className="btn primary" onClick={startEdit}>
              Plan this month
            </button>
            <button type="button" className="btn" onClick={loadDemo}>
              Try with demo data
            </button>
            <a className="btn" href="#/import">
              Import a bank CSV
            </a>
          </div>
        </div>
      )}

      <div className="summary">
        <div className={`hero-stat card ${left < 0 ? 'neg' : ''}`}>
          <span className="label">Left to spend in {formatMonth(month)}</span>
          <strong className="hero-number" aria-live="polite">
            {fm(left)}
          </strong>
          <span className="muted small">
            {left < 0 ? 'Over plan. ' : ''}
            {data.uncategorizedSpent > 0 && (
              <a href="#/transactions?cat=none">
                {fm(data.uncategorizedSpent)} uncategorised spending included
              </a>
            )}
          </span>
        </div>
        <dl className="stats">
          <div>
            <dt>Income</dt>
            <dd>{fm(data.income)}</dd>
          </div>
          <div>
            <dt>Planned</dt>
            <dd>{fm(data.planned)}</dd>
          </div>
          <div>
            <dt>Spent</dt>
            <dd>{fm(data.spent)}</dd>
          </div>
          <div>
            <dt>{data.unbudgeted >= 0 ? 'Not yet planned' : 'Planned beyond income'}</dt>
            <dd>{fm(Math.abs(data.unbudgeted))}</dd>
          </div>
        </dl>
      </div>

      {soon.length > 0 && (
        <p className="banner">
          <span className="banner-text">
            <strong>Due this week:</strong>{' '}
            {soon
              .slice(0, 4)
              .map((u) => `${u.bill.name} ${fm(u.bill.amount)} (${u.date === today() ? 'today' : formatDate(u.date, undefined, { day: 'numeric', month: 'short' })})`)
              .join(', ')}
          </span>
          <a href="#/bills">See bills</a>
        </p>
      )}

      {editing ? (
        <form className="card" onSubmit={savePlans}>
          <h2>Plan for {formatMonth(month)}</h2>
          <p className="muted small">Set how much each envelope gets this month. Leave blank for zero.</p>
          <div className="plan-grid">
            {budget.categories
              .filter((c) => c.kind !== 'income' && !c.archived)
              .map((c) => (
                <label key={c.id} className="plan-row">
                  <span>{c.name}</span>
                  <input
                    inputMode="decimal"
                    value={draft[c.id] ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, [c.id]: e.target.value }))}
                    placeholder="0"
                    autoComplete="off"
                  />
                </label>
              ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={asDefault} onChange={(e) => setAsDefault(e.target.checked)} /> Also use these amounts for
            the following months
          </label>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="submit" className="btn primary">
              Save plan
            </button>
          </div>
        </form>
      ) : (
        <div className="card">
          <div className="card-head">
            <h2>Envelopes</h2>
            <button type="button" className="btn small" onClick={startEdit}>
              Edit plan
            </button>
          </div>
          {data.rows.length === 0 && <p className="muted">No spending categories yet. Add some in Settings.</p>}
          <ul className="envelopes">
            {data.rows.map((r) => {
              const budgetTotal = r.planned + r.carry;
              const pct = budgetTotal > 0 ? Math.min(100, Math.round((r.spent / budgetTotal) * 100)) : r.spent > 0 ? 100 : 0;
              const over = r.available < 0;
              return (
                <li key={r.id} className={`envelope${over ? ' over' : ''}`}>
                  <div className="env-top">
                    <a className="env-name" href={`#/transactions?cat=${encodeURIComponent(r.id)}`}>
                      {r.name}
                    </a>
                    <span className={`env-left${over ? ' neg' : ''}`}>
                      {over ? `${fm(-r.available)} over` : `${fm(r.available)} left`}
                    </span>
                  </div>
                  <div className="bar" aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                  </div>
                  <div className="env-meta small muted">
                    <span>
                      {fm(r.spent)} spent of {fm(budgetTotal)}
                      {r.rollover && r.carry !== 0 && ` (incl. ${fm(r.carry)} rolled over)`}
                    </span>
                    <button
                      type="button"
                      className={`tag-btn${r.rollover ? ' on' : ''}`}
                      aria-pressed={r.rollover}
                      onClick={() => toggleRollover(r.id)}
                      title="Carry what's left (or overspent) into next month"
                    >
                      Rollover {r.rollover ? 'on' : 'off'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

