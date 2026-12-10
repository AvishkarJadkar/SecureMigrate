// Turns benchmark results into comparison rows (winner, ratio, verdict text)
// shared by the charts and their table views.
import { ALGOS, ALGO_LABELS, OPS, OP_LABELS, formatBytes, formatMs, formatRate, statValue } from './benchStats';
import { formatRatio, ratioOf } from './chartMath';

/** Which algorithm "wins" (lower value) and by how much. */
export function compare(ecdsa, mldsa, lowerIsBetter = true) {
  const ratio = ratioOf(ecdsa, mldsa);
  if (!ratio) return { winner: null, ratio: 0 };
  const ecdsaWins = lowerIsBetter ? ecdsa < mldsa : ecdsa > mldsa;
  return { winner: ecdsaWins ? 'ecdsa' : 'mldsa', ratio };
}

// Short names keep verdicts on one line next to the charts.
export const SHORT_LABELS = { ecdsa: 'ECDSA', mldsa: 'ML-DSA' };

export function verdictText({ winner, ratio }, better) {
  if (!winner) return '';
  if (ratio < 1.1) return 'About the same';
  return `${SHORT_LABELS[winner]} ${formatRatio(ratio)} ${better}`;
}

const SCORE_ROWS = [
  { group: 'Speed · average time per operation', id: 'keygen', label: 'Key generation', kind: 'time' },
  { id: 'sign', label: 'Signing', kind: 'time' },
  { id: 'verify', label: 'Verification', kind: 'time' },
  { group: 'Size · bytes stored or sent', id: 'key_size_bytes', label: 'Public key', kind: 'size' },
  { id: 'signature_size_bytes', label: 'Signature', kind: 'size' },
];


export function scoreboard(result) {
  return SCORE_ROWS.map((row) => {
    const value = (algo) =>
      row.kind === 'time'
        ? statValue(result?.[algo], row.id, 'avg')
        : Number(result?.[algo]?.[row.id]) || 0;
    const ecdsa = value('ecdsa');
    const mldsa = value('mldsa');
    const outcome = compare(ecdsa, mldsa);
    return {
      ...row,
      ecdsa,
      mldsa,
      ...outcome,
      verdict: verdictText(outcome, row.kind === 'time' ? 'faster' : 'smaller'),
      format: row.kind === 'time' ? formatMs : formatBytes,
    };
  });
}

/** One plain-English sentence summarising the scoreboard. */
export function scoreSummary(rows) {
  const speed = rows.filter((row) => row.kind === 'time' && row.winner);
  const size = rows.filter((row) => row.kind === 'size' && row.winner);
  if (!speed.length || !size.length) return '';
  const mldsaFaster = speed.filter((row) => row.winner === 'mldsa' && row.ratio >= 1.1).length;
  const ecdsaFaster = speed.filter((row) => row.winner === 'ecdsa' && row.ratio >= 1.1).length;
  const sizeRatios = size.map((row) => row.ratio);
  const sizeText = `${formatRatio(Math.min(...sizeRatios))}–${formatRatio(Math.max(...sizeRatios))}`;
  let speedText;
  if (mldsaFaster === speed.length) speedText = 'ML-DSA-65 is faster at every operation';
  else if (ecdsaFaster === speed.length) speedText = 'ECDSA is faster at every operation';
  else if (mldsaFaster > ecdsaFaster) speedText = `ML-DSA-65 is faster at ${mldsaFaster} of ${speed.length} operations`;
  else if (ecdsaFaster > mldsaFaster) speedText = `ECDSA is faster at ${ecdsaFaster} of ${speed.length} operations`;
  else speedText = 'Speed is roughly even';
  return `${speedText}, but ML-DSA-65 keys and signatures are ${sizeText} larger. Quantum safety costs space more than time.`;
}

export const SPEED_METRICS = [
  { value: 'avg', label: 'Average', hint: 'Average time per operation. Shorter bar = faster.' },
  { value: 'median', label: 'Median', hint: 'Typical (middle) time per operation. Shorter bar = faster.' },
  { value: 'p95', label: 'Slowest 5%', hint: '95th percentile: 95% of runs were at least this fast. Shorter bar = faster.' },
  { value: 'ops', label: 'Per second', hint: 'How many operations fit in one second. Longer bar = faster.' },
];

