import { useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { ALGO_LABELS } from '../../lib/benchStats';

/* Shared presentational pieces for the benchmark charts: tooltip, legend,
   chart/table card and table helpers. Maths lives in lib/chartMath.js. */

/** HTML tooltip anchored to a point inside a relatively positioned chart. */
export function ChartTooltip({ x, y, containerWidth, children }) {
  const flip = x > containerWidth * 0.55;
  const style = flip ? { right: containerWidth - x + 14, top: y } : { left: x + 14, top: y };
  return (
    <div className="chart-tip" style={style} role="presentation">
      {children}
    </div>
  );
}

/** Tooltip body: a title and one row per series. */
export function TipRows({ title, columns, rows }) {
  return (
    <>
      {title && <div className="chart-tip-title">{title}</div>}
      <table>
        {columns && (
          <thead>
            <tr>
              <th />
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row) => (
            <tr key={row.key || row.label}>
              <th scope="row">
                {row.algo && <i className={`key key-${row.shape || 'bar'} key-${row.algo}`} />}
                {row.label}
              </th>
              {row.values.map((value, index) => (
                <td key={index}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** Legend: identity never relies on colour alone, every key has a label. */
export function Legend({ items = [{ algo: 'ecdsa' }, { algo: 'mldsa' }], note }) {
  return (
    <div className="chart-legend">
      {items.map((item) => (
        <span key={`${item.algo || ''}-${item.label || ''}-${item.shape || 'bar'}`}>
          <i className={`key key-${item.shape || 'bar'} ${item.algo ? `key-${item.algo}` : 'key-neutral'}`} />
          {item.label || ALGO_LABELS[item.algo]}
        </span>
      ))}
      {note && <span className="chart-legend-note">{note}</span>}
    </div>
  );
}

/**
 * Panel with a heading, optional controls, and a Chart / Table switch so the
 * exact numbers are always one click away (and available to screen readers).
 */
export function ChartCard({ eyebrow, title, subtitle, tools, legend, table, footnote, children, className = '' }) {
  const [mode, setMode] = useState('chart');
  return (
    <section className={`panel chart-card ${className}`}>
      <div className="chart-card-head">
        <div className="chart-card-titles">
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h2>{title}</h2>
          {subtitle && <p className="chart-card-subtitle">{subtitle}</p>}
        </div>
        <div className="chart-card-tools">
          {tools}
          {table && (
            <div className="segmented segmented-icons" role="group" aria-label={`${title}: view as`}>
              <button
                type="button"
                className={mode === 'chart' ? 'active' : ''}
                aria-pressed={mode === 'chart'}
                onClick={() => setMode('chart')}
                title="Chart"
              >
                <BarChart3 size={14} /> <span className="sr-only-sm">Chart</span>
              </button>
              <button
                type="button"
                className={mode === 'table' ? 'active' : ''}
                aria-pressed={mode === 'table'}
                onClick={() => setMode('table')}
                title="Table"
              >
                <Table2 size={14} /> <span className="sr-only-sm">Table</span>
              </button>
            </div>
          )}
        </div>
      </div>
      {mode === 'chart' ? (
        <>
          {legend}
          {children}
        </>
      ) : (
        <div className="table-wrap">{table}</div>
      )}
      {footnote && <p className="chart-footnote">{footnote}</p>}
    </section>
  );
}

/** Simple data table used by every chart's Table view. */
export function DataTable({ columns, rows }) {
  return (
    <table className="data-table bench-table">
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column}>{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            {row.cells.map((cell, index) => (
              <td key={index}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Algorithm label with its colour key, for table cells. */
export function AlgoCell({ algo, shape = 'bar' }) {
  return (
    <span className="algo-cell">
      <i className={`key key-${shape} key-${algo}`} />
      {ALGO_LABELS[algo]}
    </span>
  );
}
