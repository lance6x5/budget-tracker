// Accessible SVG charts, drawn like banknote engraving: every series is filled with fine
// lines in its own ink (CSS variables --s1..--s8, --s0 for the neutral "Other") AND at its
// own angle, with a solid outline. Every chart also has a visible legend/table with values,
// so identity is never colour alone.
import { useId, useState } from 'react';
import { formatMoney } from '../lib/money.js';
import { formatMonth } from '../lib/dates.js';
import { niceScale } from '../lib/reports.js';

const slotVar = (slot) => `var(--s${slot || 0})`;

/** Hatch angle per colour slot; slot 0 ("Other", "Uncategorised") is cross-hatched. */
const HATCH = [45, 45, -45, 0, 90, 22.5, -67.5, 67.5, -22.5];

/** Engraving fills, one pattern per slot. Referenced as url(#<prefix>-s<slot>). */
function HatchDefs({ prefix, slots, size = 4 }) {
  return (
    <defs>
      {slots.map((slot) => (
        <pattern
          key={slot}
          id={`${prefix}-s${slot}`}
          patternUnits="userSpaceOnUse"
          width={size}
          height={size}
          patternTransform={`rotate(${HATCH[slot] ?? 45})`}
        >
          <rect width={size} height={size} className="hatch-ground" />
          <line x1={size / 2} y1="0" x2={size / 2} y2={size} style={{ stroke: slotVar(slot) }} strokeWidth={size * 0.42} />
          {!slot && <line x1="0" y1={size / 2} x2={size} y2={size / 2} style={{ stroke: slotVar(slot) }} strokeWidth={size * 0.3} />}
        </pattern>
      ))}
    </defs>
  );
}

