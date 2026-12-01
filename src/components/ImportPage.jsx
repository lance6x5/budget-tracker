import { useId, useMemo, useRef, useState } from 'react';
import { PageHead, Amount, CategorySelect } from './bits.jsx';
import { parseCSV } from '../lib/csv.js';
import { guessMapping, applyMapping, mappingProblems, headerSignature, AMOUNT_MODES, SIGN_CONVENTIONS } from '../lib/importer.js';
import { findDuplicates } from '../lib/dedupe.js';
import { categorize } from '../lib/rules.js';
import { minorDigits, formatMoney } from '../lib/money.js';
import { formatDate } from '../lib/dates.js';
import { readFileText } from '../lib/ui.js';
import { newId } from '../lib/id.js';

const MAX_BYTES = 10 * 1024 * 1024;
const STATUS_LABEL = { new: 'New', exact: 'Duplicate', possible: 'Possible duplicate' };

/** Bank CSV import in three steps: choose a file, map columns, review and import. */
export default function ImportPage({ budget, updateBudget, notify }) {
  const [step, setStep] = useState('choose'); // choose | map | review | done
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [mapping, setMapping] = useState(null);
  const [usedProfile, setUsedProfile] = useState(false);
  const [remember, setRemember] = useState(true);
  const [review, setReview] = useState([]); // [{...item, status, include, categoryId}]
  const [errors, setErrors] = useState([]);
  const [paste, setPaste] = useState('');
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);
  const ids = { file: useId(), paste: useId() };
  const digits = minorDigits(budget.currency);
  const cur = budget.currency;

  function load(text, name) {
    setProblem('');
    const parsed = parseCSV(text);
    if (parsed.length < 1 || parsed[0].length < 2) {
      setProblem('That does not look like a CSV file with columns. Check the file and try again.');
      return;
    }
    const guess = guessMapping(parsed);
    const sig = headerSignature(parsed[0]);
    const saved = guess.mapping.hasHeader ? budget.importProfiles?.[sig] : null;
    setRows(parsed);
    setHeaders(guess.headers);
    setMapping(saved ? { ...guess.mapping, ...saved } : guess.mapping);
    setUsedProfile(Boolean(saved));
    setFileName(name);
    setStep('map');
  }

  async function onFile(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setProblem('That file is larger than 10 MB. Export a shorter date range from your bank.');
      return;
    }
    try {
      load(await readFileText(file), file.name);
    } catch {
      setProblem('Could not read that file.');
    }
  }

  const preview = useMemo(() => (mapping ? applyMapping(rows, mapping, { digits }) : { items: [], errors: [] }), [rows, mapping, digits]);
  const problems = mapping ? mappingProblems(mapping) : [];

  function toReview() {
    const { items, errors: errs } = preview;
    const status = findDuplicates(budget.transactions, items);
    const valid = new Set(budget.categories.map((c) => c.id));
    setReview(
      items.map((it, i) => ({
        ...it,
        key: i,
        status: status[i],
        include: status[i] === 'new',
        categoryId: categorize(it, budget.rules, valid)
      }))
    );
    setErrors(errs);
    setStep('review');
  }

  function doImport() {
    const chosen = review.filter((r) => r.include);
    const now = new Date().toISOString();
    const txs = chosen.map((r) => ({
      id: newId('t'),
      date: r.date,
      amount: r.amount,
      categoryId: r.categoryId || null,
      description: r.description,
      note: '',
      source: 'import',
      createdAt: now
    }));
    const sig = headerSignature(rows[0]);
    updateBudget((b) => ({
      ...b,
      transactions: [...b.transactions, ...txs],
      importProfiles: remember && mapping.hasHeader ? { ...b.importProfiles, [sig]: mapping } : b.importProfiles
    }));
    setResult({ count: txs.length, skipped: review.length - txs.length, uncategorised: txs.filter((t) => !t.categoryId).length });
    setStep('done');
    notify(`Imported ${txs.length} transaction${txs.length === 1 ? '' : 's'}.`);
  }

  function reset() {
    setStep('choose');
    setRows([]);
    setMapping(null);
    setReview([]);
    setPaste('');
    setResult(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setMapping((m) => ({ ...m, [k]: ['date', 'description', 'memo', 'amount', 'debit', 'credit', 'indicator'].includes(k) ? Number(v) : v }));
  };

  const colSelect = (key, label, optional = false) => (
    <label className="stack tight">
      <span>{label}</span>
      <select value={mapping[key]} onChange={set(key)}>
        <option value={-1}>{optional ? '(none)' : 'Choose a column…'}</option>
        {headers.map((h, i) => (
          <option key={i} value={i}>
            {h || `Column ${i + 1}`}
          </option>
        ))}
      </select>
    </label>
  );

  const counts = review.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }), {});
  const included = review.filter((r) => r.include).length;

  return (
    <section aria-labelledby="page-title">
      <PageHead title={<span id="page-title">Import a bank CSV</span>} />
      <ol className="steps" aria-label="Import steps">
        {['Choose file', 'Match columns', 'Review'].map((s, i) => {
          const idx = { choose: 0, map: 1, review: 2, done: 3 }[step];
          return (
            <li key={s} className={i === idx ? 'current' : i < idx ? 'done' : ''} aria-current={i === idx ? 'step' : undefined}>
              {s}
            </li>
          );
        })}
      </ol>

      {step === 'choose' && (
        <div className="card stack">
          <p>
            Download a CSV (or TSV) export from your bank or card's website, then choose it here. The file is read in this browser
            only; it is never uploaded.
          </p>
          <label htmlFor={ids.file} className="btn primary file-btn">
            Choose a CSV file…
          </label>
          <input id={ids.file} ref={fileRef} className="visually-hidden" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" onChange={(e) => onFile(e.target.files?.[0])} />
          <details>
            <summary>Or paste CSV text</summary>
            <label htmlFor={ids.paste} className="visually-hidden">
              CSV text
            </label>
            <textarea id={ids.paste} rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Date,Description,Amount\n2026-11-02,GREENLEAF MARKET,-42.10'} />
            <button type="button" className="btn" disabled={!paste.trim()} onClick={() => load(paste, 'pasted text')}>
              Use pasted text
            </button>
          </details>
          {problem && (
            <p className="field-error" role="alert">
              {problem}
            </p>
          )}
        </div>
      )}

      {step === 'map' && mapping && (
        <div className="card stack">
          <p>
            <strong>{fileName}</strong>: {rows.length - (mapping.hasHeader ? 1 : 0)} rows.{' '}
            {usedProfile ? 'Using the column mapping you saved for files like this.' : 'Check the guessed columns below.'}
          </p>
          <label className="check">
            <input type="checkbox" checked={mapping.hasHeader} onChange={set('hasHeader')} /> First row is a header
          </label>
          <div className="grid-3">
            {colSelect('date', 'Date')}
            {colSelect('description', 'Description')}
            {colSelect('memo', 'Extra details (optional)', true)}
            <label className="stack tight">
              <span>Date format</span>
              <select value={mapping.dateOrder} onChange={set('dateOrder')}>
                <option value="auto">Automatic</option>
                <option value="MDY">Month first (MM/DD/YYYY)</option>
                <option value="DMY">Day first (DD/MM/YYYY)</option>
              </select>
            </label>
            <label className="stack tight">
              <span>Decimal separator</span>
              <select value={mapping.decimal} onChange={set('decimal')}>
                <option value=".">Point (1,234.56)</option>
                <option value=",">Comma (1.234,56)</option>
              </select>
            </label>
          </div>
          <fieldset className="stack tight">
            <legend>Amounts</legend>
            {Object.entries(AMOUNT_MODES).map(([k, label]) => (
              <label key={k} className="check">
                <input type="radio" name="amountMode" value={k} checked={mapping.amountMode === k} onChange={set('amountMode')} /> {label}
              </label>
            ))}
          </fieldset>
          <div className="grid-3">
            {mapping.amountMode === 'split' ? (
              <>
                {colSelect('debit', 'Debit / money out', true)}
                {colSelect('credit', 'Credit / money in', true)}
              </>
            ) : (
              colSelect('amount', 'Amount')
            )}
            {mapping.amountMode === 'indicator' && colSelect('indicator', 'Debit/credit type (DR/CR)')}
          </div>
          {mapping.amountMode !== 'split' && (
            <fieldset className="stack tight">
              <legend>Sign convention{mapping.amountMode === 'indicator' ? ' (used when the type column is blank)' : ''}</legend>
              {Object.entries(SIGN_CONVENTIONS).map(([k, label]) => (
                <label key={k} className="check">
                  <input type="radio" name="sign" value={k} checked={mapping.signConvention === k} onChange={set('signConvention')} /> {label}
                </label>
              ))}
            </fieldset>
          )}

          {problems.length > 0 ? (
            <ul className="field-error" role="alert">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <>
              <h2 className="h3">Preview</h2>
              <p className="small muted">
                Money out shows with “−”. If spending shows as “+”, switch the sign convention above. {preview.errors.length > 0 && `${preview.errors.length} row(s) can't be read and will be skipped.`}
              </p>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Description</th>
                      <th scope="col" className="num">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.items.slice(0, 6).map((it) => (
                      <tr key={it.row}>
                        <td>{formatDate(it.date)}</td>
                        <td>{it.description}</td>
                        <td className="num">
                          <Amount value={it.amount} currency={cur} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} disabled={!mapping.hasHeader} /> Remember this
            mapping for files with the same columns
          </label>
          <div className="actions">
            <button type="button" className="btn" onClick={reset}>
              Start over
            </button>
            <button type="button" className="btn primary" disabled={problems.length > 0 || preview.items.length === 0} onClick={toReview}>
              Next: review {preview.items.length} rows
            </button>
          </div>
        </div>
      )}

      {step === 'review' && (
        <div className="card stack">
          <p>
            {counts.new || 0} new, {counts.exact || 0} duplicate{counts.exact === 1 ? '' : 's'}, {counts.possible || 0} possible duplicate
            {counts.possible === 1 ? '' : 's'}. Duplicates are unticked; tick any you still want. Categories come from your rules and can be
            changed here.
          </p>
          {errors.length > 0 && (
            <details>
              <summary>{errors.length} row(s) skipped</summary>
              <ul className="small">
                {errors.slice(0, 50).map((e) => (
                  <li key={e.row}>
                    Line {e.row}: {e.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="actions wrap">
            <button type="button" className="btn small" onClick={() => setReview((r) => r.map((x) => ({ ...x, include: true })))}>
              Tick all
            </button>
            <button type="button" className="btn small" onClick={() => setReview((r) => r.map((x) => ({ ...x, include: x.status === 'new' })))}>
              Only new
            </button>
          </div>
          <div className="table-wrap">
            <table className="table review">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="visually-hidden">Import</span>
                  </th>
                  <th scope="col">Date</th>
                  <th scope="col">Description</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {review.map((r) => (
                  <tr key={r.key} className={r.include ? '' : 'skipped'}>
                    <td>
                      <input
                        type="checkbox"
                        checked={r.include}
                        onChange={(e) => setReview((list) => list.map((x) => (x.key === r.key ? { ...x, include: e.target.checked } : x)))}
                        aria-label={`Import ${r.description}, ${formatMoney(r.amount, cur)} on ${r.date}`}
                      />
                    </td>
                    <td>{formatDate(r.date)}</td>
                    <td>
                      {r.description}
                      {r.status !== 'new' && <span className={`badge ${r.status}`}>{STATUS_LABEL[r.status]}</span>}
                    </td>
                    <td>
                      <CategorySelect
                        budget={budget}
                        value={r.categoryId}
                        onChange={(id) => setReview((list) => list.map((x) => (x.key === r.key ? { ...x, categoryId: id } : x)))}
                        aria-label={`Category for ${r.description}`}
                      />
                    </td>
                    <td className="num">
                      <Amount value={r.amount} currency={cur} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setStep('map')}>
              Back
            </button>
            <button type="button" className="btn primary" disabled={included === 0} onClick={doImport}>
              Import {included} transaction{included === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      )}

      {step === 'done' && result && (
        <div className="card stack" role="status">
          <h2>Import complete</h2>
          <p>
            Added {result.count} transaction{result.count === 1 ? '' : 's'}
            {result.skipped ? `, skipped ${result.skipped}` : ''}.
            {result.uncategorised > 0 && ` ${result.uncategorised} still need a category.`}
          </p>
          <div className="actions wrap">
            <a className="btn primary" href={result.uncategorised ? '#/transactions?cat=none&all=1' : '#/transactions?all=1'}>
              {result.uncategorised ? 'Categorise them' : 'See transactions'}
            </a>
            <a className="btn" href="#/settings">
              Edit rules
            </a>
            <button type="button" className="btn" onClick={reset}>
              Import another file
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
