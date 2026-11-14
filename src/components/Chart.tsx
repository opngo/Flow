import { Tooltip } from 'recharts';

/**
 * Re-exported so call sites import the tooltip from one place.
 *
 * It has to stay a *direct* child of `<BarChart>` / `<LineChart>` /
 * `<PieChart>`: Recharts finds its tooltip by walking its own `children` for an
 * element whose type is `Tooltip`, and it does not look inside other
 * components. A `<ChartTip />` wrapper renders the same thing and is silently
 * ignored — no tooltip at all, and no error to explain it. Hence props, not a
 * component.
 */
export { Tooltip };

/**
 * Charts, in the app's own clothes.
 *
 * Recharts ships a default hover cursor of `#ccc` and a tooltip with a white
 * box and a border. On a dark surface that grey band is the loudest thing on
 * the page — it reads as a bug, not as a highlight — and the tooltip looks like
 * a form control that fell onto the chart. Everything here exists so a chart
 * answers the pointer in the same language as the rest of the interface: a
 * tint of the accent, a soft card, and numbers that snap to the cursor instead
 * of gliding after it.
 */

/** Keys are what the data is called; the tooltip should say what it means. */
const LABELS: Record<string, string> = {
  pct: 'Grade', avg: 'Average', target: 'Target', weightPct: 'Weight', value: 'Value',
  minutes: 'Minutes', score: 'Score', max: 'Out of', done: 'Done', total: 'Total',
  focus: 'Focus', count: 'Count', sessions: 'Sessions', hours: 'Hours',
};

const pretty = (key?: string | number, fallback?: string | number) => {
  if (key != null && LABELS[String(key)]) return LABELS[String(key)];
  if (fallback != null && String(fallback) !== String(key)) return String(fallback);
  const raw = String(key ?? '');
  /* `focusMinutes` reads better as `Focus minutes` than as a key. */
  return raw ? raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()) : '';
};

export type TipItem = {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
};

export type ChartTipContentProps = {
  active?: boolean;
  payload?: TipItem[];
  label?: string | number;
  /** Rendered after every value, e.g. `%` or ` min`. */
  unit?: string;
  /** Rounds long decimals; three are never useful on a chart. */
  digits?: number;
  /** Text for the cursor's own key, when the series name is not wanted. */
  heading?: string;
};

/** The tooltip card itself. No border, no arrow, no transition of its own. */
export function ChartTipContent({ active, payload, label, unit = '', digits = 1, heading }: ChartTipContentProps) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value != null);
  if (!rows.length) return null;
  return (
    <div
      className="pointer-events-none min-w-[104px] rounded-[11px] px-2.5 py-2 text-[11px]"
      style={{
        background: 'color-mix(in srgb, var(--surface-2) 94%, transparent)',
        boxShadow: '0 10px 26px -12px rgba(0,0,0,0.55), inset 0 0 0 1px color-mix(in srgb, var(--text) 7%, transparent)',
        backdropFilter: 'blur(10px)',
        color: 'var(--text)',
      }}
    >
      <div className="mb-1 truncate text-[10px] font-medium" style={{ color: 'var(--text-faint)' }}>
        {heading ?? label}
      </div>
      {rows.map((row, i) => {
        const value = typeof row.value === 'number' ? Number(row.value.toFixed(digits)) : row.value;
        return (
          <div key={`${row.dataKey ?? i}`} className="flex items-center gap-1.5 leading-[1.5]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: row.color ?? 'var(--accent)' }} />
            {rows.length > 1 && (
              <span className="flex-1 truncate" style={{ color: 'var(--text-muted)' }}>{pretty(row.dataKey, row.name)}</span>
            )}
            <span className="num ml-auto tabular-nums font-medium">{value}{unit}</span>
          </div>
        );
      })}
    </div>
  );
}

export type ChartTipProps = ChartTipContentProps & {
  /**
   * `bar` washes the hovered column with 7% accent — the same weight as a
   * hovered row in a list. `line` drops a thin accent rule at the cursor.
   */
  cursor?: 'bar' | 'line' | 'none';
  /** Horizontal offset from the pointer, in pixels. */
  offset?: number;
  /** Prefix every row's value, e.g. a currency symbol. */
  prefix?: string;
};

/**
 * The props every `<Tooltip>` in the app gets.
 *
 * `isAnimationActive={false}` and `animationDuration={0}` are the fix for the
 * lag: by default Recharts eases the tooltip box toward each new pointer
 * position, so at speed the card trails the cursor by a third of a second and
 * never quite arrives. Snapping is what makes it feel attached.
 *
 * Usage: `<Tooltip {...tipProps({ cursor: 'bar', unit: '%' })} />`.
 */
export function tipProps({ cursor = 'bar', offset = 12, ...rest }: ChartTipProps = {}) {
  return {
    cursor:
      cursor === 'none'
        ? false
        : cursor === 'line'
          ? { stroke: 'var(--accent)', strokeOpacity: 0.4, strokeWidth: 1, strokeDasharray: '3 3' }
          : { fill: 'var(--accent)', fillOpacity: 0.07, radius: 8 },
    content: <ChartTipContent {...rest} />,
    animationDuration: 0,
    isAnimationActive: false,
    offset,
    allowEscapeViewBox: { x: false, y: true },
    wrapperStyle: { outline: 'none', zIndex: 6, pointerEvents: 'none' as const },
    /* A null value is a gap in the line, not a zero: dropping it stops the
       tooltip claiming a subject scored 0 on a day it had no marks. */
    filterNull: true,
  };
}

/** Axis text that matches the rest of the chrome: small, faint, no ticks. */
export const chartTick = { fontSize: 10, fill: 'var(--text-faint)' } as const;
/** Grid lines that read as paper, not as borders. */
export const chartGridStroke = 'color-mix(in srgb, var(--text-faint) 16%, transparent)';
