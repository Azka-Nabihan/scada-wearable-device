import type { ReactNode } from 'react';

interface SensorCardProps {
  title: string;
  icon?: ReactNode;
  sensorModel: string;
  value: string;
  unit: string;
  targetRange: string;
  statusText: string;
  severity: 'idle' | 'safe' | 'warn' | 'crit';
  isStale: boolean;
}

export function SensorCard({
  title,
  icon,
  sensorModel,
  value,
  unit,
  targetRange,
  statusText,
  severity,
  isStale,
}: SensorCardProps) {
  const borderClass =
    severity === 'crit'
      ? 'border-2 border-crit bg-red-50/35'
      : severity === 'warn'
        ? 'border border-warn bg-surface'
        : 'border border-subtle bg-surface';

  const statusColor =
    severity === 'crit'
      ? 'text-crit font-semibold'
      : severity === 'warn'
        ? 'text-warn font-semibold'
        : severity === 'safe'
          ? 'text-safe font-medium'
          : 'text-ink-muted';

  return (
    <article
      className={`rounded-[14px] p-4 flex flex-col justify-between gap-3 transition-opacity ${borderClass} ${isStale ? 'opacity-60' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {icon && <span className="text-ink-muted shrink-0">{icon}</span>}
          <span>{title}</span>
        </span>
        <span className="px-1.5 py-0.5 rounded bg-canvas border border-subtle font-mono text-[11px] font-medium text-ink-muted">
          {sensorModel}
        </span>
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className="text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight text-ink">
          {value}
        </span>
        <span className="text-xs sm:text-sm font-medium text-ink-muted">{unit}</span>
      </div>

      <div className="pt-2.5 border-t border-subtle flex flex-col gap-0.5 text-xs">
        <span className={statusColor}>{statusText}</span>
        <span className="text-ink-muted font-mono text-[11px]">{targetRange}</span>
      </div>
    </article>
  );
}
