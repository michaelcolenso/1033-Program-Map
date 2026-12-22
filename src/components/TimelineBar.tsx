import { X } from 'lucide-react';
import { POLICY_MILESTONES } from '../../shared/fsc.js';
import type { YearlyTimelinePoint } from '../../shared/types.js';
import type { ThemeMode } from '../lib/colorScales.js';
import { formatCompactCurrency, formatNumber } from '../lib/format.js';

interface TimelineBarProps {
  open: boolean;
  timeline: YearlyTimelinePoint[];
  yearMin: number | null;
  yearMax: number | null;
  onChangeRange: (yearMin: number | null, yearMax: number | null) => void;
  onClose: () => void;
  theme: ThemeMode;
}

export function TimelineBar({
  open,
  timeline,
  yearMin,
  yearMax,
  onChangeRange,
  onClose,
  theme,
}: TimelineBarProps) {
  if (!open || timeline.length === 0) return null;

  const years = timeline.map((p) => p.year);
  const minAvail = years[0] ?? 1990;
  const maxAvail = years[years.length - 1] ?? 2026;
  const effMin = yearMin ?? minAvail;
  const effMax = yearMax ?? maxAvail;
  const hasFilter = yearMin !== null || yearMax !== null;

  const maxCost = Math.max(...timeline.map((p) => p.totalCost), 1);
  const width = 680;
  const height = 66;
  const padX = 12;
  const plotW = width - padX * 2;
  const barStep = plotW / timeline.length;
  const barW = Math.max(barStep - 3, 4);

  const combatColor = theme === 'dark' ? '#df4b2c' : '#9e2a2b';
  const totalColor = theme === 'dark' ? '#586274' : '#b8b2a5';
  const milestoneLine = theme === 'dark' ? 'rgba(237,235,230,0.34)' : 'rgba(24,24,27,0.28)';

  return (
    <section
      id="timeline-dock"
      className="timeline-dock"
      aria-label="Ship-Date Policy Timeline (1990–2026)"
    >
      <div className="timeline-dock-header">
        <div>
          <strong style={{ fontSize: '0.78rem' }}>Ship-Date Policy Timeline</strong>
          <span
            style={{
              marginLeft: 8,
              fontSize: '0.72rem',
              color: 'var(--ink-muted)',
            }}
          >
            Shows surviving inventory by ship date; returned or expired items are not included (red = DEMIL D/C).
          </span>
        </div>

        <div className="timeline-range-controls">
          <label htmlFor="select-year-min" className="visually-hidden">
            Start ship year
          </label>
          <select
            id="select-year-min"
            className="select-field"
            style={{ padding: '3px 8px', fontSize: '0.74rem' }}
            value={effMin}
            onChange={(e) => {
              const nextMin = Number(e.target.value);
              onChangeRange(nextMin, Math.max(nextMin, effMax));
            }}
          >
            {years.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          <span>–</span>
          <label htmlFor="select-year-max" className="visually-hidden">
            End ship year
          </label>
          <select
            id="select-year-max"
            className="select-field"
            style={{ padding: '3px 8px', fontSize: '0.74rem' }}
            value={effMax}
            onChange={(e) => {
              const nextMax = Number(e.target.value);
              onChangeRange(Math.min(effMin, nextMax), nextMax);
            }}
          >
            {years.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          {hasFilter && (
            <button
              id="btn-clear-timeline"
              type="button"
              className="btn-compact"
              style={{ padding: '3px 8px', fontSize: '0.72rem' }}
              onClick={() => onChangeRange(null, null)}
            >
              Reset
            </button>
          )}
          <button
            id="btn-close-timeline"
            type="button"
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={onClose}
            aria-label="Hide ship-date timeline"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height + 16}`}
        style={{ width: '100%', height: 74, display: 'block', overflow: 'visible' }}
        role="img"
        aria-label="Annual active inventory acquisition value by ship year"
      >
        {POLICY_MILESTONES.map((ms) => {
          const idx = timeline.findIndex((p) => p.year >= ms.year);
          if (idx < 0) return null;
          const x = padX + idx * barStep;
          return (
            <g key={ms.code}>
              <line
                x1={x}
                y1={0}
                x2={x}
                y2={height}
                stroke={milestoneLine}
                strokeDasharray="3 3"
                strokeWidth={1}
              />
            </g>
          );
        })}

        {timeline.map((pt, idx) => {
          const inRange = pt.year >= effMin && pt.year <= effMax;
          const x = padX + idx * barStep;
          const totalH = Math.max((pt.totalCost / maxCost) * (height - 8), pt.totalCost > 0 ? 2 : 0);
          const combatH = Math.max(
            (pt.combatCost / maxCost) * (height - 8),
            pt.combatCost > 0 ? 1.5 : 0,
          );
          const showTick =
            pt.year === minAvail ||
            (pt.year % 5 === 0 && pt.year <= 2020) ||
            pt.year === maxAvail;

          return (
            <g
              key={pt.year}
              style={{ cursor: 'pointer', opacity: inRange ? 1 : 0.24 }}
              onClick={() => {
                if (yearMin === pt.year && yearMax === pt.year) {
                  onChangeRange(null, null);
                } else {
                  onChangeRange(pt.year, pt.year);
                }
              }}
            >
              <title>
                {`${pt.year}: ${formatCompactCurrency(pt.totalCost)} (${formatNumber(pt.totalQty)} units; Combat DEMIL D/C ${formatCompactCurrency(pt.combatCost)})`}
              </title>
              <rect
                x={x}
                y={height - totalH}
                width={barW}
                height={totalH}
                rx={1.5}
                fill={totalColor}
              />
              <rect
                x={x}
                y={height - combatH}
                width={barW}
                height={combatH}
                rx={1.5}
                fill={combatColor}
              />
              {showTick && (
                <text
                  x={x + barW / 2}
                  y={height + 12}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  fill="var(--ink-muted)"
                >
                  {pt.year}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="timeline-milestones">
        {POLICY_MILESTONES.map((ms) => {
          const isActive = yearMin === ms.range[0] && yearMax === ms.range[1];
          return (
            <button
              key={ms.code}
              type="button"
              className={`milestone-btn ${isActive ? 'active' : ''}`}
              title={ms.summary}
              onClick={() =>
                isActive ? onChangeRange(null, null) : onChangeRange(ms.range[0], ms.range[1])
              }
            >
              {ms.code} ({ms.range[0]}–{ms.range[1]})
            </button>
          );
        })}
      </div>
    </section>
  );
}
