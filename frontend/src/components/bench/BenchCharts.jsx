import { useState } from 'react';
import { Trophy } from 'lucide-react';
import {
  ALGOS,
  ALGO_LABELS,
  OPS,
  OP_LABELS,
  formatBytes,
  formatMs,
  formatRate,
  movingAverage,
  percentile,
  quantiles,
} from '../../lib/benchStats';
import { NOISE_PCT, describeChange, scoreboard, sizeGroups, speedGroups, targetRows } from '../../lib/benchCompare';
import {
  hBarPath,
  hBarPathLeft,
  linearScale,
  linearTicks,
  logScale,
  logTicks,
  tickNumber,
} from '../../lib/chartMath';
import useElementWidth from '../../hooks/useElementWidth';
import { ChartTooltip, TipRows } from './ChartKit';

/** Position of a pointer event relative to a chart container. */
function pointer(event, container) {
  const rect = container.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

/* ────────────────────────────────────────────────────────────────────
   Head-to-head scoreboard
   ──────────────────────────────────────────────────────────────────── */

const MAX_LOG_RATIO = 2; // bars reach the edge at a 100× gap

export function HeadToHead({ result }) {
  const rows = scoreboard(result);
  return (
    <div className="h2h" role="table" aria-label="ECDSA versus ML-DSA-65 head to head">
      <div className="h2h-head" role="row">
        <span role="columnheader" className="h2h-head-label">
          Measure
        </span>
        <span role="columnheader" className="h2h-head-algo">
          <i className="key key-bar key-ecdsa" /> ECDSA
        </span>
        <span role="columnheader" className="h2h-head-axis" aria-hidden="true">
          <span>◀ ECDSA wins</span>
          <span>ML-DSA wins ▶</span>
        </span>
        <span role="columnheader" className="h2h-head-algo right">
          ML-DSA<span className="hide-sm">-65</span> <i className="key key-bar key-mldsa" />
        </span>
      </div>
      {rows.map((row) => {
        const share = row.ratio ? Math.min(1, Math.log10(row.ratio) / MAX_LOG_RATIO) : 0;
        const pct = `${Math.max(row.ratio >= 1.1 ? 4 : 0, share * 100)}%`;
        const clear = row.ratio >= 1.1; // under 10% apart counts as a tie
        return (
          <div key={row.id} className="h2h-block">
            {row.group && <div className="h2h-group">{row.group}</div>}
            <div className="h2h-row" role="row">
              <div className="h2h-label" role="rowheader">
                <strong>{row.label}</strong>
                <span className={`h2h-verdict ${row.winner ? `verdict-${row.winner}` : ''}`}>
                  {row.winner && clear && <Trophy size={12} aria-hidden="true" />}
                  {row.verdict || '…'}
                </span>
              </div>
              <div role="cell" className={`h2h-value ${clear && row.winner === 'ecdsa' ? 'win' : ''}`}>
                {row.ecdsa ? row.format(row.ecdsa) : '…'}
              </div>
              <div className="h2h-bar" aria-hidden="true">
                <div className="h2h-half left">
                  <div className="h2h-fill fill-bg-ecdsa" style={{ width: row.winner === 'ecdsa' ? pct : 0 }} />
                </div>
                <div className="h2h-mid" />
                <div className="h2h-half right">
                  <div className="h2h-fill fill-bg-mldsa" style={{ width: row.winner === 'mldsa' ? pct : 0 }} />
                </div>
              </div>
              <div role="cell" className={`h2h-value right ${clear && row.winner === 'mldsa' ? 'win' : ''}`}>
                {row.mldsa ? row.format(row.mldsa) : '…'}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────
   Paired horizontal bars (speed and size)
   ──────────────────────────────────────────────────────────────────── */

const PB = { label: 26, bar: 18, gap: 4, space: 18, axis: 24, valuePad: 80 };

function PairedBars({ groups, log = false, format, tickFormat, axisLabel, ariaLabel }) {
  const [ref, width] = useElementWidth();
  const [hover, setHover] = useState(null);
  const values = groups.flatMap((group) => ALGOS.map((algo) => group.values[algo])).filter((v) => v > 0);
  const plotW = Math.max(100, width - PB.valuePad);

  let ticks = [0];
  let x = () => 0;
  if (values.length) {
    if (log) {
      const axis = logTicks(Math.min(...values), Math.max(...values));
      ticks = axis.ticks;
      x = logScale(axis.min, axis.max, plotW);
    } else {
      const axis = linearTicks(Math.max(...values));
      ticks = axis.ticks;
      x = linearScale(axis.max, plotW);
    }
  }

  const bandH = PB.bar * 2 + PB.gap;
  const groupH = PB.label + bandH;
  const height = groups.length * groupH + (groups.length - 1) * PB.space + PB.axis;
  const plotBottom = height - PB.axis;
  const hovered = hover && groups.find((group) => group.key === hover.key);

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        {groups.map((group, index) => {
          const y0 = index * (groupH + PB.space);
          const bandTop = y0 + PB.label;
          return (
            <g
              key={group.key}
              className={`bar-group ${hover?.key === group.key ? 'active' : ''}`}
              tabIndex={0}
              aria-label={`${group.label}: ${ALGOS.map((algo) => `${ALGO_LABELS[algo]} ${format(group.values[algo])}`).join(', ')}. ${group.verdict || ''}`}
              onMouseMove={(event) => setHover({ key: group.key, ...pointer(event, ref.current) })}
              onFocus={() => setHover({ key: group.key, x: plotW * 0.35, y: bandTop })}
              onBlur={() => setHover(null)}
            >
              <rect className="group-hit" x={0} y={y0 - 6} width={width} height={groupH + 10} rx={8} />
              <text className="group-label" x={0} y={y0 + 16}>
                {group.label}
              </text>
              {group.verdict && (
                <text className="group-verdict" x={width - 4} y={y0 + 16} textAnchor="end">
                  {group.verdict}
                </text>
              )}
              {ticks.map((tick) => (
                <line
                  key={tick}
                  className={x(tick) === 0 ? 'baseline' : 'grid'}
                  x1={x(tick)}
                  x2={x(tick)}
                  y1={bandTop - 3}
                  y2={bandTop + bandH + 3}
                />
              ))}
              {ALGOS.map((algo, k) => {
                const value = group.values[algo];
                const y = bandTop + k * (PB.bar + PB.gap);
                const w = value > 0 ? Math.max(2, x(value)) : 0;
                return (
                  <g key={algo}>
                    <path className={`bar fill-${algo}`} d={hBarPath(0, y, w, PB.bar)} />
                    <text className="bar-value" x={w + 7} y={y + PB.bar / 2} dominantBaseline="central">
                      {value > 0 ? format(value) : '—'}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}
        <g aria-hidden="true">
          {ticks.map((tick, index) => (
            <text
              key={tick}
              className="tick"
              x={x(tick)}
              y={plotBottom + 17}
              textAnchor={index === 0 ? 'start' : 'middle'}
            >
              {tickFormat(tick)}
            </text>
          ))}
        </g>
      </svg>
      <div className="axis-title">{axisLabel}</div>
      {hovered?.tip && (
        <ChartTooltip x={hover.x} y={hover.y} containerWidth={width}>
          <TipRows {...hovered.tip} />
        </ChartTooltip>
      )}
    </div>
  );
}

export function SpeedChart({ result, metric }) {
  const perSecond = metric === 'ops';
  return (
    <PairedBars
      groups={speedGroups(result, metric)}
      format={perSecond ? formatRate : formatMs}
      tickFormat={(tick) => (perSecond ? Math.round(tick).toLocaleString() : tickNumber(tick))}
      axisLabel={perSecond ? 'Operations per second' : 'Milliseconds per operation'}
      ariaLabel="Speed of each operation for ECDSA and ML-DSA-65"
    />
  );
}

export function SizeChart({ result }) {
  return (
    <PairedBars
      groups={sizeGroups(result)}
      format={formatBytes}
      tickFormat={(tick) => (tick === 0 ? '0' : `${tick.toLocaleString()} B`)}
      axisLabel="Bytes"
      ariaLabel="Key and signature sizes for ECDSA and ML-DSA-65"
    />
  );
}

/* ────────────────────────────────────────────────────────────────────
   Distribution: box plot + every measurement as a dot, shared axis
   ──────────────────────────────────────────────────────────────────── */

const DIST = { label: 24, band: 50, space: 14, axis: 24, right: 14 };
const jitter = (index) => ((index * 0.6180339887) % 1) - 0.5;

export function DistributionChart({ result, op }) {
  const [ref, width] = useElementWidth();
  const [hover, setHover] = useState(null);
  const series = ALGOS.map((algo) => {
    const times = result?.[algo]?.[`${op}_times`] || [];
    return { algo, times, q: quantiles(times) };
  });
  const { max, ticks } = linearTicks(Math.max(...series.map((s) => s.q.p99), 0) * 1.1);
  const plotW = Math.max(100, width - DIST.right);
  const x = linearScale(max, plotW);
  const rowH = DIST.label + DIST.band;
  const height = series.length * rowH + (series.length - 1) * DIST.space + DIST.axis;
  const plotBottom = height - DIST.axis;
  const hovered = hover && series.find((s) => s.algo === hover.algo);

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={`Spread of ${OP_LABELS[op]} times`}>
        {series.map((s, index) => {
          const y0 = index * (rowH + DIST.space);
          const bandTop = y0 + DIST.label;
          const cy = bandTop + DIST.band / 2;
          const outliers = s.times.filter((t) => t > max).length;
          const { q } = s;
          return (
            <g
              key={s.algo}
              className={`bar-group ${hover?.algo === s.algo ? 'active' : ''}`}
              tabIndex={0}
              aria-label={`${ALGO_LABELS[s.algo]}: median ${formatMs(q.median)}, middle half ${formatMs(q.p25)} to ${formatMs(q.p75)}`}
              onMouseMove={(event) => setHover({ algo: s.algo, ...pointer(event, ref.current) })}
              onFocus={() => setHover({ algo: s.algo, x: x(q.p75), y: cy })}
              onBlur={() => setHover(null)}
            >
              <rect className="group-hit" x={0} y={y0 - 6} width={width} height={rowH + 10} rx={8} />
              <rect className={`fill-${s.algo}`} x={0} y={y0 + 6} width={10} height={10} rx={3} />
              <text className="group-label" x={16} y={y0 + 15}>
                {ALGO_LABELS[s.algo]}
                <tspan className="group-sub" dx={8}>
                  median {formatMs(q.median)}
                </tspan>
              </text>
              {outliers > 0 && (
                <text className="group-verdict" x={width - 4} y={y0 + 15} textAnchor="end">
                  +{outliers} slower run{outliers > 1 ? 's' : ''} off-scale ▸
                </text>
              )}
              {ticks.map((tick) => (
                <line
                  key={tick}
                  className={tick === 0 ? 'baseline' : 'grid'}
                  x1={x(tick)}
                  x2={x(tick)}
                  y1={bandTop}
                  y2={bandTop + DIST.band}
                />
              ))}
              {s.times.map((t, j) =>
                t > max ? null : (
                  <circle
                    key={j}
                    className={`dot fill-${s.algo}`}
                    cx={x(t)}
                    cy={cy + jitter(j) * DIST.band * 0.78}
                    r={2.6}
                  />
                ),
              )}
              {q.n > 0 && (
                <g className="box">
                  <line className={`whisker stroke-${s.algo}`} x1={x(q.p5)} x2={x(Math.min(q.p95, max))} y1={cy} y2={cy} />
                  <line className={`whisker stroke-${s.algo}`} x1={x(q.p5)} x2={x(q.p5)} y1={cy - 7} y2={cy + 7} />
                  {q.p95 <= max && (
                    <line className={`whisker stroke-${s.algo}`} x1={x(q.p95)} x2={x(q.p95)} y1={cy - 7} y2={cy + 7} />
                  )}
                  <rect
                    className={`box-body box-${s.algo}`}
                    x={x(q.p25)}
                    y={cy - 11}
                    width={Math.max(3, x(q.p75) - x(q.p25))}
                    height={22}
                    rx={4}
                  />
                  <line className="median" x1={x(q.median)} x2={x(q.median)} y1={cy - 14} y2={cy + 14} />
                </g>
              )}
            </g>
          );
        })}
        <g aria-hidden="true">
          {ticks.map((tick, index) => (
            <text key={tick} className="tick" x={x(tick)} y={plotBottom + 17} textAnchor={index === 0 ? 'start' : 'middle'}>
              {tickNumber(tick)}
            </text>
          ))}
        </g>
      </svg>
      <div className="axis-title">Milliseconds per {OP_LABELS[op].toLowerCase()}</div>
      {hovered && (
        <ChartTooltip x={hover.x} y={hover.y} containerWidth={width}>
          <TipRows
            title={`${ALGO_LABELS[hovered.algo]} · ${OP_LABELS[op]} · ${hovered.q.n} runs`}
            rows={[
              ['Fastest', hovered.q.min],
              ['25th percentile', hovered.q.p25],
              ['Median', hovered.q.median],
              ['75th percentile', hovered.q.p75],
              ['95th percentile', hovered.q.p95],
              ['Slowest', hovered.q.max],
              ['Std deviation', hovered.q.std],
            ].map(([label, value]) => ({ label, values: [formatMs(value)] }))}
          />
        </ChartTooltip>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────
   Timeline: every run in order, both algorithms on one axis
   ──────────────────────────────────────────────────────────────────── */

const TL = { left: 46, right: 14, top: 12, bottom: 30, height: 230 };

const linePath = (values, xs, ys) =>
  values.map((v, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join('');

export function TimelineChart({ result, op }) {
  const [ref, width] = useElementWidth();
  const [index, setIndex] = useState(null);
  const series = ALGOS.map((algo) => {
    const times = result?.[algo]?.[`${op}_times`] || [];
    return { algo, times };
  });
  const n = Math.max(...series.map((s) => s.times.length), 0);
  const windowSize = Math.max(3, Math.round(n / 15));
  series.forEach((s) => {
    s.avg = movingAverage(s.times, windowSize);
  });
  const cap = Math.max(...series.map((s) => (s.times.length ? percentile(s.times, 98) : 0)), 0) * 1.15;
  const { max, ticks } = linearTicks(cap, 4);
  const plotW = Math.max(100, width - TL.left - TL.right);
  const plotH = TL.height - TL.top - TL.bottom;
  const xs = (i) => TL.left + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const ys = (v) => TL.top + plotH - (Math.min(v, max) / max) * plotH;
  const capped = series.reduce((sum, s) => sum + s.times.filter((t) => t > max).length, 0);
  const xTicks = n > 1 ? linearTicks(n, Math.max(2, Math.floor(plotW / 90))).ticks.filter((t) => t <= n).map((t) => Math.max(1, t)) : [1];

  const moveTo = (event) => {
    if (!n) return;
    const { x } = pointer(event, ref.current);
    const i = Math.round(((x - TL.left) / plotW) * (n - 1));
    setIndex(Math.max(0, Math.min(n - 1, i)));
  };
  const onKey = (event) => {
    if (!n) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      setIndex((prev) => Math.max(0, Math.min(n - 1, (prev ?? 0) + step)));
    }
  };

  return (
    <div className="chart" ref={ref}>
      <svg
        width={width}
        height={TL.height}
        role="img"
        aria-label={`Each ${OP_LABELS[op]} measurement in order. Use the arrow keys to step through runs.`}
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => setIndex((prev) => prev ?? 0)}
        onBlur={() => setIndex(null)}
        className="timeline-svg"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line className={tick === 0 ? 'baseline' : 'grid'} x1={TL.left} x2={TL.left + plotW} y1={ys(tick)} y2={ys(tick)} />
            <text className="tick" x={TL.left - 8} y={ys(tick)} textAnchor="end" dominantBaseline="central">
              {tickNumber(tick)}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <text key={tick} className="tick" x={xs(tick - 1)} y={TL.height - 10} textAnchor="middle">
            {tick}
          </text>
        ))}
        {series.map((s) => (
          <g key={s.algo}>
            <path className={`line-raw stroke-${s.algo}`} d={linePath(s.times, xs, ys)} />
            <path className={`line-avg stroke-${s.algo}`} d={linePath(s.avg, xs, ys)} />
          </g>
        ))}
        {index !== null && n > 0 && (
          <g className="crosshair">
            <line x1={xs(index)} x2={xs(index)} y1={TL.top} y2={TL.top + plotH} />
            {series.map((s) =>
              s.times[index] === undefined ? null : (
                <circle key={s.algo} className={`marker fill-${s.algo}`} cx={xs(index)} cy={ys(s.times[index])} r={4.5} />
              ),
            )}
          </g>
        )}
        <rect
          className="overlay"
          x={TL.left}
          y={TL.top}
          width={plotW}
          height={plotH}
          onMouseMove={moveTo}
          onMouseLeave={() => setIndex(null)}
        />
      </svg>
      <div className="axis-title">
        Run number{capped > 0 ? ` · ${capped} spike${capped > 1 ? 's' : ''} above ${tickNumber(max)} ms capped at the top` : ''}
      </div>
      <span className="axis-title-y" aria-hidden="true">
        ms
      </span>
      {index !== null && n > 0 && (
        <ChartTooltip x={xs(index)} y={TL.top + 20} containerWidth={width}>
          <TipRows
            title={`Run ${index + 1} of ${n}`}
            columns={['This run', `${windowSize}-run avg`]}
            rows={series.map((s) => ({
              algo: s.algo,
              shape: 'line',
              label: ALGO_LABELS[s.algo],
              values: [s.times[index] !== undefined ? formatMs(s.times[index]) : '—', s.avg[index] !== undefined ? formatMs(s.avg[index]) : '—'],
            }))}
          />
        </ChartTooltip>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────
   Server vs browser dumbbell (log scale)
   ──────────────────────────────────────────────────────────────────── */

const DB = { group: 24, text: 18, line: 22, space: 12, axis: 24, pad: 8 };

export function TargetDumbbell({ server, browser }) {
  const [ref, width] = useElementWidth();
  const [hover, setHover] = useState(null);
  const rows = targetRows(server, browser);
  const values = rows.flatMap((row) => [row.server, row.browser]).filter((v) => v > 0);
  const axis = values.length ? logTicks(Math.min(...values), Math.max(...values)) : { min: 0.01, max: 1, ticks: [0.01, 0.1, 1] };
  const plotW = Math.max(100, width - DB.pad * 2);
  const x = (v) => DB.pad + logScale(axis.min, axis.max, plotW)(v);
  const rowH = DB.text + DB.line;
  const groupH = DB.group + ALGOS.length * rowH;
  const height = OPS.length * groupH + (OPS.length - 1) * DB.space + DB.axis;
  const plotBottom = height - DB.axis;
  const hovered = hover && rows.find((row) => row.key === hover.key);

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label="Server versus browser time for each operation">
        {OPS.map((op, gi) => {
          const g0 = gi * (groupH + DB.space);
          return (
            <g key={op}>
              <text className="group-label" x={0} y={g0 + 16}>
                {OP_LABELS[op]}
              </text>
              {rows
                .filter((row) => row.op === op)
                .map((row, ri) => {
                  const r0 = g0 + DB.group + ri * rowH;
                  const cy = r0 + DB.text + DB.line / 2;
                  return (
                    <g
                      key={row.key}
                      className={`bar-group ${hover?.key === row.key ? 'active' : ''}`}
                      tabIndex={0}
                      aria-label={`${ALGO_LABELS[row.algo]} ${OP_LABELS[op]}: server ${formatMs(row.server)}, browser ${formatMs(row.browser)}, ${row.verdict}`}
                      onMouseMove={(event) => setHover({ key: row.key, ...pointer(event, ref.current) })}
                      onFocus={() => setHover({ key: row.key, x: x(Math.max(row.server, row.browser)), y: cy })}
                      onBlur={() => setHover(null)}
                    >
                      <rect className="group-hit" x={0} y={r0 - 2} width={width} height={rowH + 2} rx={6} />
                      <rect className={`fill-${row.algo}`} x={0} y={r0 + 4} width={9} height={9} rx={2.5} />
                      <text className="row-label" x={15} y={r0 + 12}>
                        {ALGO_LABELS[row.algo]}
                      </text>
                      <text className="group-verdict" x={width - 4} y={r0 + 12} textAnchor="end">
                        {row.verdict}
                      </text>
                      {axis.ticks.map((tick) => (
                        <line key={tick} className="grid" x1={x(tick)} x2={x(tick)} y1={cy - 9} y2={cy + 9} />
                      ))}
                      <line className="connector" x1={x(row.server)} x2={x(row.browser)} y1={cy} y2={cy} />
                      <circle className={`marker fill-${row.algo}`} cx={x(row.server)} cy={cy} r={5.5} />
                      <circle className={`marker-ring stroke-${row.algo}`} cx={x(row.browser)} cy={cy} r={5} />
                    </g>
                  );
                })}
            </g>
          );
        })}
        <g aria-hidden="true">
          {axis.ticks.map((tick) => (
            <text key={tick} className="tick" x={x(tick)} y={plotBottom + 17} textAnchor="middle">
              {tickNumber(tick)}
            </text>
          ))}
        </g>
      </svg>
      <div className="axis-title">Milliseconds per operation · log scale, so equal distances mean equal ratios</div>
      {hovered && (
        <ChartTooltip x={hover.x} y={hover.y} containerWidth={width}>
          <TipRows
            title={`${ALGO_LABELS[hovered.algo]} · ${OP_LABELS[hovered.op]}`}
            rows={[
              { key: 's', algo: hovered.algo, shape: 'dot', label: 'Server · liboqs', values: [formatMs(hovered.server)] },
              { key: 'b', algo: hovered.algo, shape: 'ring', label: 'Browser · JS', values: [formatMs(hovered.browser)] },
              { key: 'v', label: 'Difference', values: [hovered.verdict] },
            ]}
          />
        </ChartTooltip>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────
   Run-to-run change (diverging bars around 0%)
   ──────────────────────────────────────────────────────────────────── */

const CH = { text: 18, bar: 14, space: 10, axis: 26 };

const factorTick = (v) => `${Number((2 ** Math.abs(v)).toFixed(1))}×`;

/**
 * Change per operation on a symmetric ratio scale (log2), so "2× faster" and
 * "2× slower" are the same distance from the centre.
 */
export function ChangeChart({ rows }) {
  const [ref, width] = useElementWidth();
  const [hover, setHover] = useState(null);
  const logs = rows.map((row) => (row.factor > 0 ? Math.log2(row.factor) : 0));
  const span = Math.min(5, Math.max(1, Math.ceil(Math.max(...logs.map(Math.abs), 0) - 1e-9)));
  const step = span > 3 ? 2 : 1;
  const ticks = [];
  for (let v = -span; v <= span; v += 1) if (v % step === 0) ticks.push(v);
  const center = width / 2;
  const half = width / 2 - 4;
  const x = (v) => center + (Math.max(-span, Math.min(span, v)) / span) * half;
  const noise = Math.log2(1 + NOISE_PCT / 100);
  const rowH = CH.text + CH.bar;
  const height = rows.length * rowH + (rows.length - 1) * CH.space + CH.axis;
  const plotBottom = height - CH.axis;
  const hovered = hover && rows.find((row) => row.key === hover.key);

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label="Change in average time compared with the earlier run">
        <rect className="noise-band" x={x(-noise)} y={0} width={x(noise) - x(-noise)} height={plotBottom} />
        {ticks.map((tick) => (
          <line key={tick} className={tick === 0 ? 'baseline' : 'grid'} x1={x(tick)} x2={x(tick)} y1={0} y2={plotBottom} />
        ))}
        {rows.map((row, index) => {
          const y0 = index * (rowH + CH.space);
          const y = y0 + CH.text;
          const v = logs[index];
          const w = Math.abs(x(v) - center);
          const quiet = describeChange(row.factor) === 'within noise';
          return (
            <g
              key={row.key}
              className={`bar-group ${hover?.key === row.key ? 'active' : ''}`}
              tabIndex={0}
              aria-label={`${ALGO_LABELS[row.algo]} ${OP_LABELS[row.op]}: ${formatMs(row.before)} to ${formatMs(row.after)}, ${describeChange(row.factor)}`}
              onMouseMove={(event) => setHover({ key: row.key, ...pointer(event, ref.current) })}
              onFocus={() => setHover({ key: row.key, x: center, y })}
              onBlur={() => setHover(null)}
            >
              <rect className="group-hit" x={0} y={y0 - 3} width={width} height={rowH + 6} rx={6} />
              <rect className={`fill-${row.algo}`} x={0} y={y0 + 3} width={9} height={9} rx={2.5} />
              <text className="row-label" x={15} y={y0 + 11}>
                {ALGO_LABELS[row.algo]} · {OP_LABELS[row.op]}
              </text>
              <text className="group-verdict" x={width - 4} y={y0 + 11} textAnchor="end">
                {describeChange(row.factor)}
              </text>
              <path
                className={`bar fill-${row.algo} ${quiet ? 'muted-bar' : ''}`}
                d={v >= 0 ? hBarPath(center, y, Math.max(2, w), CH.bar) : hBarPathLeft(center, y, Math.max(2, w), CH.bar)}
              />
            </g>
          );
        })}
        <g aria-hidden="true">
          {ticks.map((tick) => (
            <text
              key={tick}
              className="tick"
              x={x(tick)}
              y={plotBottom + 17}
              textAnchor={tick === -span ? 'start' : tick === span ? 'end' : 'middle'}
            >
              {tick === 0 ? 'same' : factorTick(tick)}
            </text>
          ))}
        </g>
      </svg>
      <div className="axis-title axis-title-split">
        <span>◀ faster than before</span>
        <span>slower than before ▶</span>
      </div>
      {hovered && (
        <ChartTooltip x={hover.x} y={hover.y} containerWidth={width}>
          <TipRows
            title={`${ALGO_LABELS[hovered.algo]} · ${OP_LABELS[hovered.op]}`}
            rows={[
              { key: 'a', label: 'Earlier run', values: [formatMs(hovered.before)] },
              { key: 'b', label: 'This run', values: [formatMs(hovered.after)] },
              { key: 'c', label: 'Change', values: [describeChange(hovered.factor)] },
            ]}
          />
        </ChartTooltip>
      )}
    </div>
  );
}