const usePrefix = () => `h${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
const fillOf = (prefix, slot) => `url(#${prefix}-s${slot || 0})`;

/** Legend swatch drawn with the same engraving as its series. */
function Swatch({ prefix, slot }) {
  return (
    <svg className="swatch" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <rect x="0.75" y="0.75" width="12.5" height="12.5" fill={fillOf(prefix, slot)} style={{ stroke: slotVar(slot) }} strokeWidth="1.5" />
    </svg>
  );
}

function arcPath(cx, cy, r0, r1, a0, a1) {
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(r1, a0);
  const [x1, y1] = p(r1, a1);
  const [x2, y2] = p(r0, a1);
  const [x3, y3] = p(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${large} 0 ${x3} ${y3}Z`;
}

/** Donut of spending by category, with the hovered/focused slice shown in the centre and a value table beside it. */
export function DonutChart({ slices, total, currency, title }) {
  const [active, setActive] = useState(null);
  const prefix = usePrefix();
  const fm = (v) => formatMoney(v, currency);
  const pct = (v) => (total ? `${Math.round((v / total) * 1000) / 10}%` : '0%');
  const TAU = Math.PI * 2;
  const gap = slices.length > 1 ? 0.012 : 0; // small surface gap between slices
  let a = 0;
  const arcs = slices.map((s) => {
    const span = total ? (s.amount / total) * TAU : 0;
    const a0 = a + gap / 2;
    const a1 = a + Math.max(span - gap / 2, gap / 2 + 0.0001);
    a += span;
    return { ...s, d: span >= TAU - 0.0001 ? null : arcPath(100, 100, 58, 92, a0, a1) };
  });
  const shown = active != null ? slices.find((s) => s.id === active) : null;
  const summary = slices.map((s) => `${s.name} ${fm(s.amount)} (${pct(s.amount)})`).join('; ');

  return (
    <figure className="chart donut-wrap">
      <svg viewBox="0 0 200 200" className="donut" role="img" aria-label={`${title}. Total ${fm(total)}. ${summary}`}>
        <HatchDefs prefix={prefix} slots={[...new Set(slices.map((s) => s.slot || 0))]} />
        {arcs.map((s) =>
          s.d ? (
            <path
              key={s.id}
              d={s.d}
              fill={fillOf(prefix, s.slot)}
              style={{ stroke: slotVar(s.slot) }}
              className={active === s.id ? 'on' : ''}
              onMouseEnter={() => setActive(s.id)}
              onMouseLeave={() => setActive(null)}
            />
          ) : (
            <g key={s.id}>
              <circle cx="100" cy="100" r="75" fill="none" stroke={fillOf(prefix, s.slot)} strokeWidth="34" />
              <circle cx="100" cy="100" r="92" fill="none" style={{ stroke: slotVar(s.slot) }} strokeWidth="1.25" />
              <circle cx="100" cy="100" r="58" fill="none" style={{ stroke: slotVar(s.slot) }} strokeWidth="1.25" />
            </g>
          )
        )}
        <text x="100" y="94" textAnchor="middle" className="donut-label">
          {shown ? shown.name.slice(0, 18) : 'Total spent'}
        </text>
        <text x="100" y="116" textAnchor="middle" className="donut-value">
          {fm(shown ? shown.amount : total)}
        </text>
        {shown && (
          <text x="100" y="134" textAnchor="middle" className="donut-label">
            {pct(shown.amount)}
          </text>
        )}
      </svg>
      <table className="legend-table">
        <caption className="visually-hidden">{title}</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col" className="num">
              Spent
            </th>
            <th scope="col" className="num">
              Share
            </th>
          </tr>
        </thead>
        <tbody>
          {slices.map((s) => (
            <tr
              key={s.id}
              className={active === s.id ? 'on' : ''}
              onMouseEnter={() => setActive(s.id)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(s.id)}
              onBlur={() => setActive(null)}
              tabIndex={0}
            >
              <th scope="row">
                <Swatch prefix={prefix} slot={s.slot} />
                {s.name}
              </th>
              <td className="num">{fm(s.amount)}</td>
              <td className="num">{pct(s.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Grouped bars per month (spent vs income) on one shared axis. */
export function MonthBars({ rows, currency, title }) {
  const [active, setActive] = useState(null);
  const prefix = usePrefix();
  const fm = (v) => formatMoney(v, currency);
  const fmc = (v) => formatMoney(v, currency, undefined, { compact: true });
  const series = [
    { key: 'spent', name: 'Spent', slot: 1 },
    { key: 'income', name: 'Income', slot: 2 }
  ];
  const max = Math.max(0, ...rows.flatMap((r) => [r.spent, r.income]));
  const { max: top, step } = niceScale(max);
  const W = 640;
  const H = 260;
  const L = 64;
  const B = 28;
  const T = 12;
  const plotH = H - B - T;
  const band = (W - L - 8) / Math.max(rows.length, 1);
  const barW = Math.min(28, (band - 12) / 2);
  const y = (v) => T + plotH - (Math.max(v, 0) / top) * plotH;
  const ticks = [];
  for (let v = 0; v <= top + 0.5; v += step) ticks.push(v);
  const activeRow = rows.find((r) => r.month === active);

  return (
    <figure className="chart">
      <div className="legend" aria-hidden="true">
        {series.map((s) => (
          <span key={s.key}>
            <Swatch prefix={prefix} slot={s.slot} /> {s.name}
          </span>
        ))}
      </div>
      <p className="chart-readout" aria-live="polite">
        {activeRow ? `${formatMonth(activeRow.month)}: spent ${fm(activeRow.spent)}, income ${fm(activeRow.income)}` : 'Hover or focus a month for values.'}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="bars" role="img" aria-label={`${title}. ${rows.map((r) => `${formatMonth(r.month, undefined, 'short')}: spent ${fm(r.spent)}, income ${fm(r.income)}`).join('; ')}`}>
        <HatchDefs prefix={prefix} slots={series.map((s) => s.slot)} size={7} />
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - 4} y1={y(v)} y2={y(v)} className={v === 0 ? 'axis' : 'grid'} />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="tick">
              {fmc(v)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cx = L + band * i + band / 2;
          return (
            <g
              key={r.month}
              className={`bar-group${active === r.month ? ' on' : ''}`}
              onMouseEnter={() => setActive(r.month)}
              onMouseLeave={() => setActive(null)}
            >
              <rect x={cx - band / 2} y={T} width={band} height={plotH} className="hit" />
              {series.map((s, j) => {
                const v = r[s.key];
                const h = Math.max(0, y(0) - y(v));
                const x = cx - barW - 1 + j * (barW + 2);
                return v > 0 ? (
                  <rect key={s.key} x={x} y={y(v)} width={barW} height={h} fill={fillOf(prefix, s.slot)} style={{ stroke: slotVar(s.slot) }} className="bar-rect" />
                ) : null;
              })}
              <text x={cx} y={H - 8} textAnchor="middle" className="tick">
                {formatMonth(r.month, undefined, 'short').replace(/\s\d{4}$/, '')}
              </text>
            </g>
          );
        })}
      </svg>
      <details className="table-toggle">
        <summary>Show as table</summary>
        <table className="table">
          <caption className="visually-hidden">{title}</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col" className="num">
                Spent
              </th>
              <th scope="col" className="num">
                Income
              </th>
              <th scope="col" className="num">
                Difference
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <th scope="row">{formatMonth(r.month)}</th>
                <td className="num">{fm(r.spent)}</td>
                <td className="num">{fm(r.income)}</td>
                <td className="num">{formatMoney(r.income - r.spent, currency, undefined, { signDisplay: 'exceptZero' })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      {/* Keyboard access: each month is a focusable button that updates the readout. */}
      <div className="bar-keys">
        {rows.map((r) => (
          <button
            key={r.month}
            type="button"
            className={`chip small${active === r.month ? ' on' : ''}`}
            onFocus={() => setActive(r.month)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(r.month)}
            aria-label={`${formatMonth(r.month)}: spent ${fm(r.spent)}, income ${fm(r.income)}`}
          >
            {formatMonth(r.month, undefined, 'short')}
          </button>
        ))}
      </div>
    </figure>
  );
}

/** Horizontal bar list with names and values as text (single series, so no legend needed). */
export function BarList({ items, currency, label }) {
  const max = Math.max(1, ...items.map((i) => i.amount));
  return (
    <ol className="bar-list" aria-label={label}>
      {items.map((it) => (
        <li key={it.key}>
          <div className="bar-list-top">
            <span className="name">{it.name}</span>
            <span className="value">
              {formatMoney(it.amount, currency)}
              <span className="muted small count">
                {' '}
                · {it.count} {it.count === 1 ? 'payment' : 'payments'}
              </span>
            </span>
          </div>
          <div className="bar thin" aria-hidden="true">
            <span style={{ width: `${(it.amount / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
