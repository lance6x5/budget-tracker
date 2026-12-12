// Guilloché geometry for the banknote ornaments: rosette rings and wave bands, as SVG
// path data. Pure maths, no DOM, so the shapes are the same in every browser and testable.

const f = (n) => (Math.round(n * 10) / 10).toString();

/**
 * Concentric rosette rings. Each ring is a closed curve whose radius swings around a
 * base radius with `petals` lobes; successive rings are phase-shifted so the lines
 * interlace like the engraved seal on a banknote. Every point stays inside radius r.
 * @returns {string[]} one path per ring
 */
export function rosetteRings({ cx = 50, cy = 50, r = 40, rings = 6, petals = 12, steps = 360 } = {}) {
  const out = [];
  const amp = r * 0.16;
  for (let i = 0; i < rings; i++) {
    const t = rings > 1 ? i / (rings - 1) : 1;
    const base = r * (0.42 + 0.42 * t);
    const phase = (i * Math.PI) / Math.max(rings, 1);
    let d = '';
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const rad = base + amp * Math.sin(petals * a + phase) * (0.65 + 0.35 * Math.cos(3 * a));
      const x = cx + Math.min(rad, r) * Math.cos(a);
      const y = cy + Math.min(rad, r) * Math.sin(a);
      d += `${k ? 'L' : 'M'}${f(x)} ${f(y)}`;
    }
    out.push(`${d}Z`);
  }
  return out;
}

/**
 * Interlaced sine lines across a band, like the guilloché border of a note.
 * @returns {string[]} one path per line, each running from x=0 to x=width
 */
export function guillocheWave({ width = 600, height = 40, lines = 5, waves = 8, step = 4 } = {}) {
  const out = [];
  const mid = height / 2;
  const amp = height * 0.38;
  const period = width / waves;
  for (let i = 0; i < lines; i++) {
    const phase = (i / lines) * Math.PI * 2;
    let d = '';
    for (let x = 0; x <= width; x += step) {
      const y = mid + amp * Math.sin((x / period) * Math.PI * 2 + phase) * Math.cos((x / width) * Math.PI * 2 * 0.5 + phase / 3);
      d += `${x ? 'L' : 'M'}${f(x)} ${f(y)}`;
    }
    if ((width / step) % 1 !== 0) d += `L${f(width)} ${f(mid)}`;
    out.push(d);
  }
  return out;
}
