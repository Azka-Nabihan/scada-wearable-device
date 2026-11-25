import type { DemoMode, LinkStatus } from '../types/telemetry';
import { UsbIcon } from './Icons';

interface CommandHeaderProps {
  isConnected: boolean;
  isDemoPreview: boolean;
  demoMode: DemoMode | null;
  isSerialSupported: boolean;
  linkStatus: LinkStatus;
  nodeName: string;
  activeWorkerCount: number;
  rssi: number | null;
  snr: number | null;
  totalPackets: number;
  elapsedSec: number | null;
  connectionError: string | null;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function CommandHeader({
  isConnected,
  isDemoPreview,
  demoMode,
  isSerialSupported,
  linkStatus,
  nodeName,
  activeWorkerCount,
  rssi,
  snr,
  totalPackets,
  elapsedSec,
  connectionError,
  onConnect,
  onDisconnect,
}: CommandHeaderProps) {
  const linkBadge = (() => {
    switch (linkStatus) {
      case 'LIVE':
        return {
          label: isDemoPreview ? `DEMO · ${demoMode?.toUpperCase()}` : 'LIVE',
          cls: 'bg-hi-vis text-ink font-semibold',
        };
      case 'UNSTABLE':
        return { label: 'TIDAK STABIL', cls: 'bg-amber-100 text-amber-900 font-semibold' };
      case 'LOST':
        return { label: 'TERPUTUS', cls: 'bg-red-100 text-red-800 font-semibold' };
      case 'WAITING':
        return { label: 'MENUNGGU DATA', cls: 'bg-slate-100 text-ink-muted font-medium' };
      default:
        return { label: 'DISCONNECTED', cls: 'bg-slate-100 text-ink-muted font-medium' };
    }
  })();

  const lastSeenText = (() => {
    if (!isConnected || elapsedSec === null) return '--';
    if (isDemoPreview) return demoMode === 'lost' ? `${elapsedSec}s lalu` : 'Demo statis';
    return elapsedSec <= 1 ? 'Baru saja' : `${elapsedSec}s lalu`;
  })();

  return (
    <header className="sm:sticky sm:top-0 z-30 bg-surface/82 backdrop-blur-md border-b border-subtle">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 sm:py-3 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 sm:gap-3">
        {/* Brand & Role */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-1.5 h-8 rounded bg-crit shrink-0" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold tracking-wider text-ink uppercase">
                  SCaDA POSKO
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono tabular-nums ${linkBadge.cls}`}
                >
                  {linkBadge.label}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-ink leading-tight">
                Command Center Telemetri &amp; Distress Monitor
              </h1>
            </div>
          </div>
        </div>

        {/* Radio Stats + USB Controls */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-3">
          <dl className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-1.5 rounded-lg bg-canvas border border-subtle text-xs">
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-muted font-medium">NODE</dt>
              <dd className="font-mono tabular-nums font-semibold text-ink">
                {nodeName}
                {activeWorkerCount > 1 ? ` (${activeWorkerCount} aktif)` : ''}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-muted font-medium">RSSI</dt>
              <dd className="font-mono tabular-nums font-semibold text-ink">
                {rssi !== null ? `${rssi} dBm` : '--'}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-muted font-medium">SNR</dt>
              <dd className="font-mono tabular-nums font-semibold text-ink">
                {snr !== null ? `${snr} dB` : '--'}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-muted font-medium">PAKET</dt>
              <dd className="font-mono tabular-nums font-semibold text-ink">{totalPackets}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-muted font-medium">TERAKHIR</dt>
              <dd className="font-mono tabular-nums font-semibold text-ink">{lastSeenText}</dd>
            </div>
          </dl>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onConnect}
              disabled={isConnected && !isDemoPreview}
              title={
                isSerialSupported
                  ? 'Hubungkan ke ESP32 Receiver via USB Serial (115200 baud)'
                  : 'Web Serial hanya didukung di Chrome atau Edge pada http://localhost / HTTPS'
              }
              className="inline-flex items-center gap-2 min-h-10 px-4 py-2 rounded-lg bg-hi-vis text-ink font-semibold text-sm border border-ink/15 hover:brightness-95 active:translate-y-px disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink transition cursor-pointer"
            >
              <UsbIcon className="w-4 h-4 shrink-0" />
              <span>Hubungkan USB LoRa</span>
            </button>

            <button
              type="button"
              onClick={onDisconnect}
              disabled={!isConnected}
              className="inline-flex items-center min-h-10 px-3.5 py-2 rounded-lg bg-surface text-ink font-medium text-sm border border-subtle hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink transition cursor-pointer"
            >
              Putuskan
            </button>
          </div>
        </div>
      </div>

      {connectionError && (
        <div
          role="alert"
          className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-3"
        >
          <div className="px-3.5 py-2 rounded-lg bg-red-50 border border-crit/40 text-xs sm:text-sm text-red-900">
            <strong className="font-semibold">Koneksi Serial Gagal:</strong> {connectionError}
          </div>
        </div>
      )}
    </header>
  );
}
