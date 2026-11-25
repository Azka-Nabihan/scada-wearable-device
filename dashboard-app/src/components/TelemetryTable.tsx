import { useMemo, useState } from 'react';
import type { TelemetryReading } from '../types/telemetry';
import { DownloadIcon } from './Icons';

interface TelemetryTableProps {
  sessionLog: TelemetryReading[];
  selectedNodeId: number;
  selectedWorkerName: string;
  hasMultipleNodes: boolean;
  onExportCsv: () => void;
  onClearRows: () => void;
}

const DEFAULT_ROW_LIMIT = 500;

export function TelemetryTable({
  sessionLog,
  selectedNodeId,
  selectedWorkerName,
  hasMultipleNodes,
  onExportCsv,
  onClearRows,
}: TelemetryTableProps) {
  const [scope, setScope] = useState<'selected' | 'all'>('selected');
  const [showAllRows, setShowAllRows] = useState(false);

  const filteredNewestFirst = useMemo(() => {
    const base =
      scope === 'selected'
        ? sessionLog.filter((row) => row.nodeId === selectedNodeId)
        : sessionLog;
    return [...base].reverse();
  }, [sessionLog, scope, selectedNodeId]);

  const visibleRows = showAllRows
    ? filteredNewestFirst
    : filteredNewestFirst.slice(0, DEFAULT_ROW_LIMIT);

  const showNodeColumn = hasMultipleNodes && scope === 'all';

  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-ink">
            Log Transmisi Receiver
          </h3>
          <p className="text-xs text-ink-muted truncate">
            {scope === 'selected' ? selectedWorkerName : 'Semua personel'} ·{' '}
            {visibleRows.length}/{filteredNewestFirst.length} baris (sesi: {sessionLog.length})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasMultipleNodes && (
            <div
              role="group"
              aria-label="Filter personel log"
              className="inline-flex rounded-lg border border-subtle bg-canvas p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={scope === 'selected'}
                onClick={() => setScope('selected')}
                className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
                  scope === 'selected' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Personel Ini
              </button>
              <button
                type="button"
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
                className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
                  scope === 'all' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Semua
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onExportCsv}
            disabled={sessionLog.length === 0}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg border border-subtle bg-canvas text-ink text-xs font-semibold hover:bg-slate-200/70 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink transition cursor-pointer"
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            <span>Unduh CSV</span>
          </button>

          <button
            type="button"
            onClick={onClearRows}
            disabled={sessionLog.length === 0}
            className="inline-flex items-center min-h-9 px-2.5 py-1.5 rounded-lg text-ink-muted text-xs font-medium hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink transition cursor-pointer"
          >
            Bersihkan
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[280px] overflow-y-auto border border-subtle rounded-lg">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-canvas border-b border-subtle text-[11px] uppercase tracking-wider text-ink-muted">
            <tr>
              <th scope="col" className="px-2.5 py-2 font-semibold">Waktu</th>
              {showNodeColumn && <th scope="col" className="px-2 py-2 font-semibold">Node</th>}
              <th scope="col" className="px-2 py-2 font-semibold">Alarm</th>
              <th scope="col" className="px-2 py-2 font-semibold">mPSI</th>
              <th scope="col" className="px-2 py-2 font-semibold">HR</th>
              <th scope="col" className="px-2 py-2 font-semibold">SpO2</th>
              <th scope="col" className="px-2 py-2 font-semibold">Suhu</th>
              <th scope="col" className="px-2 py-2 font-semibold">Gerak</th>
              <th scope="col" className="px-2 py-2 font-semibold">RSSI</th>
              <th scope="col" className="px-2 py-2 font-semibold">Pkt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-subtle font-mono tabular-nums">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={showNodeColumn ? 10 : 9}
                  className="px-4 py-8 text-center font-sans text-xs text-ink-muted"
                >
                  Belum ada transmisi masuk. Hubungkan ESP32 Base Station lewat tombol Hubungkan USB LoRa untuk mulai merekam telemetri.
                </td>
              </tr>
            ) : (
              visibleRows.map((row, index) => {
                const alarmCls =
                  row.alarm === 'SOS'
                    ? 'bg-crit text-surface'
                    : row.alarm === 'PRE'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-50 text-safe';

                return (
                  <tr
                    key={`${row.nodeId}-${row.pkt}-${row.isoTime}-${index}`}
                    className="hover:bg-canvas/70"
                  >
                    <td className="px-2.5 py-2 whitespace-nowrap text-ink">{row.timestamp}</td>
                    {showNodeColumn && (
                      <td className="px-2 py-2 whitespace-nowrap font-semibold text-ink">
                        #{row.nodeId}
                      </td>
                    )}
                    <td className="px-2 py-2 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded font-bold text-[11px] ${alarmCls}`}>
                        {row.alarm}
                      </span>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-ink">
                      {row.psi.toFixed(1)} <span className="text-ink-muted">({row.psiTag})</span>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap font-semibold text-ink">{row.hr}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-ink">{row.spo2}%</td>
                    <td className="px-2 py-2 whitespace-nowrap text-ink">
                      {row.temp.toFixed(1)}°
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-ink-muted">{row.stat}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-ink-muted">
                      {row.rssi !== null ? `${row.rssi}` : '--'}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap text-ink-muted">#{row.pkt}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filteredNewestFirst.length > DEFAULT_ROW_LIMIT && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowAllRows((prev) => !prev)}
            className="text-xs font-semibold text-ink-muted hover:text-ink underline underline-offset-2 cursor-pointer"
          >
            {showAllRows
              ? `Ringkas ke ${DEFAULT_ROW_LIMIT} baris terbaru`
              : `Tampilkan Semua (${filteredNewestFirst.length} baris sesi)`}
          </button>
        </div>
      )}
    </div>
  );
}
