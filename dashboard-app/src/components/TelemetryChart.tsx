import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChartRangeMinutes, HistoryPoint } from '../types/telemetry';

interface TelemetryChartProps {
  history: HistoryPoint[];
  workerLabel: string;
}

const RANGE_OPTIONS: ChartRangeMinutes[] = [1, 5, 15, 30];
const HR_MIN = 40;
const HR_MAX = 180;
const PSI_MAX = 10;

export function TelemetryChart({ history, workerLabel }: TelemetryChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rangeMinutes, setRangeMinutes] = useState<ChartRangeMinutes>(1);

  const visibleHistory = useMemo(() => {
    if (history.length === 0) return [];
    const lastTs = history[history.length - 1].tsMs;
    const cutoffTs = lastTs - rangeMinutes * 60_000;
    return history.filter((pt) => pt.tsMs >= cutoffTs);
  }, [history, rangeMinutes]);

  const latestPsi = visibleHistory.length > 0 ? visibleHistory[visibleHistory.length - 1].psi : 0;
  const psiLegendBorderClass =
    latestPsi >= 6.5
      ? 'border-crit'
      : latestPsi >= 3.0
        ? 'border-warn'
        : 'border-safe';

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const width = rect.width;
      const height = rect.height;
      ctx.clearRect(0, 0, width, height);

      const padL = 40;
      const padR = 38;
      const padT = 16;
      const padB = 28;
      const plotW = Math.max(40, width - padL - padR);
      const plotH = Math.max(40, height - padT - padB);
      const innerPadY = 4;
      const innerPlotH = Math.max(24, plotH - innerPadY * 2);
      const psiToY = (psiVal: number) =>
        padT + plotH - innerPadY - (Math.max(0, Math.min(PSI_MAX, psiVal)) / PSI_MAX) * innerPlotH;

      // Grid horizontal BPM (40..180)
      ctx.lineWidth = 1;
      ctx.font = '11px "IBM Plex Mono", ui-monospace, monospace';
      const ySteps = [40, 80, 120, 160];

      for (const bpm of ySteps) {
        const y = padT + plotH - ((bpm - HR_MIN) / (HR_MAX - HR_MIN)) * plotH;
        ctx.strokeStyle = '#E2E5EC';
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.textAlign = 'right';
        ctx.fillText(String(bpm), padL - 6, y + 3);
      }

      // Label sumbu kanan mPSI (0.0, 3.0, 6.5, 10)
      const psiTicks: Array<{ val: number; label: string; color: string; stroke?: string }> = [
        { val: 0.0, label: '0.0', color: '#475569' },
        { val: 3.0, label: '3.0', color: '#D97706', stroke: 'rgba(217, 119, 6, 0.45)' },
        { val: 6.5, label: '6.5', color: '#F42902', stroke: 'rgba(244, 41, 2, 0.45)' },
        { val: 10.0, label: '10', color: '#475569' },
      ];
      for (const tick of psiTicks) {
        const y = psiToY(tick.val);
        if (tick.stroke) {
          ctx.save();
          ctx.strokeStyle = tick.stroke;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(padL + plotW, y);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = tick.color;
        ctx.textAlign = 'left';
        ctx.fillText(tick.label, padL + plotW + 6, y + 3);
      }

      // Frame border
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(padL, padT, plotW, plotH);

      if (visibleHistory.length < 2) {
        ctx.fillStyle = '#475569';
        ctx.font = '12px "Barlow", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          'Menunggu minimal 2 paket telemetri untuk menampilkan kurva tren...',
          padL + plotW / 2,
          padT + plotH / 2,
        );
        return;
      }

      const last = visibleHistory[visibleHistory.length - 1];
      const windowSpanMs = rangeMinutes * 60_000;
      const windowStartTs = last.tsMs - windowSpanMs;
      const tsToX = (tsMs: number) => {
        const ratio = Math.max(0, Math.min(1, (tsMs - windowStartTs) / windowSpanMs));
        return padL + ratio * plotW;
      };

      const firstX = tsToX(visibleHistory[0].tsMs);
      const lastX = tsToX(last.tsMs);

      // Kurva 1: Heart Rate (Ink #0F172A solid)
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      visibleHistory.forEach((pt, idx) => {
        const x = tsToX(pt.tsMs);
        const clampedHr = Math.max(HR_MIN, Math.min(HR_MAX, pt.hr));
        const y = padT + plotH - ((clampedHr - HR_MIN) / (HR_MAX - HR_MIN)) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Kurva 2: mPSI
      const psiCurveColor =
        last.psi >= 6.5 ? '#F42902' : last.psi >= 3.0 ? '#D97706' : '#059669';
      ctx.save();
      ctx.strokeStyle = psiCurveColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      visibleHistory.forEach((pt, idx) => {
        const x = tsToX(pt.tsMs);
        const y = psiToY(pt.psi);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();

      // Titik pembacaan HR terakhir
      const lastHrY =
        padT + plotH - ((Math.max(HR_MIN, Math.min(HR_MAX, last.hr)) - HR_MIN) / (HR_MAX - HR_MIN)) * plotH;

      ctx.fillStyle = '#B3FD00';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(lastX, lastHrY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Penanda titik awal & akhir pada sumbu X sejajar dengan posisi kurva sebenarnya
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(firstX, padT + plotH);
      ctx.lineTo(firstX, padT + plotH + 4);
      ctx.moveTo(lastX, padT + plotH);
      ctx.lineTo(lastX, padT + plotH + 4);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(last.time, lastX, height - 6);

      if (lastX - firstX >= 90) {
        ctx.textAlign = firstX - padL < 36 ? 'left' : 'center';
        ctx.fillText(visibleHistory[0].time, firstX, height - 6);
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    return () => observer.disconnect();
  }, [visibleHistory, rangeMinutes]);

  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-ink">
            Arah Beban Kerja: {workerLabel} ({rangeMinutes} Menit Terakhir)
          </h3>
          <p className="text-xs text-ink-muted">
            Sumbu kiri: HR (BPM) · Sumbu kanan: mPSI · Sumbu bawah: Waktu sampel ({visibleHistory.length} titik)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Rentang waktu grafik"
            className="inline-flex rounded-lg border border-subtle bg-canvas p-0.5 text-xs font-mono"
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = rangeMinutes === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRangeMinutes(opt)}
                  className={`px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                    active ? 'bg-hi-vis text-ink' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt}m
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs font-medium text-ink">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-ink inline-block" aria-hidden="true" />
              HR
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-3.5 h-0.5 border-t-2 border-dashed ${psiLegendBorderClass} inline-block`}
                aria-hidden="true"
              />
              mPSI
            </span>
          </div>
        </div>
      </div>

      <div ref={containerRef} className="w-full h-[250px] sm:h-[280px]">
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          role="img"
          aria-label={`Grafik tren denyut jantung dan indeks beban fisiologis mPSI selama ${rangeMinutes} menit terakhir`}
        />
      </div>
    </div>
  );
}