export function speedGroups(result, metric) {
  const perSecond = metric === 'ops';
  return OPS.map((op) => {
    const avg = (algo) => statValue(result?.[algo], op, 'avg');
    const value = (algo) => (perSecond ? (avg(algo) > 0 ? 1000 / avg(algo) : 0) : statValue(result?.[algo], op, metric));
    const values = { ecdsa: value('ecdsa'), mldsa: value('mldsa') };
    const outcome = compare(values.ecdsa, values.mldsa, !perSecond);
    return {
      key: op,
      label: OP_LABELS[op],
      values,
      verdict: verdictText(outcome, 'faster'),
      tip: {
        title: OP_LABELS[op],
        columns: ['Average', 'Median', 'Slowest 5%', 'Per second'],
        rows: ALGOS.map((algo) => ({
          algo,
          label: ALGO_LABELS[algo],
          values: [
            formatMs(avg(algo)),
            formatMs(statValue(result?.[algo], op, 'median')),
            formatMs(statValue(result?.[algo], op, 'p95')),
            avg(algo) > 0 ? formatRate(1000 / avg(algo)) : '—',
          ],
        })),
      },
    };
  });
}

const SIZE_FIELDS = [
  { key: 'key_size_bytes', label: 'Public key' },
  { key: 'private_key_size_bytes', label: 'Private key' },
  { key: 'signature_size_bytes', label: 'Signature' },
];

export function sizeGroups(result) {
  return SIZE_FIELDS.map((field) => {
    const values = {
      ecdsa: Number(result?.ecdsa?.[field.key]) || 0,
      mldsa: Number(result?.mldsa?.[field.key]) || 0,
    };
    const outcome = compare(values.ecdsa, values.mldsa);
    return {
      key: field.key,
      label: field.label,
      values,
      verdict: outcome.winner
        ? `${SHORT_LABELS.mldsa} ${formatRatio(ratioOf(values.ecdsa, values.mldsa))} ${values.mldsa >= values.ecdsa ? 'larger' : 'smaller'}`
        : '',
      tip: {
        title: field.label,
        rows: ALGOS.map((algo) => ({
          algo,
          label: ALGO_LABELS[algo],
          values: [formatBytes(values[algo]), `${values[algo].toLocaleString()} bytes`],
        })),
      },
    };
  });
}

export function targetRows(server, browser) {
  return OPS.flatMap((op) =>
    ALGOS.map((algo) => {
      const s = statValue(server?.[algo], op, 'avg');
      const b = statValue(browser?.[algo], op, 'avg');
      const ratio = ratioOf(s, b);
      return {
        key: `${op}-${algo}`,
        op,
        algo,
        server: s,
        browser: b,
        verdict: ratio ? `${formatRatio(ratio)} ${b >= s ? 'slower' : 'faster'} in browser` : '—',
      };
    }),
  );
}

export const NOISE_PCT = 10;

export function changeRows(then, now) {
  return OPS.flatMap((op) =>
    ALGOS.map((algo) => {
      const before = statValue(then?.[algo], op, 'avg');
      const after = statValue(now?.[algo], op, 'avg');
      return {
        key: `${op}-${algo}`,
        op,
        algo,
        before,
        after,
        change: before ? ((after - before) / before) * 100 : 0,
        // after / before: 2 means twice as slow, 0.5 twice as fast.
        factor: before && after ? after / before : 1,
      };
    }),
  );
}

/** Plain-English change: "within noise", "35% slower", "2.1× slower", "1.6× faster". */
export function describeChange(factor) {
  if (!(factor > 0)) return '—';
  const noise = 1 + NOISE_PCT / 100;
  if (factor < noise && factor > 1 / noise) return 'within noise';
  if (factor >= 1) {
    return factor < 2 ? `${Math.round((factor - 1) * 100)}% slower` : `${formatRatio(factor)} slower`;
  }
  return `${formatRatio(1 / factor)} faster`;
}

/** Settings that differ between two runs (they change timings by themselves). */
export function settingDifferences(earlier, later) {
  const notes = [];
  if (earlier?.messageSize !== later?.messageSize) {
    notes.push(`message size (earlier ${formatBytes(earlier?.messageSize)}, now ${formatBytes(later?.messageSize)})`);
  }
  if (earlier?.iterations !== later?.iterations) {
    notes.push(`iterations (earlier ${earlier?.iterations}, now ${later?.iterations})`);
  }
  return notes;
}
