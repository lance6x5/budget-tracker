import { useId, useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { PageHead, CategorySelect, SerialAmount } from './bits.jsx';
import { Watermark, Icon } from './ornaments.jsx';
import { CYCLES, makeBill, billTotals, upcoming, annualCost, payBill } from '../lib/recurring.js';
import { buildICS } from '../lib/ics.js';
import { formatMoney, toInputString, minorDigits } from '../lib/money.js';
import { today, addDays, formatDate, isISODate } from '../lib/dates.js';
import { parseTypedAmount, download, slug } from '../lib/ui.js';

function cycleText(b) {
  const n = b.interval || 1;
  const unit = { weekly: 'week', monthly: 'month', yearly: 'year' }[b.cycle];
  return n === 1 ? CYCLES[b.cycle] : `Every ${n} ${unit}s`;
}

export default function BillsPage({ budget, updateBudget, notify }) {
  const [editing, setEditing] = useState(null); // null | {} | bill
  const [confirm, setConfirm] = useState(null);
  const cur = budget.currency;
  const fm = (v) => formatMoney(v, cur);
  const t = today();
  const totals = useMemo(() => billTotals(budget.bills), [budget.bills]);
  // Overdue bills show once (their current due date); everything else for the next 30 days.
  const soon = useMemo(
    () => upcoming(budget.bills, '1900-01-01', addDays(t, 30)).filter((u) => u.date >= t || u.date === u.bill.nextDue),
    [budget.bills, t]
  );
  const subs = budget.bills.filter((b) => b.subscription);
  const sorted = [...budget.bills].sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const catName = new Map(budget.categories.map((c) => [c.id, c.name]));

  function save(bill) {
    updateBudget((b) => ({
      ...b,
      bills: b.bills.some((x) => x.id === bill.id) ? b.bills.map((x) => (x.id === bill.id ? bill : x)) : [...b.bills, bill]
    }));
    setEditing(null);
    notify('Bill saved.');
  }

  function markPaid(bill) {
    const { bill: next, transaction } = payBill(bill, { date: bill.nextDue <= t ? bill.nextDue : t });
    updateBudget((b) => ({ ...b, bills: b.bills.map((x) => (x.id === bill.id ? next : x)), transactions: [...b.transactions, transaction] }));
    notify(`${bill.name} marked paid and added to transactions. Next due ${formatDate(next.nextDue)}.`, {
      label: 'Undo',
      run: () =>
        updateBudget((b) => ({
          ...b,
          bills: b.bills.map((x) => (x.id === bill.id ? bill : x)),
          transactions: b.transactions.filter((x) => x.id !== transaction.id)
        }))
    });
  }

  function skip(bill) {
    const { bill: next } = payBill(bill);
    updateBudget((b) => ({ ...b, bills: b.bills.map((x) => (x.id === bill.id ? next : x)) }));
    notify(`Skipped. ${bill.name} is next due ${formatDate(next.nextDue)}.`, {
      label: 'Undo',
      run: () => updateBudget((b) => ({ ...b, bills: b.bills.map((x) => (x.id === bill.id ? bill : x)) }))
    });
  }

  function exportICS(bills, name) {
    download(`${name}.ics`, buildICS(bills, { currency: cur, calName: `Coinkeep: ${budget.name}` }), 'text/calendar');
  }

  return (
    <section aria-labelledby="page-title">
      <PageHead title={<span id="page-title">Bills &amp; subscriptions</span>}>
        <button type="button" className="btn primary" onClick={() => setEditing({})}>
          Add a bill
        </button>
      </PageHead>

      <div className="summary">
        <div className="note reeded">
          <Watermark />
          <div className="note-body">
            <span className="note-label">Subscriptions cost you</span>
            <strong className="hero-number">
              <SerialAmount value={totals.subsYear} currency={cur} />
              <span className="per"> a year</span>
            </strong>
            <p className="note-line">
              {subs.length} subscription{subs.length === 1 ? '' : 's'}, about <strong>{fm(totals.subsMonth)}</strong> a month
            </p>
          </div>
        </div>
        <dl className="ledger two">
          <div>
            <dt>All bills per month</dt>
            <dd>
              <SerialAmount value={totals.allMonth} currency={cur} />
            </dd>
          </div>
          <div>
            <dt>All bills per year</dt>
            <dd>
              <SerialAmount value={totals.allYear} currency={cur} />
            </dd>
          </div>
        </dl>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Due in the next 30 days</h2>
          {budget.bills.length > 0 && (
            <button type="button" className="btn small" onClick={() => exportICS(budget.bills, `coinkeep-bills-${slug(budget.name)}`)}>
              <Icon name="calendar" size={18} />
              Add all to calendar (.ics)
            </button>
          )}
        </div>
        {soon.length === 0 ? (
          <p className="muted">Nothing due in the next 30 days.</p>
        ) : (
          <ul className="due-list">
            {soon.map(({ bill, date }) => {
              const overdue = date < t;
              const isNext = date === bill.nextDue;
              return (
                <li key={`${bill.id}-${date}`} className={overdue ? 'overdue' : ''}>
                  <div>
                    <strong>{bill.name}</strong> <SerialAmount value={bill.amount} currency={cur} className="due-amt" />
                    <div className="small muted">
                      {overdue ? <span className="badge exact">Overdue</span> : null} {date === t ? 'Due today' : `Due ${formatDate(date)}`}
                    </div>
                  </div>
                  {isNext && (
                    <div className="actions">
                      <button type="button" className="btn small primary" onClick={() => markPaid(bill)}>
                        Mark paid
                      </button>
                      <button type="button" className="btn small ghost" onClick={() => skip(bill)}>
                        Skip
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="card flush">
        <h2 className="pad">All bills</h2>
        {sorted.length === 0 ? (
          <p className="pad muted">
            Add rent, utilities and subscriptions to see what's coming and what they cost you each year. You can export reminders to your
            calendar app.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Repeats</th>
                  <th scope="col">Next due</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col" className="num">
                    Per year
                  </th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((b) => (
                  <tr key={b.id}>
                    <td>
                      {b.name}
                      {b.subscription && <span className="badge">Subscription</span>}
                      {b.categoryId && <div className="small muted">{catName.get(b.categoryId)}</div>}
                    </td>
                    <td>{cycleText(b)}</td>
                    <td>{formatDate(b.nextDue)}</td>
                    <td className="num">{fm(b.amount)}</td>
                    <td className="num">{fm(annualCost(b))}</td>
                    <td className="row-actions">
                      <button type="button" className="btn small" onClick={() => setEditing(b)} aria-label={`Edit ${b.name}`}>
                        Edit
                      </button>
                      <button type="button" className="btn small ghost" onClick={() => exportICS([b], `coinkeep-${slug(b.name)}`)} aria-label={`Export ${b.name} to calendar`}>
                        .ics
                      </button>
                      <button
                        type="button"
                        className="btn small ghost danger"
                        aria-label={`Delete ${b.name}`}
                        onClick={() =>
                          setConfirm({
                            title: `Delete ${b.name}?`,
                            message: 'Past payments stay in your transactions.',
                            confirmLabel: 'Delete bill',
                            danger: true,
                            onConfirm: () => updateBudget((x) => ({ ...x, bills: x.bills.filter((y) => y.id !== b.id) }))
                          })
                        }
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="small muted">
        Calendar files (.ics) repeat with the bill's schedule and include a reminder. Import them into Google Calendar, Apple Calendar or
        Outlook. Re-export after you change a bill.
      </p>

      {editing && <BillDialog budget={budget} bill={editing.id ? editing : null} onSave={save} onClose={() => setEditing(null)} />}
      {confirm && <ConfirmDialog {...confirm} onClose={() => setConfirm(null)} />}
    </section>
  );
}

function BillDialog({ budget, bill, onSave, onClose }) {
  const digits = minorDigits(budget.currency);
  const [f, setF] = useState(() => ({
    name: bill?.name || '',
    amount: bill ? toInputString(bill.amount, digits) : '',
    cycle: bill?.cycle || 'monthly',
    interval: String(bill?.interval || 1),
    nextDue: bill?.nextDue || today(),
    categoryId: bill?.categoryId || null,
    subscription: bill?.subscription || false,
    remindDays: String(bill?.remindDays ?? 1),
    note: bill?.note || ''
  }));
  const [error, setError] = useState('');
  const id = useId();
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  function submit(e) {
    e.preventDefault();
    const amount = parseTypedAmount(f.amount, budget.currency);
    if (!f.name.trim()) return setError('Give the bill a name.');
    if (!amount) return setError('Enter an amount greater than zero.');
    if (!isISODate(f.nextDue)) return setError('Choose the next due date.');
    const anchor = bill && bill.nextDue === f.nextDue ? bill.anchorDay : Number(f.nextDue.slice(8));
    onSave(
      makeBill({
        id: bill?.id,
        name: f.name.trim(),
        amount,
        cycle: f.cycle,
        interval: Number(f.interval),
        nextDue: f.nextDue,
        anchorDay: anchor,
        categoryId: f.categoryId,
        subscription: f.subscription,
        remindDays: Number(f.remindDays),
        note: f.note
      })
    );
  }

  return (
    <Modal title={bill ? `Edit ${bill.name}` : 'Add a bill or subscription'} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <label htmlFor={`${id}-name`}>Name</label>
        <input id={`${id}-name`} value={f.name} onChange={set('name')} maxLength={80} autoFocus />
        <div className="grid-2">
          <div className="stack tight">
            <label htmlFor={`${id}-amt`}>Amount ({budget.currency})</label>
            <input id={`${id}-amt`} inputMode="decimal" value={f.amount} onChange={set('amount')} autoComplete="off" />
          </div>
          <div className="stack tight">
            <label htmlFor={`${id}-due`}>Next due date</label>
            <input id={`${id}-due`} type="date" value={f.nextDue} onChange={set('nextDue')} />
          </div>
          <div className="stack tight">
            <label htmlFor={`${id}-cycle`}>Repeats</label>
            <select id={`${id}-cycle`} value={f.cycle} onChange={set('cycle')}>
              {Object.entries(CYCLES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="stack tight">
            <label htmlFor={`${id}-int`}>Every</label>
            <select id={`${id}-int`} value={f.interval} onChange={set('interval')}>
              {[1, 2, 3, 4, 6, 12].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Every time' : `Every ${n} ${{ weekly: 'weeks', monthly: 'months', yearly: 'years' }[f.cycle]}`}
                </option>
              ))}
            </select>
          </div>
          <div className="stack tight">
            <label htmlFor={`${id}-cat`}>Category</label>
            <CategorySelect id={`${id}-cat`} budget={budget} value={f.categoryId} onChange={(v) => setF((x) => ({ ...x, categoryId: v }))} noneLabel="(none)" />
          </div>
          <div className="stack tight">
            <label htmlFor={`${id}-rem`}>Calendar reminder</label>
            <select id={`${id}-rem`} value={f.remindDays} onChange={set('remindDays')}>
              <option value="0">No reminder</option>
              {[1, 2, 3, 5, 7].map((n) => (
                <option key={n} value={n}>
                  {n} day{n === 1 ? '' : 's'} before
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.subscription} onChange={set('subscription')} /> This is a subscription (counted in the yearly
          subscriptions total)
        </label>
        <label htmlFor={`${id}-note`}>Note (optional)</label>
        <input id={`${id}-note`} value={f.note} onChange={set('note')} maxLength={200} />
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
