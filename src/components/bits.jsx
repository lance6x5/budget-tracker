// Small shared UI pieces.
import { addMonthKey, formatMonth } from '../lib/dates.js';
import { formatMoney, formatMoneyParts } from '../lib/money.js';
import { Icon } from './ornaments.jsx';

/** "‹ November 2026 ›" month switcher. */
export function MonthPicker({ month, setMonth, label = 'Month' }) {
  return (
    <div className="month-picker" role="group" aria-label={label}>
      <button type="button" className="icon-btn" onClick={() => setMonth(addMonthKey(month, -1))} aria-label="Previous month">
        <Icon name="chevron-left" />
      </button>
      <input
        type="month"
        value={month}
        onChange={(e) => e.target.value && setMonth(e.target.value)}
        aria-label={`${label}: ${formatMonth(month)}`}
      />
      <button type="button" className="icon-btn" onClick={() => setMonth(addMonthKey(month, 1))} aria-label="Next month">
        <Icon name="chevron-right" />
      </button>
    </div>
  );
}

/** A signed amount: money in is shown with "+", money out with "−" and never by colour alone. */
export function Amount({ value, currency, className = '' }) {
  const cls = value > 0 ? 'amt in' : value < 0 ? 'amt out' : 'amt';
  return <span className={`${cls} ${className}`}>{formatMoney(value, currency, undefined, { signDisplay: 'exceptZero' })}</span>;
}

export function Money({ value, currency }) {
  return <>{formatMoney(value, currency)}</>;
}

/** Category <select>, grouped into spending and income; archived categories hidden unless selected. */
export function CategorySelect({ budget, value, onChange, id, includeNone = true, noneLabel = 'Uncategorised', className, ...rest }) {
  const visible = budget.categories.filter((c) => !c.archived || c.id === value);
  const spend = visible.filter((c) => c.kind !== 'income');
  const income = visible.filter((c) => c.kind === 'income');
  return (
    <select id={id} value={value || ''} onChange={(e) => onChange(e.target.value || null)} className={className} {...rest}>
      {includeNone && <option value="">{noneLabel}</option>}
      {spend.length > 0 && (
        <optgroup label="Spending">
          {spend.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
      {income.length > 0 && (
        <optgroup label="Income">
          {income.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

export function PageHead({ title, children }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      {children && <div className="page-tools">{children}</div>}
    </div>
  );
}

/**
 * An amount set like a banknote's serial number: the currency sign and the cents are
 * set smaller beside the whole units. Reads as one plain amount to screen readers.
 */
export function SerialAmount({ value, currency, className = '', signDisplay = 'auto' }) {
  const parts = formatMoneyParts(value, currency, undefined, { signDisplay });
  const text = parts.map((p) => p.value).join('');
  return (
    <span className={`serial ${className}`}>
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true">
        {parts.map((p, i) =>
          p.type === 'currency' ? (
            <span key={i} className="serial-cur">
              {p.value}
            </span>
          ) : p.type === 'decimal' || p.type === 'fraction' ? (
            <span key={i} className="serial-frac">
              {p.value}
            </span>
          ) : (
            p.value
          )
        )}
      </span>
    </span>
  );
}
