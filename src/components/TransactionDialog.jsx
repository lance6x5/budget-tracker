import { useId, useMemo, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { CategorySelect } from './bits.jsx';
import { recentCategories } from '../lib/budget.js';
import { categorize } from '../lib/rules.js';
import { today, isISODate } from '../lib/dates.js';
import { toInputString, minorDigits, formatMoney } from '../lib/money.js';
import { parseTypedAmount } from '../lib/ui.js';
import { newId } from '../lib/id.js';

/** Fast add / edit transaction form, built for thumbs: amount first, recent categories as chips. */
export default function TransactionDialog({ budget, tx, onSave, onDelete, onClose }) {
  const editing = Boolean(tx);
  const digits = minorDigits(budget.currency);
  const [direction, setDirection] = useState(tx ? (tx.amount > 0 ? 'in' : 'out') : 'out');
  const [amount, setAmount] = useState(tx ? toInputString(tx.amount, digits) : '');
  const [categoryId, setCategoryId] = useState(tx?.categoryId || null);
  const [description, setDescription] = useState(tx?.description || '');
  const [note, setNote] = useState(tx?.note || '');
  const [date, setDate] = useState(tx?.date || today());
  const [error, setError] = useState('');
  const [touchedCat, setTouchedCat] = useState(Boolean(tx));
  const amountRef = useRef(null);
  const ids = { amount: useId(), cat: useId(), desc: useId(), note: useId(), date: useId() };

  const recent = useMemo(() => recentCategories(budget, 6), [budget]);
  const byId = useMemo(() => new Map(budget.categories.map((c) => [c.id, c])), [budget]);
  const chips = recent.length ? recent : budget.categories.filter((c) => !c.archived).slice(0, 6).map((c) => c.id);
  const valid = useMemo(() => new Set(budget.categories.map((c) => c.id)), [budget]);

  function pickCategory(id) {
    setCategoryId(id);
    setTouchedCat(true);
    const c = byId.get(id);
    if (c && !editing) setDirection(c.kind === 'income' ? 'in' : 'out');
  }

  function onDescription(v) {
    setDescription(v);
    // Suggest a category from your rules while typing, until you pick one yourself.
    if (!touchedCat) {
      const guess = categorize({ description: v, amount: direction === 'in' ? 1 : -1 }, budget.rules, valid);
      if (guess) setCategoryId(guess);
    }
  }

  function submit(again) {
    const value = parseTypedAmount(amount, budget.currency);
    if (value === null || value === 0) {
      setError('Enter an amount greater than zero.');
      amountRef.current?.focus();
      return;
    }
    if (!isISODate(date)) {
      setError('Choose a valid date.');
      return;
    }
    const out = {
      id: tx?.id || newId('t'),
      date,
      amount: direction === 'in' ? value : -value,
      categoryId: categoryId || null,
      description: description.trim().slice(0, 200),
      note: note.trim().slice(0, 500),
      source: tx?.source || 'manual',
      createdAt: tx?.createdAt || new Date().toISOString()
    };
    onSave(out, again);
    if (again) {
      setAmount('');
      setDescription('');
      setNote('');
      setError('');
      setTouchedCat(false);
      amountRef.current?.focus();
    }
  }

  return (
    <Modal title={editing ? 'Edit transaction' : 'Add a transaction'} onClose={onClose}>
      <form
        className="stack tx-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(false);
        }}
      >
        <fieldset className="segmented">
          <legend className="visually-hidden">Money in or out</legend>
          <label className={direction === 'out' ? 'on' : ''}>
            <input type="radio" name="dir" value="out" checked={direction === 'out'} onChange={() => setDirection('out')} />
            Money out
          </label>
          <label className={direction === 'in' ? 'on' : ''}>
            <input type="radio" name="dir" value="in" checked={direction === 'in'} onChange={() => setDirection('in')} />
            Money in
          </label>
        </fieldset>

        <label htmlFor={ids.amount}>Amount ({budget.currency})</label>
        <input
          id={ids.amount}
          ref={amountRef}
          className="amount-input"
          inputMode="decimal"
          autoComplete="off"
          placeholder={formatMoney(0, budget.currency).replace(/[^\d.,]/g, '') || '0'}
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setError('');
          }}
          autoFocus
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${ids.amount}-err` : undefined}
        />
        {error && (
          <p id={`${ids.amount}-err`} className="field-error" role="alert">
            {error}
          </p>
        )}

        <div>
          <span className="label" id={`${ids.cat}-chips`}>
            Category
          </span>
          <div className="chips" role="group" aria-labelledby={`${ids.cat}-chips`}>
            {chips.map((id) => (
              <button key={id} type="button" className={`chip${categoryId === id ? ' on' : ''}`} aria-pressed={categoryId === id} onClick={() => pickCategory(id)}>
                {byId.get(id)?.name}
              </button>
            ))}
          </div>
          <label htmlFor={ids.cat} className="visually-hidden">
            All categories
          </label>
          <CategorySelect id={ids.cat} budget={budget} value={categoryId} onChange={pickCategory} />
        </div>

        <label htmlFor={ids.desc}>Payee or description</label>
        <input id={ids.desc} value={description} onChange={(e) => onDescription(e.target.value)} maxLength={200} autoComplete="off" />

        <div className="grid-2">
          <div className="stack tight">
            <label htmlFor={ids.date}>Date</label>
            <input id={ids.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="stack tight">
            <label htmlFor={ids.note}>Note (optional)</label>
            <input id={ids.note} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoComplete="off" />
          </div>
        </div>

        <div className="actions wrap">
          {onDelete && (
            <button type="button" className="btn danger ghost" onClick={onDelete}>
              Delete
            </button>
          )}
          <span className="spacer" />
          {!editing && (
            <button type="button" className="btn" onClick={() => submit(true)}>
              Save &amp; add another
            </button>
          )}
          <button type="submit" className="btn primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
