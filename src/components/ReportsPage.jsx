import { useId, useMemo, useState } from 'react';
import { MonthPicker, PageHead } from './bits.jsx';
import { DonutChart, MonthBars, BarList } from './charts.jsx';
import { spendingByCategory, donutSlices, monthlyTotals, topMerchants } from '../lib/reports.js';
import { addMonthKey, formatMonth } from '../lib/dates.js';
import { formatMoney } from '../lib/money.js';

const RANGES = [
  [1, 'This month'],
  [3, 'Last 3 months'],
  [6, 'Last 6 months'],
  [12, 'Last 12 months']
];

export default function ReportsPage({ budget, month, setMonth }) {
  const [span, setSpan] = useState(1);
  const rangeId = useId();
  const from = addMonthKey(month, -(span - 1));
  const cur = budget.currency;
  const label = span === 1 ? formatMonth(month) : `${formatMonth(from)} – ${formatMonth(month)}`;

  const byCat = useMemo(() => spendingByCategory(budget, from, month), [budget, from, month]);
  const donut = useMemo(() => donutSlices(byCat), [byCat]);
  const bars = useMemo(() => monthlyTotals(budget, addMonthKey(month, -(Math.max(span, 6) - 1)), month), [budget, month, span]);
  const merchants = useMemo(() => topMerchants(budget, from, month, 8), [budget, from, month]);

  return (
    <section aria-labelledby="page-title">
      <PageHead title={<span id="page-title">Reports</span>}>
        <MonthPicker month={month} setMonth={setMonth} label="Up to month" />
        <label htmlFor={rangeId} className="visually-hidden">
          Range
        </label>
        <select id={rangeId} value={span} onChange={(e) => setSpan(Number(e.target.value))}>
          {RANGES.map(([n, l]) => (
            <option key={n} value={n}>
              {l}
            </option>
          ))}
        </select>
      </PageHead>

      <div className="card">
        <h2>Spending by category</h2>
        <p className="muted small">{label}. Refunds are subtracted; income categories are left out.</p>
        {donut.total > 0 ? (
          <DonutChart slices={donut.slices} total={donut.total} currency={cur} title={`Spending by category, ${label}`} />
        ) : (
          <p className="muted">No spending in this period yet.</p>
        )}
      </div>

      <div className="card">
        <h2>Month over month</h2>
        <p className="muted small">Spending and income for the {bars.length} months up to {formatMonth(month)}.</p>
        <MonthBars rows={bars} currency={cur} title="Spending and income by month" />
      </div>

      <div className="card">
        <h2>Top merchants</h2>
        <p className="muted small">
          {label}. Grouped by the first words of the description. Total out: {formatMoney(merchants.reduce((n, m) => n + m.amount, 0), cur)} in the top {merchants.length}.
        </p>
        {merchants.length ? <BarList items={merchants} currency={cur} label={`Top merchants, ${label}`} /> : <p className="muted">No spending in this period yet.</p>}
      </div>
    </section>
  );
}
