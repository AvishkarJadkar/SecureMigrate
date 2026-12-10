import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, FileText, Gauge, Play, Square } from 'lucide-react';
import api from '../api';
import { Notice, PageHeader, Spinner } from '../components/ui';
import {
  DistributionChart,
  HeadToHead,
  SizeChart,
  SpeedChart,
  TargetDumbbell,
  TimelineChart,
} from '../components/bench/BenchCharts';
import { SPEED_METRICS, scoreSummary, scoreboard, sizeGroups, targetRows } from '../lib/benchCompare';
import { AlgoCell, ChartCard, DataTable, Legend } from '../components/bench/ChartKit';
import { BlockCalculator, RunHistory } from '../components/bench/BenchPanels';
import {
  ALGOS,
  ALGO_LABELS,
  OPS,
  OP_LABELS,
  formatBytes,
  formatMs,
  formatRate,
  quantiles,
  statValue,
} from '../lib/benchStats';
import '../components/bench/benchmark.css';

const HISTORY_KEY = 'securemigrate.bench.history.v1';
const HISTORY_LIMIT = 5;
const TARGETS = [
  { value: 'server', label: 'Server · liboqs' },
  { value: 'browser', label: 'This browser' },
  { value: 'both', label: 'Both' },
];
const MESSAGE_SIZES = [32, 1024, 65536];

function readHistory() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeHistory(history) {
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Storage full or disabled: history simply isn't kept.
  }
}

