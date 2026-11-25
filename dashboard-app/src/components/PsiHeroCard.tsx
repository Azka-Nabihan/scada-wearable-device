import { MODEL_WEIGHTS } from '../lib/aiEngine';
import type { AiTrajectoryStatus, RiskTag } from '../types/telemetry';

interface PsiHeroCardProps {
  psi: number | null;
  psiTag: RiskTag | null;
  aiStatus: AiTrajectoryStatus;
  isStale: boolean;
}

export function PsiHeroCard({ psi, psiTag, aiStatus, isStale }: PsiHeroCardProps) {
  const isCrit = psi !== null && psi >= 6.5;
  const isWarn = psi !== null && !isCrit && psi >= 3.0;

  const cardSurface = isCrit
    ? 'border-2 border-crit bg-red-50/45'
    : isWarn
      ? 'border border-warn bg-surface'
      : 'border border-subtle bg-surface';

  const barColor = isCrit ? 'bg-crit' : isWarn ? 'bg-warn' : 'bg-safe';
  const tagBadge = (() => {
    if (psiTag === 'CRIT') return { text: 'CRIT', cls: 'bg-crit text-surface' };
    if (psiTag === 'WARN') return { text: 'WARN', cls: 'bg-amber-100 text-amber-900' };
    if (psiTag === 'SAFE') return { text: 'SAFE', cls: 'bg-emerald-50 text-safe' };
    return { text: 'IDLE', cls: 'bg-slate-100 text-ink-muted' };
  })();

  const statusText = (() => {
    if (psi === null) return 'Menunggu paket telemetri untuk kalkulasi mPSI...';
    if (psi >= 6.5) return 'Strain Kritis (>= 6.5) — Risiko heat stroke / kolaps';
    if (psi >= 3.0) return 'Beban Termal & Kardiovaskular Meningkat (3.0 - 6.4)';
    return 'Beban Fisiologis Aman (< 3.0)';
  })();

  const aiBadge = (() => {
    if (aiStatus.phase === 'IDLE') {
      return { text: 'MENUNGGU', conf: '--%', cls: 'bg-slate-100 text-ink-muted', title: '' };
    }
    if (aiStatus.phase === 'CALIBRATING') {
      return {
        text: `KALIBRASI (${aiStatus.samples}/${aiStatus.required})`,
        conf: '--%',
        cls: 'bg-slate-100 text-ink',
        title: 'Mengumpulkan minimal 10 sampel dan baseline awal pekerja',
      };
    }
    if (aiStatus.phase === 'UNAVAILABLE') {
      return { text: 'MODEL N/A', conf: '--%', cls: 'bg-slate-100 text-ink-muted', title: '' };
    }

    const { label, confidence, probs } = aiStatus.prediction;
    const probDetails = MODEL_WEIGHTS.labels
      .map((lbl, idx) => `${lbl}: ${(probs[idx] * 100).toFixed(1)}%`)
      .join(' | ');

    if (label === 'ACTIVE_STRAIN') {
      return {
        text: 'BEBAN AKTIF',
        conf: `${Math.round(confidence * 100)}%`,
        cls: 'bg-amber-100 text-amber-900',
        title: `Model Tren Kondisi Fisik (MLP 11-32-16-3) — ${probDetails}`,
      };
    }
    if (label === 'RECOVERY') {
      return {
        text: 'PEMULIHAN',
        conf: `${Math.round(confidence * 100)}%`,
        cls: 'bg-emerald-50 text-safe',
        title: `Model Tren Kondisi Fisik (MLP 11-32-16-3) — ${probDetails}`,
      };
    }
    return {
      text: 'ISTIRAHAT NORMAL',
      conf: `${Math.round(confidence * 100)}%`,
      cls: 'bg-hi-vis text-ink',
      title: `Model Tren Kondisi Fisik (MLP 11-32-16-3) — ${probDetails}`,
    };
  })();

  const meterPercent = psi !== null ? Math.min(100, Math.max(0, (psi / 10) * 100)) : 0;

  return (
    <article
      className={`rounded-[14px] p-4 sm:p-5 flex flex-col justify-between gap-4 transition-opacity ${cardSurface} ${isStale ? 'opacity-60' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-ink-muted">
          BEBAN FISIOLOGIS (mPSI)
        </span>
        <span className={`px-2 py-0.5 rounded font-mono text-xs font-bold ${tagBadge.cls}`}>
          {tagBadge.text}
        </span>
      </div>

      {/* Main Numeric Readout + Threshold Meter */}
      <div className="space-y-2.5">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight text-ink">
            {psi !== null ? psi.toFixed(1) : '--'}
          </span>
          <span className="text-sm font-mono text-ink-muted">/ 10.0</span>
        </div>

        <div className="relative w-full h-2.5 rounded-full bg-slate-200 overflow-hidden" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-all duration-150 ${barColor}`}
            style={{ width: `${meterPercent}%` }}
          />
          {/* Penanda ambang 3.0 (30%) dan 6.5 (65%) */}
          <span className="absolute top-0 bottom-0 left-[30%] w-0.5 bg-surface/90" />
          <span className="absolute top-0 bottom-0 left-[65%] w-0.5 bg-surface/90" />
        </div>

        <div className="flex justify-between text-[11px] font-mono tabular-nums text-ink-muted">
          <span>0 Aman</span>
          <span>3.0 Waspada</span>
          <span>6.5 Kritis</span>
          <span>10</span>
        </div>
      </div>

      {/* Tren Kondisi Fisik Row */}
      <div
        title={aiBadge.title}
        className="pt-3 border-t border-subtle flex flex-wrap items-center justify-between gap-2"
      >
        <div>
          <span className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
            Tren Kondisi Fisik
          </span>
          <p className="text-xs text-ink-muted">{statusText}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 rounded text-xs font-semibold ${aiBadge.cls}`}>
            {aiBadge.text}
          </span>
          <span className="font-mono tabular-nums text-xs font-semibold text-ink">
            {aiBadge.conf}
          </span>
        </div>
      </div>
    </article>
  );
}
