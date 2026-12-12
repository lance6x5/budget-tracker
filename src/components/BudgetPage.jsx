import { useMemo, useState } from 'react';
import { MonthPicker, PageHead, SerialAmount } from './bits.jsx';
import { Watermark, Icon } from './ornaments.jsx';
import { computeMonth, monthProgress, dailyAllowance, aheadOfPace } from '../lib/budget.js';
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
  const t = today();
  const isCurrent = month === monthOf(t);
  const progress = monthProgress(month, t);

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
  const allowance = dailyAllowance(left, month, t);
  const nothingPlanned = data.planned === 0 && data.rows.length > 0;

  return (
    <section aria-labelledby="page-title">
      <PageHead title={<span id="page-title">{budget.name}</span>}>
        <MonthPicker month={month} setMonth={setMonth} />
      </PageHead>

      {isEmpty && (
        <div className="card welcome">
          <h2>Start your budget</h2>
          <p className="lede">
            Coinkeep lives only in this browser. Three steps and you'll always know what's left to spend this month.
          </p>
          <ol className="start-steps">
            <li>
              <span className="step-text">Choose the currency you budget in.</span>
              <label className="inline">
                <span className="visually-hidden">Budget currency</span>
                <select value={cur} onChange={(e) => updateBudget((b) => ({ ...b, currency: e.target.value }))}>
                  {[...new Set([cur, ...CURRENCIES])].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </li>
            <li>
              <span className="step-text">Give each envelope an amount for {formatMonth(month)}.</span>
              <button type="button" className="btn primary" onClick={startEdit}>
                Plan this month
              </button>
            </li>
            <li>
              <span className="step-text">Add spending as it happens with the Add button, or bring in your bank's CSV.</span>
              <a className="btn" href="#/import">
                Import a bank CSV
              </a>
            </li>
          </ol>
          <p className="welcome-demo">
            Just looking?{' '}
            <button type="button" className="link-btn" onClick={loadDemo}>
              Try it with a made-up demo budget
            </button>
          </p>
        </div>
      )}

      <div className="summary">
        <div className={`note reeded${left < 0 ? ' neg' : ''}`}>
          <Watermark />
          <div className="note-body">
            <span className="note-label">Left to spend in {formatMonth(month)}</span>
            <strong className="hero-number" aria-live="polite">
              <SerialAmount value={left} currency={cur} />
            </strong>
            {left < 0 ? (
              <p className="note-line">
                Over plan by <strong>{fm(-left)}</strong>. Raise an envelope in <em>Edit plan</em>, or spend less in the rest of the month.
              </p>
            ) : allowance && allowance.perDay > 0 ? (
              <p className="note-line">
                About <strong>{fm(allowance.perDay)} a day</strong>{' '}
                {allowance.current
                  ? `for the ${allowance.daysLeft} day${allowance.daysLeft === 1 ? '' : 's'} left, today included.`
                  : `across the ${allowance.daysLeft} days of ${formatMonth(month)}.`}
              </p>
            ) : null}
            {data.uncategorizedSpent > 0 && (
              <a className="note-link" href="#/transactions?cat=none">
                Includes {fm(data.uncategorizedSpent)} of uncategorised spending
              </a>
            )}
          </div>
        </div>
        <dl className="ledger">
          <div>
            <dt>Income</dt>
            <dd>
              <SerialAmount value={data.income} currency={cur} />
            </dd>
          </div>
          <div>
            <dt>Planned</dt>
            <dd>
              <SerialAmount value={data.planned} currency={cur} />
            </dd>
          </div>
          <div>
            <dt>Spent</dt>
            <dd>
              <SerialAmount value={data.spent} currency={cur} />
            </dd>
          </div>
          <div>
            <dt>{data.unbudgeted >= 0 ? 'Not yet planned' : 'Planned beyond income'}</dt>
            <dd className={data.unbudgeted < 0 ? 'neg' : ''}>
              <SerialAmount value={Math.abs(data.unbudgeted)} currency={cur} />
            </dd>
          </div>
        </dl>
      </div>

      {soon.length > 0 && (
        <p className="banner">
          <Icon name="calendar" />
          <span className="banner-text">
            <strong>Due this week:</strong>{' '}
            {soon
              .slice(0, 4)
              .map((u) => `${u.bill.name} ${fm(u.bill.amount)} (${u.date === t ? 'today' : formatDate(u.date, undefined, { day: 'numeric', month: 'short' })})`)
              .join(', ')}
          </span>
          <a href="#/bills">See bills</a>
        </p>
      )}

      {editing ? (
        <form className="card plan-card" onSubmit={savePlans}>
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
          {isCurrent && data.rows.length > 0 && !nothingPlanned && (
            <p className="muted small pace-key">
              <span className="pace-sample" aria-hidden="true" /> The notch on each bar marks how far through {formatMonth(month)} you are.
            </p>
          )}
          {data.rows.length === 0 && <p className="muted">No spending categories yet. Add some in Settings.</p>}
          {nothingPlanned && !isEmpty && (
            <p className="hint">
              Nothing is planned for {formatMonth(month)} yet.{' '}
              <button type="button" className="link-btn" onClick={startEdit}>
                Plan this month
              </button>
            </p>
          )}
          <ul className="envelopes">
            {data.rows.map((r) => {
              const budgetTotal = r.planned + r.carry;
              const pct = budgetTotal > 0 ? Math.min(100, Math.round((r.spent / budgetTotal) * 100)) : r.spent > 0 ? 100 : 0;
              const over = r.available < 0;
              const ahead = isCurrent && aheadOfPace(r, progress);
              return (
                <li key={r.id} className={`envelope${over ? ' over' : ''}${ahead ? ' ahead' : ''}`}>
                  <div className="env-top">
                    <a className="env-name" href={`#/transactions?cat=${encodeURIComponent(r.id)}`}>
                      {r.name}
                    </a>
                    <span className={`env-left${over ? ' neg' : ''}`}>
                      <SerialAmount value={over ? -r.available : r.available} currency={cur} /> {over ? 'over' : 'left'}
                    </span>
                  </div>
                  <div className="bar" aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                    {isCurrent && budgetTotal > 0 && <i className="pace" style={{ left: `${progress * 100}%` }} />}
                  </div>
                  <div className="env-meta small">
                    <span className="muted">
                      {fm(r.spent)} spent of {fm(budgetTotal)}
                      {r.rollover && r.carry !== 0 && ` (incl. ${fm(r.carry)} rolled over)`}
                      {ahead && <span className="pace-note"> · Spending ahead of the month</span>}
                    </span>
                    <button
                      type="button"
                      className={`tag-btn${r.rollover ? ' on' : ''}`}
                      aria-pressed={r.rollover}
                      onClick={() => toggleRollover(r.id)}
                      title="Carry what's left (or overspent) into next month"
                    >
                      <span className="tag-face">
                        {r.rollover && <Icon name="check" size={14} />}
                        Rollover {r.rollover ? 'on' : 'off'}
                      </span>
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
