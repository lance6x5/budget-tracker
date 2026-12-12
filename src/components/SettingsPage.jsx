import { useId, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog.jsx';
import { PageHead, CategorySelect } from './bits.jsx';
import { makeBudget, makeCategory } from '../lib/budget.js';
import { makeDemoBudget } from '../lib/demo.js';
import { CURRENCIES, minorDigits, isValidCurrency, toInputString } from '../lib/money.js';
import { RULE_OPS, ruleError, applyRulesToUncategorized } from '../lib/rules.js';
import { makeBackup, readBackup, mergeStates, transactionsCSV } from '../lib/backup.js';
import { passcodeProblem, MIN_PASSCODE, DEFAULT_ITERATIONS } from '../lib/vault.js';
import { download, readFileText, slug, parseTypedAmount } from '../lib/ui.js';
import { today } from '../lib/dates.js';
import { newId } from '../lib/id.js';
import { Icon } from './ornaments.jsx';

export default function SettingsPage(props) {
  const [confirm, setConfirm] = useState(null);
  const ask = (c) => setConfirm(c);
  return (
    <section aria-labelledby="page-title">
      <PageHead title={<span id="page-title">Settings</span>} />
      <nav className="toc" aria-label="Settings sections">
        <a href="#/settings" onClick={jump('set-budgets')}>Budgets</a>
        <a href="#/settings" onClick={jump('set-categories')}>Categories</a>
        <a href="#/settings" onClick={jump('set-rules')}>Rules</a>
        <a href="#/settings" onClick={jump('set-data')}>Your data</a>
        <a href="#/settings" onClick={jump('set-lock')}>Passcode lock</a>
        <a href="#/settings" onClick={jump('set-privacy')}>Privacy</a>
      </nav>
      <Budgets {...props} ask={ask} />
      <Categories {...props} ask={ask} />
      <Rules {...props} ask={ask} />
      <DataTools {...props} ask={ask} />
      <Lock {...props} ask={ask} />
      <Privacy />
      {confirm && <ConfirmDialog {...confirm} onClose={() => setConfirm(null)} />}
    </section>
  );
}

function jump(id) {
  return (e) => {
    e.preventDefault();
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.querySelector('h2')?.focus();
  };
}

function Section({ id, title, children }) {
  return (
    <section id={id} className="card settings-section" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- budgets
function Budgets({ state, budget, setState, updateBudget, notify, ask }) {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(budget.currency);
  const ids = { name: useId(), cur: useId(), rename: useId(), start: useId(), bcur: useId() };
  const canChangeCurrency = (code) => budget.transactions.length === 0 || minorDigits(code) === minorDigits(budget.currency);

  function add(e) {
    e.preventDefault();
    if (!name.trim() || !isValidCurrency(currency)) return;
    const b = makeBudget({ name: name.trim(), currency: currency.toUpperCase() });
    setState((s) => ({ ...s, budgets: [...s.budgets, b], activeBudgetId: b.id }));
    setName('');
    notify(`Created and switched to “${b.name}”.`);
  }

  return (
    <Section id="set-budgets" title="Budgets">
      <p className="muted small">Each budget has one currency. Use separate budgets for different currencies or households.</p>
      <ul className="plain-list">
        {state.budgets.map((b) => (
          <li key={b.id} className="row">
            <span>
              <strong>{b.name}</strong> <span className="muted">· {b.currency} · {b.transactions.length} transactions</span>
              {b.id === budget.id && <span className="badge">Active</span>}
            </span>
            <span className="actions">
              {b.id !== budget.id && (
                <button type="button" className="btn small" onClick={() => setState((s) => ({ ...s, activeBudgetId: b.id }))}>
                  Switch to
                </button>
              )}
              {state.budgets.length > 1 && (
                <button
                  type="button"
                  className="btn small ghost danger"
                  onClick={() =>
                    ask({
                      title: `Delete “${b.name}”?`,
                      message: `This deletes the budget and its ${b.transactions.length} transactions, bills and rules from this device.`,
                      confirmLabel: 'Delete budget',
                      danger: true,
                      requireText: 'DELETE',
                      onConfirm: () =>
                        setState((s) => {
                          const budgets = s.budgets.filter((x) => x.id !== b.id);
                          return { ...s, budgets, activeBudgetId: s.activeBudgetId === b.id ? budgets[0].id : s.activeBudgetId };
                        })
                    })
                  }
                >
                  Delete
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>

      <h3>Active budget</h3>
      <div className="grid-3">
        <div className="stack tight">
          <label htmlFor={ids.rename}>Name</label>
          <input id={ids.rename} value={budget.name} maxLength={60} onChange={(e) => updateBudget((b) => ({ ...b, name: e.target.value }))} />
        </div>
        <div className="stack tight">
          <label htmlFor={ids.bcur}>Currency</label>
          <select
            id={ids.bcur}
            value={budget.currency}
            onChange={(e) => {
              const code = e.target.value;
              if (!canChangeCurrency(code)) {
                notify(`Can't switch to ${code}: it uses a different number of decimals. Create a new budget instead.`);
                return;
              }
              updateBudget((b) => ({ ...b, currency: code }));
            }}
          >
            {[...new Set([budget.currency, ...CURRENCIES])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="stack tight">
          <label htmlFor={ids.start}>Budget starts (rollover counts from)</label>
          <input
            id={ids.start}
            type="month"
            value={budget.startMonth}
            onChange={(e) => e.target.value && updateBudget((b) => ({ ...b, startMonth: e.target.value }))}
          />
        </div>
      </div>

      <h3>New budget</h3>
      <form className="grid-3 align-end" onSubmit={add}>
        <div className="stack tight">
          <label htmlFor={ids.name}>Name</label>
          <input id={ids.name} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Holiday in Japan" />
        </div>
        <div className="stack tight">
          <label htmlFor={ids.cur}>Currency code</label>
          <input id={ids.cur} list={`${ids.cur}-list`} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))} maxLength={3} />
          <datalist id={`${ids.cur}-list`}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="actions">
          <button type="submit" className="btn primary" disabled={!name.trim() || !isValidCurrency(currency)}>
            Create budget
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const d = makeDemoBudget({ currency: budget.currency });
              setState((s) => ({ ...s, budgets: [...s.budgets, d], activeBudgetId: d.id }));
              notify('Demo budget added and selected.');
            }}
          >
            Add demo budget
          </button>
        </div>
      </form>
    </Section>
  );
}

// ---------------------------------------------------------------- categories
function Categories({ budget, updateBudget, ask }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('expense');
  const ids = { name: useId(), kind: useId() };
  const digits = minorDigits(budget.currency);
  const used = new Set(budget.transactions.map((t) => t.categoryId));

  const patch = (id, p) => updateBudget((b) => ({ ...b, categories: b.categories.map((c) => (c.id === id ? { ...c, ...p } : c)) }));
  const move = (i, d) =>
    updateBudget((b) => {
      const list = [...b.categories];
      const j = i + d;
      if (j < 0 || j >= list.length) return b;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...b, categories: list };
    });

  return (
    <Section id="set-categories" title="Categories (envelopes)">
      <p className="muted small">
        The default monthly plan applies from the budget start month unless you change a month on the Budget page. Rollover carries what's
        left (or overspent) into the next month.
      </p>
      <div className="table-wrap">
        <table className="table cats">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Monthly plan</th>
              <th scope="col">Rollover</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {budget.categories.map((c, i) => (
              <tr key={c.id} className={c.archived ? 'skipped' : ''}>
                <td>
                  <input aria-label="Category name" value={c.name} maxLength={60} onChange={(e) => patch(c.id, { name: e.target.value })} />
                </td>
                <td>
                  <select aria-label={`Type of ${c.name}`} value={c.kind} onChange={(e) => patch(c.id, { kind: e.target.value })}>
                    <option value="expense">Spending</option>
                    <option value="income">Income</option>
                  </select>
                </td>
                <td>
                  {c.kind === 'income' ? (
                    <span className="muted small">n/a</span>
                  ) : (
                    <PlanInput
                      key={`${c.id}-${c.planned}`}
                      label={`Monthly plan for ${c.name}`}
                      value={c.planned}
                      digits={digits}
                      onCommit={(v) => patch(c.id, { planned: parseTypedAmount(v, budget.currency) || 0 })}
                    />
                  )}
                </td>
                <td>
                  {c.kind !== 'income' && (
                    <input type="checkbox" aria-label={`Rollover for ${c.name}`} checked={c.rollover} onChange={(e) => patch(c.id, { rollover: e.target.checked })} />
                  )}
                </td>
                <td className="row-actions">
                  <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`}>
                    <Icon name="arrow-up" size={18} />
                  </button>
                  <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === budget.categories.length - 1} aria-label={`Move ${c.name} down`}>
                    <Icon name="arrow-down" size={18} />
                  </button>
                  <button type="button" className="btn small ghost" onClick={() => patch(c.id, { archived: !c.archived })}>
                    {c.archived ? 'Restore' : 'Archive'}
                  </button>
                  <button
                    type="button"
                    className="btn small ghost danger"
                    aria-label={`Delete ${c.name}`}
                    onClick={() =>
                      ask({
                        title: `Delete “${c.name}”?`,
                        message: used.has(c.id)
                          ? 'Transactions in this category will become uncategorised, and rules for it will be removed. Archive it instead to keep history.'
                          : 'Rules for this category will be removed.',
                        confirmLabel: 'Delete category',
                        danger: true,
                        onConfirm: () =>
                          updateBudget((b) => ({
                            ...b,
                            categories: b.categories.filter((x) => x.id !== c.id),
                            rules: b.rules.filter((r) => r.categoryId !== c.id),
                            transactions: b.transactions.map((t) => (t.categoryId === c.id ? { ...t, categoryId: null } : t)),
                            bills: b.bills.map((x) => (x.categoryId === c.id ? { ...x, categoryId: null } : x))
                          }))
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
      <form
        className="grid-3 align-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          updateBudget((b) => ({ ...b, categories: [...b.categories, makeCategory(name.trim(), kind)] }));
          setName('');
        }}
      >
        <div className="stack tight">
          <label htmlFor={ids.name}>New category</label>
          <input id={ids.name} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Pets" />
        </div>
        <div className="stack tight">
          <label htmlFor={ids.kind}>Type</label>
          <select id={ids.kind} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="expense">Spending</option>
            <option value="income">Income</option>
          </select>
        </div>
        <div className="actions">
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            Add category
          </button>
        </div>
      </form>
    </Section>
  );
}

/** Amount box that commits on blur/Enter (so typing "12," doesn't get reformatted mid-edit). */
function PlanInput({ value, digits, onCommit, label }) {
  const [v, setV] = useState(value ? toInputString(value, digits) : '');
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className="num-input"
      value={v}
      placeholder="0"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => onCommit(v)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

// ---------------------------------------------------------------- rules
function Rules({ budget, updateBudget, notify, ask }) {
  const blank = { op: 'contains', pattern: '', categoryId: null, direction: 'any' };
  const [draft, setDraft] = useState(blank);
  const [error, setError] = useState('');
  const ids = { op: useId(), pat: useId(), cat: useId(), dir: useId() };
  const names = new Map(budget.categories.map((c) => [c.id, c.name]));
  const move = (i, d) =>
    updateBudget((b) => {
      const list = [...b.rules];
      const j = i + d;
      if (j < 0 || j >= list.length) return b;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...b, rules: list };
    });

  function add(e) {
    e.preventDefault();
    const err = ruleError(draft);
    if (err) return setError(err);
    const rule = { ...draft, id: draft.id || newId('r'), pattern: draft.pattern.trim() };
    updateBudget((b) => ({ ...b, rules: draft.id ? b.rules.map((r) => (r.id === draft.id ? rule : r)) : [...b.rules, rule] }));
    setDraft(blank);
    setError('');
  }

  function applyNow() {
    const { list, changed } = applyRulesToUncategorized(budget.transactions, budget.rules, new Set(budget.categories.map((c) => c.id)));
    if (changed) updateBudget((b) => ({ ...b, transactions: list }));
    notify(changed ? `Categorised ${changed} transaction${changed === 1 ? '' : 's'}.` : 'No uncategorised transactions matched.');
  }

  return (
    <Section id="set-rules" title="Auto-categorise rules">
      <p className="muted small">
        Rules fill in the category for imported and new transactions, checked from top to bottom; the first match wins. Matching ignores
        upper/lower case.
      </p>
      {budget.rules.length === 0 ? (
        <p className="muted">No rules yet. Tip: categorise a transaction and Coinkeep will offer to make a rule.</p>
      ) : (
        <ol className="plain-list rules">
          {budget.rules.map((r, i) => (
            <li key={r.id} className="row">
              <span>
                Description {RULE_OPS[r.op]} “<strong>{r.pattern}</strong>”{r.direction === 'in' ? ' (money in)' : r.direction === 'out' ? ' (money out)' : ''} →{' '}
                <strong>{names.get(r.categoryId) || 'deleted category'}</strong>
              </span>
              <span className="actions">
                <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move rule up">
                  <Icon name="arrow-up" size={18} />
                </button>
                <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === budget.rules.length - 1} aria-label="Move rule down">
                  <Icon name="arrow-down" size={18} />
                </button>
                <button type="button" className="btn small" onClick={() => setDraft(r)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn small ghost danger"
                  onClick={() => ask({ title: 'Delete this rule?', message: `“${r.pattern}” → ${names.get(r.categoryId) || '?'}`, confirmLabel: 'Delete rule', danger: true, onConfirm: () => updateBudget((b) => ({ ...b, rules: b.rules.filter((x) => x.id !== r.id) })) })}
                >
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <form className="rule-form" onSubmit={add}>
        <h3>{draft.id ? 'Edit rule' : 'New rule'}</h3>
        <div className="grid-4 align-end">
          <div className="stack tight">
            <label htmlFor={ids.op}>Description</label>
            <select id={ids.op} value={draft.op} onChange={(e) => setDraft((d) => ({ ...d, op: e.target.value }))}>
              {Object.entries(RULE_OPS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="stack tight">
            <label htmlFor={ids.pat}>Text</label>
            <input id={ids.pat} value={draft.pattern} onChange={(e) => setDraft((d) => ({ ...d, pattern: e.target.value }))} maxLength={200} placeholder="e.g. NETFLIX" />
          </div>
          <div className="stack tight">
            <label htmlFor={ids.cat}>Category</label>
            <CategorySelect id={ids.cat} budget={budget} value={draft.categoryId} onChange={(v) => setDraft((d) => ({ ...d, categoryId: v }))} noneLabel="Choose…" />
          </div>
          <div className="stack tight">
            <label htmlFor={ids.dir}>Applies to</label>
            <select id={ids.dir} value={draft.direction || 'any'} onChange={(e) => setDraft((d) => ({ ...d, direction: e.target.value }))}>
              <option value="any">Money in or out</option>
              <option value="out">Money out only</option>
              <option value="in">Money in only</option>
            </select>
          </div>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions wrap">
          {draft.id && (
            <button type="button" className="btn" onClick={() => setDraft(blank)}>
              Cancel edit
            </button>
          )}
          <button type="submit" className="btn primary">
            {draft.id ? 'Save rule' : 'Add rule'}
          </button>
          {budget.rules.length > 0 && (
            <button type="button" className="btn" onClick={applyNow}>
              Apply rules to uncategorised now
            </button>
          )}
        </div>
      </form>
    </Section>
  );
}

// ---------------------------------------------------------------- data
function DataTools({ state, budget, replaceState, resetAll, notify, ask, lockOn }) {
  const fileRef = useRef(null);
  const stamp = today();

  async function onImport(file) {
    if (!file) return;
    try {
      const incoming = readBackup(await readFileText(file));
      const n = incoming.budgets.reduce((k, b) => k + b.transactions.length, 0);
      ask({
        title: 'Import backup',
        message: `The backup has ${incoming.budgets.length} budget(s) and ${n} transactions. Merge adds anything you don't already have; Replace deletes what's here first.`,
        confirmLabel: 'Merge into my data',
        onConfirm: () => {
          replaceState(mergeStates(state, incoming));
          notify('Backup merged.');
        },
        extra: {
          label: 'Replace everything',
          onClick: () => {
            replaceState(incoming);
            notify('Backup restored.');
          }
        }
      });
    } catch (e) {
      notify(e.message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <Section id="set-data" title="Your data">
      <p className="muted small">Everything is stored only in this browser. Export a backup regularly, and before clearing browser data.</p>
      <div className="actions wrap">
        <button type="button" className="btn primary" onClick={() => download(`coinkeep-backup-${stamp}.json`, JSON.stringify(makeBackup(state), null, 2))}>
          Export backup (JSON)
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Import backup…
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
        <button type="button" className="btn" onClick={() => download(`coinkeep-${slug(budget.name)}-${stamp}.csv`, transactionsCSV(budget, ','), 'text/csv')}>
          Export transactions (CSV)
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => download(`coinkeep-${slug(budget.name)}-${stamp}.tsv`, '﻿' + transactionsCSV(budget, '\t'), 'text/tab-separated-values')}
        >
          Export for Excel (TSV)
        </button>
      </div>
      {lockOn && <p className="small warn-text">Backups and CSV exports are <strong>not encrypted</strong>. Keep them somewhere safe.</p>}
      <h3>Reset</h3>
      <button
        type="button"
        className="btn danger"
        onClick={() =>
          ask({
            title: 'Reset all data?',
            message: 'This permanently deletes every budget, transaction, bill, rule and the passcode lock from this browser. Export a backup first if you might want it back.',
            confirmLabel: 'Delete everything',
            danger: true,
            requireText: 'RESET',
            onConfirm: resetAll
          })
        }
      >
        Reset all data…
      </button>
    </Section>
  );
}

// ---------------------------------------------------------------- lock
function Lock({ state, setState, lockOn, enableLock, disableLock, lockNow, notify, ask }) {
  const [mode, setMode] = useState(null); // null | 'enable' | 'change'
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ids = { p1: useId(), p2: useId(), auto: useId() };

  async function submit(e) {
    e.preventDefault();
    const p = passcodeProblem(pass, pass2);
    if (p) return setError(p);
    if (!ack) return setError('Please confirm you understand that a forgotten passcode cannot be recovered.');
    setBusy(true);
    try {
      await enableLock(pass);
      notify(mode === 'change' ? 'Passcode changed.' : 'Passcode lock is on. Your data is now encrypted on this device.');
      setMode(null);
      setPass('');
      setPass2('');
      setAck(false);
      setError('');
    } catch (err) {
      setError(err?.message || 'Could not turn on the lock.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section id="set-lock" title="Passcode lock">
      <p>
        Optional device-level protection. With the lock on, Coinkeep encrypts your saved data with a key made from your passcode (PBKDF2 with{' '}
        {DEFAULT_ITERATIONS.toLocaleString()} iterations, then AES-GCM 256-bit, via your browser's Web Crypto). Someone who opens this browser
        can't read your budget without the passcode.
      </p>
      <p className="warn-box">
        <strong>If you forget the passcode, your data can't be recovered</strong>, by you or anyone else. The only way back is an unencrypted
        backup you exported earlier. Export one now and keep it safe.
      </p>
      <p className="muted small">
        It does not protect against malware on your device or someone using the app while it's unlocked. Backups and CSV exports are not
        encrypted.
      </p>
      <p>
        Status: <strong>{lockOn ? 'On (encrypted)' : 'Off'}</strong>
      </p>
      {lockOn && (
        <div className="stack">
          <div className="grid-3 align-end">
            <div className="stack tight">
              <label htmlFor={ids.auto}>Lock automatically after</label>
              <select
                id={ids.auto}
                value={state.settings.autoLockMinutes}
                onChange={(e) => setState((s) => ({ ...s, settings: { ...s.settings, autoLockMinutes: Number(e.target.value) } }))}
              >
                {[1, 5, 10, 15, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} minute{n === 1 ? '' : 's'} without activity
                  </option>
                ))}
                <option value={0}>Never (lock manually)</option>
              </select>
            </div>
          </div>
          <div className="actions wrap">
            <button type="button" className="btn" onClick={lockNow}>
              Lock now
            </button>
            <button type="button" className="btn" onClick={() => setMode('change')}>
              Change passcode
            </button>
            <button
              type="button"
              className="btn danger ghost"
              onClick={() =>
                ask({
                  title: 'Turn off the passcode lock?',
                  message: 'Your data will be saved unencrypted in this browser again.',
                  confirmLabel: 'Turn off lock',
                  danger: true,
                  onConfirm: async () => {
                    await disableLock();
                    notify('Passcode lock is off.');
                  }
                })
              }
            >
              Turn off lock
            </button>
          </div>
        </div>
      )}
      {!lockOn && !mode && (
        <button type="button" className="btn primary" onClick={() => setMode('enable')}>
          Set a passcode…
        </button>
      )}
      {mode && (
        <form className="stack lock-form" onSubmit={submit}>
          <h3>{mode === 'change' ? 'Choose a new passcode' : 'Set a passcode'}</h3>
          <label htmlFor={ids.p1}>Passcode (at least {MIN_PASSCODE} characters; a phrase is best)</label>
          <input id={ids.p1} type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          <label htmlFor={ids.p2}>Type it again</label>
          <input id={ids.p2} type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
          <label className="check">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I understand that if I forget this passcode my data
            can't be recovered, except from an unencrypted backup.
          </label>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={() => setMode(null)}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? 'Encrypting…' : mode === 'change' ? 'Change passcode' : 'Turn on lock'}
            </button>
          </div>
        </form>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- privacy
function Privacy() {
  return (
    <Section id="set-privacy" title="Privacy">
      <ul>
        <li>No account, no bank login, no subscription, no ads.</li>
        <li>Your budgets, transactions, bills and rules are stored only in this browser (IndexedDB). Imported CSV files are read on your device and never uploaded.</li>
        <li>
          The only outside request is an anonymous page-load count (once per browser session) to the open-source{' '}
          <a href="https://github.com/JasonLovesDoggo/abacus" target="_blank" rel="noopener noreferrer">
            Abacus
          </a>{' '}
          counter. It carries no financial data and is skipped when Do Not Track or Global Privacy Control is on.
        </li>
        <li>A strict Content Security Policy blocks connections to any other site.</li>
      </ul>
    </Section>
  );
}

