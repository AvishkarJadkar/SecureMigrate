import { useState } from 'react';
import { Download, History } from 'lucide-react';
import { ALGOS, ALGO_LABELS, OP_LABELS, formatBytes, formatMs, runToCsv, statValue } from '../../lib/benchStats';
import { NOISE_PCT, SHORT_LABELS, changeRows, describeChange, settingDifferences } from '../../lib/benchCompare';
import { formatRatio, ratioOf } from '../../lib/chartMath';
import { ChangeChart } from './BenchCharts';
import { AlgoCell, DataTable } from './ChartKit';

/** Two values on one scale, as labelled bars (HTML so it reflows on mobile). */
function PairMeter({ title, rows, format }) {
  const max = Math.max(...rows.map((row) => row.value), 0) || 1;
  const ratio = ratioOf(rows[0].value, rows[1].value);
  const bigger = rows[0].value >= rows[1].value ? rows[0] : rows[1];
  return (
    <div className="pair-meter">
      <div className="pair-meter-head">
        <span>{title}</span>
        {ratio >= 1.1 && (
          <span className="muted">
            {SHORT_LABELS[bigger.algo]} {formatRatio(ratio)} more
          </span>
        )}
      </div>
      {rows.map((row) => (
        <div className="pair-meter-row" key={row.algo}>
          <span className="pair-meter-name">
            <i className={`key key-bar key-${row.algo}`} /> {ALGO_LABELS[row.algo]}
          </span>
          <span className="pair-meter-track">
            <span
              className={`pair-meter-fill fill-bg-${row.algo}`}
              style={{ width: `${Math.max(row.value > 0 ? 1.5 : 0, (row.value / max) * 100)}%` }}
            />
          </span>
          <span className="pair-meter-value">{format(row.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** "What does this mean for a blockchain?" — signature bytes and verify time per block. */
export function BlockCalculator({ result }) {
  const [txPerBlock, setTxPerBlock] = useState(2000);
  const rows = ALGOS.map((algo) => {
    const data = result[algo] || {};
    const sigBytes = Number(data.signature_size_bytes) || 0;
    const keyBytes = Number(data.key_size_bytes) || 0;
    return {
      algo,
      bytes: txPerBlock * (sigBytes + keyBytes),
      verifyMs: txPerBlock * statValue(data, 'verify', 'avg'),
    };
  });
  const [ecdsa, mldsa] = rows;
  const sizeRatio = ecdsa.bytes ? mldsa.bytes / ecdsa.bytes : 0;
  const timeRatio = ecdsa.verifyMs ? mldsa.verifyMs / ecdsa.verifyMs : 0;

  return (
    <div className="calc">
      <label className="calc-slider">
        <span>
          Transactions per block <strong>{txPerBlock.toLocaleString()}</strong>
        </span>
        <input
          type="range"
          min="100"
          max="10000"
          step="100"
          value={txPerBlock}
          onChange={(event) => setTxPerBlock(Number(event.target.value))}
        />
        <span className="calc-scale" aria-hidden="true">
          <span>100</span>
          <span>10,000</span>
        </span>
      </label>
      <PairMeter
        title="Signature data per block"
        format={formatBytes}
        rows={rows.map((row) => ({ algo: row.algo, value: row.bytes }))}
      />
      <PairMeter
        title="Time to verify every signature"
        format={formatMs}
        rows={rows.map((row) => ({ algo: row.algo, value: row.verifyMs }))}
      />
      <p className="calc-summary">
        A block of {txPerBlock.toLocaleString()} transactions carries{' '}
        <strong>{formatBytes(mldsa.bytes)}</strong> of ML-DSA signature data versus{' '}
        <strong>{formatBytes(ecdsa.bytes)}</strong> with ECDSA ({sizeRatio.toFixed(0)}× more), and verifying it
        takes{' '}
        {timeRatio >= 1
          ? `${timeRatio.toFixed(1)}× longer`
          : `${(1 / (timeRatio || 1)).toFixed(1)}× less time`}{' '}
        on this machine.{' '}
        {timeRatio >= 1
          ? 'Quantum resistance costs both bigger blocks and slower verification here.'
          : 'Here the cost of quantum resistance is bigger blocks, not slower verification.'}
      </p>
    </div>
  );
}

const describeRun = (run) =>
  `${new Date(run.at).toLocaleTimeString()} · ${run.target} · ${run.iterations}× · ${formatBytes(run.messageSize)}`;

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Session run history: compare the current run with an earlier one, export data. */
export function RunHistory({ history, current }) {
  const [compareId, setCompareId] = useState('');
  const others = history.filter((run) => run.id !== current?.id);
  const baseline = others.find((run) => run.id === compareId) || null;

  // Only compare like with like: server vs server, browser vs browser.
  const target =
    current?.server && baseline?.server
      ? 'server'
      : current?.browser && baseline?.browser
        ? 'browser'
        : null;
  const now = target ? current[target] : null;
  const then = target ? baseline[target] : null;
  const rows = now && then ? changeRows(then, now) : [];
  const differences = rows.length ? settingDifferences(baseline, current) : [];

  return (
    <div className="history">
      <div className="history-controls">
        <label className="history-select">
          <History size={15} />
          <span className="sr-only">Compare with an earlier run</span>
          <select value={compareId} onChange={(event) => setCompareId(event.target.value)}>
            <option value="">Compare with an earlier run…</option>
            {others.map((run) => (
              <option key={run.id} value={run.id}>
                {describeRun(run)}
              </option>
            ))}
          </select>
        </label>
        <div className="history-actions">
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            disabled={!current}
            onClick={() => download(`benchmark-${current.id}.json`, JSON.stringify(current, null, 2), 'application/json')}
          >
            <Download size={14} /> JSON
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            disabled={!current}
            onClick={() => download(`benchmark-${current.id}.csv`, runToCsv(current), 'text/csv')}
          >
            <Download size={14} /> CSV
          </button>
        </div>
      </div>

      {others.length === 0 && (
        <p className="muted small">Run the benchmark again with different settings to compare runs.</p>
      )}

      {baseline && !target && (
        <p className="muted small">
          That run measured a different target (server vs browser), so it can&apos;t be compared directly.
        </p>
      )}

      {rows.length > 0 && (
        <>
          {differences.length > 0 && (
            <p className="history-warning">
              These runs used different {differences.join(' and ')}, so part of the change comes from
              the settings, not the machine.
            </p>
          )}
          <ChangeChart rows={rows} />
          <p className="chart-footnote">
            Average time, this run versus {describeRun(baseline)} ({target}). Changes inside the shaded
            ±{NOISE_PCT}% band are normal run-to-run noise. Equal distances left and right mean equal ratios
            (2× faster and 2× slower sit the same distance from the centre).
          </p>
          <details className="chart-details">
            <summary>Show the numbers</summary>
            <div className="table-wrap">
              <DataTable
                columns={['Algorithm', 'Operation', 'Earlier', 'This run', 'Change']}
                rows={rows.map((row) => ({
                  key: row.key,
                  cells: [
                    <AlgoCell key="a" algo={row.algo} />,
                    OP_LABELS[row.op],
                    formatMs(row.before),
                    formatMs(row.after),
                    `${row.change >= 0 ? '+' : '−'}${Math.abs(row.change).toFixed(1)}% (${describeChange(row.factor)})`,
                  ],
                }))}
              />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
