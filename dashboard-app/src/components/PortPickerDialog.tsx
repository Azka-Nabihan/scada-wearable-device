import { useEffect, useRef } from 'react';
import type { PortEntry } from '../lib/tauriSerialTransport';

interface PortPickerDialogProps {
  isOpen: boolean;
  ports: PortEntry[];
  isRefreshing: boolean;
  onRefresh: () => void;
  onSelectPort: (portName: string) => void;
  onClose: () => void;
}

export function PortPickerDialog({
  isOpen,
  ports,
  isRefreshing,
  onRefresh,
  onSelectPort,
  onClose,
}: PortPickerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="port-picker-title"
      className="m-auto w-[min(480px,calc(100vw-2rem))] rounded-[14px] border border-subtle bg-surface p-0 text-ink shadow-[0_16px_40px_rgba(15,23,42,0.18)] backdrop:bg-ink/40"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-subtle">
          <div>
            <h2 id="port-picker-title" className="text-base font-bold text-ink">
              Pilih Port USB ESP32 Base Station
            </h2>
            <p className="text-xs text-ink-muted">
              Baud rate 115200 · Pastikan Serial Monitor Arduino IDE sudah ditutup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded text-xs font-semibold text-ink-muted hover:bg-canvas hover:text-ink cursor-pointer"
          >
            Tutup
          </button>
        </div>

        {ports.length === 0 ? (
          <div className="rounded-lg border border-subtle bg-canvas p-4 text-xs text-ink-muted space-y-1.5">
            <p className="font-semibold text-ink">Tidak ada port serial USB terdeteksi.</p>
            <p>
              Colok kabel data USB ESP32 Base Station, pastikan driver CP210x atau CH340 terpasang, lalu klik Refresh Port.
            </p>
          </div>
        ) : (
          <ul className="space-y-2 max-h-[260px] overflow-y-auto">
            {ports.map((port) => {
              const vidPid =
                port.vid !== null && port.pid !== null
                  ? `VID:${port.vid.toString(16).toUpperCase().padStart(4, '0')} PID:${port.pid.toString(16).toUpperCase().padStart(4, '0')}`
                  : null;
              return (
                <li key={port.portName}>
                  <button
                    type="button"
                    onClick={() => onSelectPort(port.portName)}
                    className="w-full text-left px-3.5 py-2.5 rounded-lg border border-subtle bg-canvas hover:border-ink hover:bg-surface transition flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-ink">
                          {port.portName}
                        </span>
                        {port.isEsp32Likely && (
                          <span className="px-1.5 py-0.5 rounded bg-hi-vis text-ink font-mono text-[10px] font-bold">
                            ESP32 USB
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted truncate">
                        {port.description}
                        {port.manufacturer ? ` · ${port.manufacturer}` : ''}
                        {vidPid ? ` (${vidPid})` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-ink shrink-0">Hubungkan</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="pt-3 border-t border-subtle flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="min-h-10 px-3.5 py-2 rounded-lg border border-subtle bg-canvas text-ink text-xs font-semibold hover:bg-slate-200/70 disabled:opacity-50 cursor-pointer"
          >
            {isRefreshing ? 'Memindai...' : 'Refresh Port'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 px-3.5 py-2 rounded-lg border border-subtle bg-surface text-ink text-xs font-semibold hover:bg-canvas cursor-pointer"
          >
            Batal
          </button>
        </div>
      </div>
    </dialog>
  );
}