function ProgressBars({ progress, iterations }) {
  return (
    <div className="bench-progress">
      {ALGOS.map((algo) => {
        const entry = progress[algo] || {};
        const opIndex = entry.op ? OPS.indexOf(entry.op) : -1;
        const completed = opIndex < 0 ? 0 : opIndex * iterations + entry.done;
        const pct = Math.min(100, (completed / (OPS.length * iterations)) * 100);
        return (
          <div className="bench-progress-row" key={algo}>
            <div className="bench-progress-head">
              <span>
                <i className={`key key-bar key-${algo}`} /> {ALGO_LABELS[algo]}
              </span>
              <span className="muted">
                {pct >= 100
                  ? 'done'
                  : entry.op
                    ? `${OP_LABELS[entry.op]} ${entry.done}/${iterations}`
                    : 'waiting'}
              </span>
            </div>
            <div
              className="bench-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
              aria-label={`${ALGO_LABELS[algo]} progress`}
            >
              <div className={`bench-progress-fill fill-bg-${algo}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function BenchmarkPage() {
  const [history, setHistory] = useState(readHistory);
  const [current, setCurrent] = useState(() => readHistory()[0] || null);
  const [loading, setLoading] = useState(() => readHistory().length === 0);
  const [target, setTarget] = useState('server');
  const [iterations, setIterations] = useState(50);
  const [messageSize, setMessageSize] = useState(1024);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState(null);
  const [progress, setProgress] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState('server');
  const [metric, setMetric] = useState('avg');
  const [op, setOp] = useState('sign');
  const workerRef = useRef(null);
  const cancelRef = useRef(null);
  const abortRef = useRef(null);

  // First visit this session: show the server's cached (or freshly run) result.
  useEffect(() => {
    if (!loading) return undefined;
    let active = true;
    api
      .get('/benchmark/results')
      .then((response) => {
        if (!active) return;
        const data = response.data;
        setCurrent({
          id: 'initial',
          at: Date.now(),
          target: 'server',
          iterations: data.iterations,
          messageSize: data.message_size || 64,
          server: data,
          browser: null,
        });
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.detail || 'Benchmark backend is unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loading]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      abortRef.current?.abort();
    },
    [],
  );

  const runInBrowser = (onPartial) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL('../lib/bench.worker.js', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;
      cancelRef.current = () => {
        worker.terminate();
        reject(Object.assign(new Error('Stopped'), { cancelled: true }));
      };
      worker.onmessage = (event) => {
        const message = event.data;
        if (message.type === 'progress') {
          setProgress((prev) => ({ ...prev, [message.algo]: { op: message.op, done: message.done } }));
        } else if (message.type === 'partial') {
          onPartial(message.algo, message.data);
        } else if (message.type === 'done') {
          worker.terminate();
          resolve(message.result);
        } else if (message.type === 'error') {
          worker.terminate();
          reject(new Error(message.message));
        }
      };
      worker.onerror = (event) => {
        worker.terminate();
        reject(new Error(event.message || 'The browser benchmark worker failed.'));
      };
      worker.postMessage({ type: 'start', iterations, messageSize });
    });

  const run = async () => {
    const record = {
      id: Date.now().toString(36),
      at: Date.now(),
      target,
      iterations,
      messageSize,
      server: null,
      browser: null,
    };
    setRunning(true);
    setError('');
    setNotice('');
    setProgress({});
    setCurrent({ ...record });
    setView(target === 'browser' ? 'browser' : 'server');

    try {
      if (target !== 'browser') {
        setPhase('server');
        const controller = new AbortController();
        abortRef.current = controller;
        cancelRef.current = () => controller.abort();
        const response = await api.post(
          '/benchmark/run',
          { iterations, message_size: messageSize },
          { signal: controller.signal },
        );
        record.server = response.data;
        setCurrent({ ...record });
      }
      if (target !== 'server') {
        setPhase('browser');
        record.browser = await runInBrowser((algo, data) => {
          record.browser = { ...(record.browser || {}), iterations, message_size: messageSize, [algo]: data };
          setCurrent({ ...record });
        });
        setCurrent({ ...record });
      }
      const next = [record, ...history.filter((item) => item.id !== record.id)].slice(0, HISTORY_LIMIT);
      setHistory(next);
      writeHistory(next);
    } catch (err) {
      if (err?.cancelled || err?.code === 'ERR_CANCELED') {
        setNotice('Benchmark stopped. Partial results are not saved to history.');
      } else {
        setError(
          err.response?.data?.detail ||
            err.message ||
            'Could not run the benchmark. Is the backend running?',
        );
      }
    } finally {
      setRunning(false);
      setPhase(null);
      workerRef.current = null;
      cancelRef.current = null;
      abortRef.current = null;
    }
  };

  const stop = () => cancelRef.current?.();

  if (loading) return <Spinner label="Loading benchmark results…" />;

  const both = Boolean(current?.server && current?.browser);
  const shown = current?.[view] || current?.server || current?.browser || null;
  const shownTarget = shown === current?.browser ? 'browser' : 'server';
  const complete = Boolean(shown?.ecdsa && shown?.mldsa);
  const correctness = shown ? Boolean(shown.ecdsa?.correctness_ok && shown.mldsa?.correctness_ok) : false;

  return (
    <div className="page-stack bench-page">
      <PageHeader
        eyebrow="Performance"
        title="ECDSA vs ML-DSA-65"
        subtitle="Measure key generation, signing and verification on the server's native liboqs and in your own browser."
      />

      <section className="panel bench-controls-panel" aria-label="Benchmark settings">
        <div className="bench-controls">
          <div className="bench-control">
            <span className="bench-control-label">Where to run</span>
            <div className="segmented" role="group" aria-label="Where to run">
              {TARGETS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={target === item.value ? 'active' : ''}
                  onClick={() => setTarget(item.value)}
                  aria-pressed={target === item.value}
                  disabled={running}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <label className="bench-control bench-control-grow">
            <span className="bench-control-label">
              Iterations <strong>{iterations}</strong>
            </span>
            <input
              type="range"
              min="10"
              max="500"
              step="10"
              value={iterations}
              onChange={(event) => setIterations(Number(event.target.value))}
              disabled={running}
            />
          </label>
          <div className="bench-control">
            <span className="bench-control-label">Message size</span>
            <div className="segmented" role="group" aria-label="Message size">
              {MESSAGE_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={messageSize === size ? 'active' : ''}
                  onClick={() => setMessageSize(size)}
                  aria-pressed={messageSize === size}
                  disabled={running}
                >
                  {formatBytes(size)}
                </button>
              ))}
            </div>
          </div>
          {running ? (
            <button type="button" className="btn btn-secondary bench-run" onClick={stop}>
              <Square size={15} /> Stop
            </button>
          ) : (
            <button type="button" className="btn btn-primary bench-run" onClick={run}>
              <Play size={16} /> Run benchmark
            </button>
          )}
        </div>
        {target !== 'server' && !running && (
          <p className="muted small bench-hint">
            The browser run uses the same JavaScript libraries that sign your transactions. It runs
            in a background worker, so the page stays responsive.
          </p>
        )}
        {running && phase === 'server' && (
          <div className="bench-running">
            <span className="spinner" /> Running {iterations} iterations on the server (liboqs)…
          </div>
        )}
        {running && phase === 'browser' && <ProgressBars progress={progress} iterations={iterations} />}
      </section>

      {error && <Notice tone="danger">{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}

      {shown && (
        <>
          {both && (
            <div className="bench-view-switch">
              <span className="muted small">Showing results from</span>
              <div className="segmented" role="group" aria-label="Results to show">
                <button type="button" className={view === 'server' ? 'active' : ''} onClick={() => setView('server')} aria-pressed={view === 'server'}>
                  Server · liboqs
                </button>
                <button type="button" className={view === 'browser' ? 'active' : ''} onClick={() => setView('browser')} aria-pressed={view === 'browser'}>
                  This browser
                </button>
              </div>
            </div>
          )}

          <section className="panel chart-card h2h-panel">
            <div className="chart-card-head">
              <div className="chart-card-titles">
                <div className="eyebrow">At a glance</div>
                <h2>Head to head</h2>
                <p className="chart-card-subtitle">
                  {complete ? scoreSummary(scoreboard(shown)) : 'Waiting for both algorithms…'}
                </p>
              </div>
            </div>
            <div className="run-meta">
              <span className="run-chip">
                <Cpu size={13} /> {shownTarget === 'browser' ? 'This browser · JavaScript' : 'Server · native liboqs'}
              </span>
              <span className="run-chip">
                <Gauge size={13} /> {shown.iterations ?? current.iterations} runs per operation
              </span>
              <span className="run-chip">
                <FileText size={13} /> {formatBytes(shown.message_size || current.messageSize)} message
              </span>
              <span className={`run-chip ${complete ? (correctness ? 'run-chip-ok' : 'run-chip-bad') : ''}`}>
                {correctness || !complete ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                {complete ? (correctness ? 'Every signature verified' : 'Verification failed') : 'Checking signatures…'}
              </span>
            </div>
            <HeadToHead result={shown} />
            <p className="chart-footnote">
              Bar length shows the size of the gap on a log scale (full width = 100×). Hover any chart
              below for exact numbers, or switch it to a table.
            </p>
          </section>

          <ChartCard
            eyebrow="Speed"
            title="How fast is each operation?"
            subtitle={SPEED_METRICS.find((item) => item.value === metric)?.hint}
            tools={
              <div className="segmented" role="group" aria-label="Speed measure">
                {SPEED_METRICS.map((item) => (
                  <button key={item.value} type="button" className={metric === item.value ? 'active' : ''} onClick={() => setMetric(item.value)} aria-pressed={metric === item.value}>
                    {item.label}
                  </button>
                ))}
              </div>
            }
            legend={<Legend />}
            table={
              <DataTable
                columns={['Algorithm', 'Operation', 'Average', 'Median', 'Slowest 5%', 'Std dev', 'Per second']}
                rows={OPS.flatMap((opKey) =>
                  ALGOS.map((algo) => {
                    const avg = statValue(shown[algo], opKey, 'avg');
                    return {
                      key: `${opKey}-${algo}`,
                      cells: [
                        <AlgoCell key="a" algo={algo} />,
                        OP_LABELS[opKey],
                        formatMs(avg),
                        formatMs(statValue(shown[algo], opKey, 'median')),
                        formatMs(statValue(shown[algo], opKey, 'p95')),
                        formatMs(statValue(shown[algo], opKey, 'std')),
                        avg > 0 ? formatRate(1000 / avg) : '—',
                      ],
                    };
                  }),
                )}
              />
            }
          >
            <SpeedChart result={shown} metric={metric} />
          </ChartCard>

          <ChartCard
            eyebrow="Consistency"
            title={`How steady is ${OP_LABELS[op].toLowerCase()}?`}
            subtitle="Every dot is one run. The box holds the middle half of runs, the white line is the median and the whiskers span the 5th–95th percentile. A narrow box means predictable timing."
            tools={
              <div className="segmented" role="group" aria-label="Operation">
                {OPS.map((value) => (
                  <button key={value} type="button" className={op === value ? 'active' : ''} onClick={() => setOp(value)} aria-pressed={op === value}>
                    {OP_LABELS[value]}
                  </button>
                ))}
              </div>
            }
            legend={<Legend note="dot = one run · box = middle 50% · white line = median" />}
            table={
              <DataTable
                columns={['Algorithm', 'Fastest', '25th pct', 'Median', '75th pct', '95th pct', 'Slowest', 'Std dev']}
                rows={ALGOS.map((algo) => {
                  const q = quantiles(shown[algo]?.[`${op}_times`] || []);
                  return {
                    key: algo,
                    cells: [
                      <AlgoCell key="a" algo={algo} />,
                      ...[q.min, q.p25, q.median, q.p75, q.p95, q.max, q.std].map(formatMs),
                    ],
                  };
                })}
              />
            }
          >
            <DistributionChart result={shown} op={op} />
            <div className="chart-divider" />
            <div className="chart-subhead">
              <h3>Run by run</h3>
              <Legend
                items={[
                  { algo: 'ecdsa', shape: 'line' },
                  { algo: 'mldsa', shape: 'line' },
                ]}
                note="faint = each run · solid = moving average"
              />
            </div>
            <p className="chart-card-subtitle">
              Spikes at the start are warm-up; scattered spikes are usually the operating system
              interrupting. Hover or use the arrow keys to read each run.
            </p>
            <TimelineChart result={shown} op={op} />
          </ChartCard>

          <div className="bench-two-col">
            <ChartCard
              eyebrow="Size"
              title="Keys and signatures"
              subtitle="What every wallet stores and every transaction carries."
              legend={<Legend />}
              table={
                <DataTable
                  columns={['Item', 'ECDSA', 'ML-DSA-65', 'Difference']}
                  rows={sizeGroups(shown).map((group) => ({
                    key: group.key,
                    cells: [group.label, formatBytes(group.values.ecdsa), formatBytes(group.values.mldsa), group.verdict || '—'],
                  }))}
                />
              }
            >
              <SizeChart result={shown} />
            </ChartCard>
            <section className="panel chart-card">
              <div className="chart-card-head">
                <div className="chart-card-titles">
                  <div className="eyebrow">Impact</div>
                  <h2>What it means for a block</h2>
                  <p className="chart-card-subtitle">Drag the slider to see how the gap grows with block size.</p>
                </div>
              </div>
              {complete ? <BlockCalculator result={shown} /> : <p className="muted">Waiting for both algorithms…</p>}
            </section>
          </div>

          {both && current.server.ecdsa && current.server.mldsa && current.browser.ecdsa && current.browser.mldsa && (
            <ChartCard
              eyebrow="Native vs JavaScript"
              title="Server vs browser"
              subtitle="The same algorithms, run by native C code on the server and by JavaScript in this browser. The further apart the two dots, the bigger the gap."
              legend={
                <Legend
                  items={[
                    { label: 'Server · liboqs', shape: 'dot' },
                    { label: 'Browser · JavaScript', shape: 'ring' },
                  ]}
                  note="colour = algorithm"
                />
              }
              table={
                <DataTable
                  columns={['Algorithm', 'Operation', 'Server · liboqs', 'Browser · JS', 'Difference']}
                  rows={targetRows(current.server, current.browser).map((row) => ({
                    key: row.key,
                    cells: [<AlgoCell key="a" algo={row.algo} />, OP_LABELS[row.op], formatMs(row.server), formatMs(row.browser), row.verdict],
                  }))}
                />
              }
            >
              <TargetDumbbell server={current.server} browser={current.browser} />
            </ChartCard>
          )}
        </>
      )}

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow">This session</div>
            <h2>Run history</h2>
          </div>
        </div>
        <RunHistory history={history} current={running ? null : current} />
      </section>
    </div>
  );
}
