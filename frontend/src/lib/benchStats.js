// Statistics shared by the in-browser benchmark worker and the Benchmark page.
// Field names match the backend's AlgorithmBenchmark schema so server and
// browser results can be rendered by the same components.

export const OPS = ['keygen', 'sign', 'verify'];
export const OP_LABELS = { keygen: 'Key generation', sign: 'Signing', verify: 'Verification' };
export const ALGOS = ['ecdsa', 'mldsa'];
export const ALGO_LABELS = { ecdsa: 'ECDSA', mldsa: 'ML-DSA-65' };

const round4 = (value) => Math.round(value * 10000) / 10000;

/** Nearest-rank percentile, identical to the backend implementation. */
export function percentile(times, pct) {
  if (!times.length) return 0;
  const ordered = [...times].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((pct / 100) * ordered.length));
  return ordered[rank - 1];
}

export function summarize(times) {
  if (!times.length) return { avg: 0, median: 0, std: 0, p95: 0 };
  const avg = times.reduce((sum, t) => sum + t, 0) / times.length;
  const ordered = [...times].sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  const median = ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
  const variance = times.reduce((sum, t) => sum + (t - avg) ** 2, 0) / times.length;
  return {
    avg: round4(avg),
    median: round4(median),
    std: round4(Math.sqrt(variance)),
    p95: round4(percentile(times, 95)),
  };
}

/** Build an AlgorithmBenchmark-shaped object from raw timings. */
export function buildAlgoResult({ algorithm, times, sizes, correctnessOk }) {
  const result = {
    algorithm,
    key_size_bytes: sizes.publicKey,
    private_key_size_bytes: sizes.privateKey,
    signature_size_bytes: sizes.signature,
    correctness_ok: correctnessOk,
  };
  for (const op of OPS) {
    const stats = summarize(times[op]);
    result[`${op}_avg_ms`] = stats.avg;
    result[`${op}_median_ms`] = stats.median;
    result[`${op}_std_ms`] = stats.std;
    result[`${op}_p95_ms`] = stats.p95;
    result[`${op}_times`] = times[op].map(round4);
  }
  return result;
}

/** Statistic for one op; older server results without p95 derive it from times. */
export function statValue(algoResult, op, stat) {
  if (!algoResult) return 0;
  const direct = algoResult[`${op}_${stat}_ms`];
  if (typeof direct === 'number' && (direct > 0 || stat !== 'p95')) return direct;
  return percentile(algoResult[`${op}_times`] || [], 95);
}

/** Five-number summary plus tails, using the same nearest-rank percentile. */
export function quantiles(times) {
  if (!times?.length) {
    return { min: 0, p5: 0, p25: 0, median: 0, p75: 0, p95: 0, p99: 0, max: 0, std: 0, n: 0 };
  }
  const stats = summarize(times);
  return {
    min: Math.min(...times),
    p5: percentile(times, 5),
    p25: percentile(times, 25),
    median: stats.median,
    p75: percentile(times, 75),
    p95: percentile(times, 95),
    p99: percentile(times, 99),
    max: Math.max(...times),
    std: stats.std,
    n: times.length,
  };
}

/** Trailing moving average with the given window. */
export function movingAverage(values, window) {
  const out = [];
  let sum = 0;
  values.forEach((value, index) => {
    sum += value;
    if (index >= window) sum -= values[index - window];
    out.push(sum / Math.min(index + 1, window));
  });
  return out;
}

export function formatRate(perSecond) {
  const n = Number(perSecond) || 0;
  if (n >= 100) return `${Math.round(n).toLocaleString()}/s`;
  return `${n.toFixed(1)}/s`;
}

/** Equal-width histogram bins. */
export function histogram(times, binCount = 20) {
  if (!times?.length) return { bins: [], min: 0, max: 0 };
  const min = Math.min(...times);
  const max = Math.max(...times);
  const width = (max - min) / binCount || 1;
  const bins = Array.from({ length: binCount }, (_, index) => ({
    from: min + index * width,
    to: min + (index + 1) * width,
    count: 0,
  }));
  for (const t of times) {
    const index = Math.min(binCount - 1, Math.floor((t - min) / width));
    bins[index].count += 1;
  }
  return { bins, min, max };
}

export function formatMs(value) {
  const n = Number(value) || 0;
  if (n >= 100) return `${n.toFixed(0)} ms`;
  if (n >= 10) return `${n.toFixed(1)} ms`;
  if (n >= 1) return `${n.toFixed(2)} ms`;
  return `${n.toFixed(3)} ms`;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

/** One row per measured operation, for spreadsheet export. */
export function runToCsv(run) {
  const rows = ['target,algorithm,operation,iteration,ms'];
  for (const target of ['server', 'browser']) {
    const result = run[target];
    if (!result) continue;
    for (const algo of ALGOS) {
      for (const op of OPS) {
        (result[algo]?.[`${op}_times`] || []).forEach((ms, index) => {
          rows.push(`${target},${algo},${op},${index + 1},${ms}`);
        });
      }
    }
  }
  return rows.join('\n');
}
