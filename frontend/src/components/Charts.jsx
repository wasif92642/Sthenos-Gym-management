import { useId } from 'react';

const niceMax = (v) => {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
};

/**
 * Minimal SVG bar chart. series: [{ key, className }]; data: [{ label, [key]: number }]
 * Pure SVG so it follows theme tokens and RTL without a chart library.
 */
export function BarChart({ data, series, height = 200, format = (n) => String(n), ariaLabel }) {
  const id = useId();
  const W = 600;
  const padL = 44; const padB = 24; const padT = 8;
  const H = height;
  const max = niceMax(Math.max(...data.flatMap((d) => series.map((s) => d[s.key] || 0)), 0));
  const plotW = W - padL; const plotH = H - padB - padT;
  const group = plotW / Math.max(data.length, 1);
  const barW = Math.min(26, (group * 0.62) / series.length);
  const allZero = data.every((d) => series.every((x) => !d[x.key]));
  const ticks = allZero ? [0] : [0, 0.5, 1];
  const every = data.length > 16 ? 3 : data.length > 8 ? 2 : 1;

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} preserveAspectRatio="none" style={{ height }}>
      <title id={id}>{ariaLabel}</title>
      {ticks.map((t) => {
        const y = padT + plotH - t * plotH;
        return (
          <g key={t}>
            <line className="gridline" x1={padL} x2={W} y1={y} y2={y} />
            <text x={padL - 8} y={y + 4} textAnchor="end">{format(max * t)}</text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const cx = padL + group * i + group / 2;
        return (
          <g key={d.label + i}>
            {series.map((s, si) => {
              const h = ((d[s.key] || 0) / max) * plotH;
              const x = cx - (series.length * barW) / 2 + si * barW + (si ? 2 : 0);
              return (
                <rect key={s.key} className={s.className} x={x} y={padT + plotH - h} width={barW - (series.length > 1 ? 2 : 0)} height={Math.max(h, d[s.key] ? 2 : 0)} rx="3">
                  <title>{`${d.label} · ${s.label || s.key}: ${format(d[s.key] || 0)}`}</title>
                </rect>
              );
            })}
            {i % every === 0 && <text x={cx} y={H - 6} textAnchor="middle">{d.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** Horizontal share bars (packages, expense categories). */
export function ShareBars({ rows, format }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="share-bars">
      {rows.map((r) => (
        <div key={r.label} className="share-row">
          <div className="share-head">
            <span>{r.label}</span>
            <span className="num muted">{r.caption ?? format(r.value)}</span>
          </div>
          <div className="progress"><span style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
