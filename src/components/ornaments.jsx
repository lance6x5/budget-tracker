// Banknote ornaments (guilloché watermark and wave band) and the app's line icons.
// Everything is decorative and hidden from assistive technology; colours come from CSS.
import { useMemo } from 'react';
import { rosetteRings, guillocheWave } from '../lib/guilloche.js';

/** Watermark for the summary note: an interlaced rosette with the Coinkeep keyhole at its centre. */
export function Watermark({ className = 'watermark' }) {
  const rings = useMemo(() => rosetteRings({ cx: 100, cy: 100, r: 92, rings: 9, petals: 14, steps: 300 }), []);
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="98" className="wm-rule" />
      <circle cx="100" cy="100" r="94.5" className="wm-rule thin" />
      <g className="wm-rings">
        {rings.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <circle cx="100" cy="100" r="30" className="wm-rule" />
      <g className="wm-key">
        <circle cx="100" cy="93" r="9" />
        <path d="M95.5 97 91.5 117h17l-4-20z" />
      </g>
    </svg>
  );
}

/** A guilloché band: interlaced sine lines, stretched to its box. */
export function GuillocheBand({ className = 'guilloche-band', lines = 6, waves = 14 }) {
  const paths = useMemo(() => guillocheWave({ width: 1200, height: 40, lines, waves, step: 6 }), [lines, waves]);
  return (
    <svg className={className} viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

const ICONS = {
  'chevron-left': <path d="M14.5 5.5 8 12l6.5 6.5" />,
  'chevron-right': <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  'arrow-up': <path d="M12 19V5M6 11l6-6 6 6" />,
  'arrow-down': <path d="M12 5v14M6 13l6 6 6-6" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="1.5" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  undo: <path d="M9 7 5 11l4 4M5.5 11H14a5 5 0 0 1 0 10h-2" />
};

/** Line icon, 1.75 stroke on a 24 grid. */
export function Icon({ name, size = 20, className = 'icon' }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}
