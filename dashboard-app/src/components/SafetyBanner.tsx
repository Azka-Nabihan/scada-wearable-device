import type { GlobalSafetySummary } from '../lib/sessionEngine';
import { resolveWorkerDisplay } from '../lib/workerRegistry';
import type { AlarmState, LinkStatus, TelemetryReading, WorkerProfile } from '../types/telemetry';
import {
  AlertTriangleIcon,
  RadioSignalOffIcon,
  ShieldCheckIcon,
  SirenActiveIcon,
  SirenMuteIcon,
  UsbIcon,
} from './Icons';

interface SafetyBannerProps {
  isConnected: boolean;
  selectedNodeId: number;
  selectedLinkStatus: LinkStatus;
  selectedAlarmState: AlarmState;
  selectedLatest: TelemetryReading | null;
  selectedElapsedSec: number | null;
  workers: WorkerProfile[];
  globalSafety: GlobalSafetySummary;
  isAudioMuted: boolean;
  onToggleAudio: () => void;
  onFocusNode: (nodeId: number) => void;
}

export function SafetyBanner({
  isConnected,
  selectedNodeId,
  selectedLinkStatus,
  selectedLatest,
  workers,
  globalSafety,
  isAudioMuted,
  onToggleAudio,
  onFocusNode,
}: SafetyBannerProps) {
  const formatNodeLabels = (ids: number[]) =>
    ids
      .map((id) => {
        const w = resolveWorkerDisplay(id, workers);
        return `${w.name} (#${id})`;
      })
      .join(', ');

  // Prioritas 1 (Lintas Semua Personel): Full Distress SOS (Glassmorphism #2)
  if (isConnected && globalSafety.hasAnySos) {
    const firstSosId = globalSafety.sosNodeIds[0];
    const isViewingSosNode = globalSafety.sosNodeIds.includes(selectedNodeId);

    return (
      <section aria-label="Status Keselamatan Personel">
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-[14px] border border-crit bg-crit/92 backdrop-blur-md text-surface px-4 sm:px-5 py-4 shadow-[0_10px_28px_rgba(244,41,2,0.28)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="p-2 rounded-lg bg-surface/18 text-surface shrink-0">
              <AlertTriangleIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-surface">
                DARURAT: FULL DISTRESS SOS AKTIF — {formatNodeLabels(globalSafety.sosNodeIds)}
              </h2>
              <p className="text-xs sm:text-sm text-surface/92">
                Personel henti gerak, tombol SOS ditekan, atau parameter mPSI/SpO2 melewati ambang kritis. Kirim tim evakuasi segera.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isViewingSosNode && firstSosId !== undefined && (
              <button
                type="button"
                onClick={() => onFocusNode(firstSosId)}
                className="inline-flex items-center justify-center min-h-10 px-3.5 py-2 rounded-lg bg-hi-vis text-ink font-bold text-sm hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface transition cursor-pointer"
              >
                Lihat Personel #{firstSosId}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleAudio}
              className="inline-flex items-center justify-center gap-2 min-h-10 px-4 py-2 rounded-lg bg-surface text-crit font-bold text-sm hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface transition cursor-pointer"
            >
              {isAudioMuted ? (
                <>
                  <SirenActiveIcon className="w-4 h-4" />
                  <span>Bunyikan Sirene Kembali</span>
                </>
              ) : (
                <>
                  <SirenMuteIcon className="w-4 h-4" />
                  <span>Akui &amp; Bisukan Sirene (Esc)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Prioritas 2 (Lintas Semua Personel): Komunikasi LoRa Terputus (>= 15 detik)
  if (isConnected && globalSafety.lostNodeIds.length > 0) {
    const firstLostId = globalSafety.lostNodeIds[0];
    const isViewingLost = globalSafety.lostNodeIds.includes(selectedNodeId);

    return (
      <section aria-label="Status Keselamatan Personel">
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-[14px] border-2 border-crit bg-red-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2 rounded-lg bg-crit text-surface shrink-0">
              <RadioSignalOffIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-red-950">
                PERINGATAN: KOMUNIKASI LORA TERPUTUS — {formatNodeLabels(globalSafety.lostNodeIds)}
              </h2>
              <p className="text-xs sm:text-sm text-red-900">
                Posko kehilangan sinyal lebih dari 15 detik. Periksa jarak jangkau, antena, atau kondisi personel di lapangan.
              </p>
            </div>
          </div>
          {!isViewingLost && firstLostId !== undefined && (
            <button
              type="button"
              onClick={() => onFocusNode(firstLostId)}
              className="inline-flex items-center justify-center min-h-10 px-3.5 py-2 rounded-lg bg-crit text-surface text-xs font-bold shrink-0 cursor-pointer"
            >
              Lihat Personel #{firstLostId}
            </button>
          )}
        </div>
      </section>
    );
  }

  // Prioritas 3 (Lintas Semua Personel): Parameter Fisiologis Kritis
  if (isConnected && globalSafety.critNodeIds.length > 0) {
    const firstCritId = globalSafety.critNodeIds[0];
    const isViewingCrit = globalSafety.critNodeIds.includes(selectedNodeId);

    return (
      <section aria-label="Status Keselamatan Personel">
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-[14px] border-2 border-crit bg-red-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2 rounded-lg bg-crit text-surface shrink-0">
              <AlertTriangleIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-red-950">
                PERINGATAN KRITIS: PARAMETER MELEWATI AMBANG AMAN — {formatNodeLabels(globalSafety.critNodeIds)}
              </h2>
              <p className="text-xs sm:text-sm text-red-900">
                Segera evaluasi kondisi personel dan siapkan tim rotasi atau evakuasi.
              </p>
            </div>
          </div>
          {!isViewingCrit && firstCritId !== undefined && (
            <button
              type="button"
              onClick={() => onFocusNode(firstCritId)}
              className="inline-flex items-center justify-center min-h-10 px-3.5 py-2 rounded-lg bg-crit text-surface text-xs font-bold shrink-0 cursor-pointer"
            >
              Lihat Personel #{firstCritId}
            </button>
          )}
        </div>
      </section>
    );
  }

  // Prioritas 4 (Lintas Semua Personel): Pre-Alarm PASS
  if (isConnected && globalSafety.preNodeIds.length > 0) {
    const firstPreId = globalSafety.preNodeIds[0];
    const isViewingPre = globalSafety.preNodeIds.includes(selectedNodeId);

    return (
      <section aria-label="Status Keselamatan Personel">
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-[14px] border border-warn bg-amber-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2 rounded-lg bg-warn text-surface shrink-0">
              <AlertTriangleIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-amber-950">
                STATUS: PRE-ALARM (DIAM &ge;15 DETIK) — {formatNodeLabels(globalSafety.preNodeIds)}
              </h2>
              <p className="text-xs sm:text-sm text-amber-900">
                Menunggu gerakan pembatalan dari perangkat atau eskalasi otomatis ke SOS.
              </p>
            </div>
          </div>
          {!isViewingPre && firstPreId !== undefined && (
            <button
              type="button"
              onClick={() => onFocusNode(firstPreId)}
              className="inline-flex items-center justify-center min-h-10 px-3.5 py-2 rounded-lg bg-warn text-surface text-xs font-bold shrink-0 cursor-pointer"
            >
              Lihat Personel #{firstPreId}
            </button>
          )}
        </div>
      </section>
    );
  }

  // Prioritas 5 (Lintas Semua Personel): Beban Fisiologis Meningkat
  if (isConnected && globalSafety.warnNodeIds.length > 0) {
    const firstWarnId = globalSafety.warnNodeIds[0];
    const isViewingWarn = globalSafety.warnNodeIds.includes(selectedNodeId);

    return (
      <section aria-label="Status Keselamatan Personel">
        <div
          role="status"
          className="rounded-[14px] border border-warn bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-1.5 rounded-lg bg-warn text-surface shrink-0">
              <AlertTriangleIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                STATUS: WASPADA — BEBAN FISIOLOGIS MENINGKAT ({formatNodeLabels(globalSafety.warnNodeIds)})
              </h2>
              <p className="text-xs sm:text-sm text-amber-900">
                Pantau hidrasi personel dan pertimbangkan rotasi atau jeda pendinginan.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isViewingWarn && firstWarnId !== undefined && (
              <button
                type="button"
                onClick={() => onFocusNode(firstWarnId)}
                className="inline-flex items-center justify-center min-h-9 px-3 py-1.5 rounded-lg bg-warn text-surface text-xs font-bold cursor-pointer"
              >
                Lihat #{firstWarnId}
              </button>
            )}
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-xs font-semibold">
              WASPADA
            </span>
          </div>
        </div>
      </section>
    );
  }

  // Prioritas 6: Belum terhubung atau menunggu paket pertama
  if (!isConnected) {
    return (
      <section aria-label="Status Keselamatan Personel">
        <div
          role="status"
          className="rounded-[14px] border border-subtle bg-surface px-4 py-3 flex items-start sm:items-center gap-3"
        >
          <div className="p-1.5 rounded-lg bg-canvas text-ink-muted shrink-0">
            <UsbIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-ink">
              BASE STATION BELUM TERHUBUNG
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Colok ESP32 Receiver ke USB laptop (tutup Serial Monitor Arduino IDE), lalu klik Hubungkan USB LoRa.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (selectedLinkStatus === 'WAITING') {
    const activeWorker = resolveWorkerDisplay(selectedNodeId, workers);
    return (
      <section aria-label="Status Keselamatan Personel">
        <div
          role="status"
          className="rounded-[14px] border border-subtle bg-surface px-4 py-3 flex items-start sm:items-center gap-3"
        >
          <div className="p-1.5 rounded-lg bg-hi-vis/45 text-ink shrink-0">
            <ShieldCheckIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-ink">
              PORT SERIAL AKTIF (115200 BAUD) — MENUNGGU PAKET DARI {activeWorker.name.toUpperCase()} (#{selectedNodeId})
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Mendengarkan transmisi LoRa 433 MHz. Pastikan perangkat wearable menyala dengan Node ID #{selectedNodeId}.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // Prioritas 7: Semua Personel Aman
  return (
    <section aria-label="Status Keselamatan Personel">
      <div
        role="status"
        className="rounded-[14px] border border-subtle bg-surface px-4 py-3 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg bg-hi-vis text-ink shrink-0">
            <ShieldCheckIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-ink">STATUS: NORMAL (SAFE)</h2>
            <p className="text-xs sm:text-sm text-ink-muted">
              Seluruh personel dalam batas aman. Personel terpilih {selectedLatest?.stat === 'MOVE' ? 'bergerak aktif' : 'stabil'}.
            </p>
          </div>
        </div>
        <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-emerald-50 text-safe font-mono text-xs font-semibold">
          PASS SIAGA
        </span>
      </div>
    </section>
  );
}
