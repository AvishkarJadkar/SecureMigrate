// Scales, ticks and bar geometry for the hand-built SVG benchmark charts.

/** Linear axis from 0 with "nice" round ticks (1, 2, 5 × 10^n). */
export function linearTicks(maxValue, count = 5) {
  if (!(maxValue > 0)) return { max: 1, ticks: [0, 0.5, 1] };
  const raw = maxValue / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / magnitude;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * magnitude;
  const max = Math.ceil(maxValue / step - 1e-9) * step;
  const ticks = [];
  for (let value = 0; value <= max + step / 2; value += step) ticks.push(Number(value.toPrecision(12)));
  return { max, ticks };
}

/**
 * Logarithmic axis: starts at the decade below the smallest value and ends at
 * the first 1-3-10 step above the largest, so the data fills the width.
 */
export function logTicks(minValue, maxValue) {
  const lo = Math.floor(Math.log10(Math.max(minValue, 1e-6)));
  const top = Math.max(maxValue, 10 ** lo * 3);
  const ticks = [];
  let max = 10 ** lo;
  for (let exp = lo; max < top; exp += 1) {
    for (const step of [1, 3]) {
      const value = Number((step * 10 ** exp).toPrecision(6));
      ticks.push(value);
      max = value;
      if (value >= top) break;
    }
  }
  if (max < top) {
    max = Number((10 ** Math.ceil(Math.log10(top))).toPrecision(6));
    ticks.push(max);
  }
  return { min: 10 ** lo, max, ticks };
}

export const linearScale = (max, range) => (value) => (Math.max(0, value) / max) * range;

export const logScale = (min, max, range) => (value) =>
  ((Math.log10(Math.max(value, min)) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))) * range;

/** Compact number for tick labels: 0, 0.25, 1.5, 20, 300. */
export function tickNumber(value) {
  if (value === 0) return '0';
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return String(Number(value.toFixed(1)));
  if (value >= 1) return String(Number(value.toFixed(2)));
  return String(Number(value.toFixed(3)));
}

/** Horizontal bar: square at the baseline, 4px rounded data-end. */
export function hBarPath(x, y, width, height, radius = 4) {
  const w = Math.max(0, width);
  const r = Math.min(radius, w, height / 2);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + height - r}Q${x + w},${y + height} ${x + w - r},${y + height}H${x}Z`;
}

/** Leftward horizontal bar ending at x (rounded on the left). */
export function hBarPathLeft(x, y, width, height, radius = 4) {
  const w = Math.max(0, width);
  const r = Math.min(radius, w, height / 2);
  return `M${x},${y}H${x - w + r}Q${x - w},${y} ${x - w},${y + r}V${y + height - r}Q${x - w},${y + height} ${x - w + r},${y + height}H${x}Z`;
}

/** "7.1× faster" style ratio of two positive numbers (≥ 1). */
export function ratioOf(a, b) {
  if (!(a > 0) || !(b > 0)) return 0;
  return Math.max(a, b) / Math.min(a, b);
}

export function formatRatio(ratio) {
  if (!ratio) return '—';
  if (ratio >= 10) return `${ratio.toFixed(0)}×`;
  return `${ratio.toFixed(1)}×`;
}
