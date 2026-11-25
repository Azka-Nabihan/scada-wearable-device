import type { RosterItem } from '../hooks/useTelemetrySession';
import { EditPencilIcon, UserPlusIcon } from './Icons';

interface WorkerRosterStripProps {
  roster: RosterItem[];
  selectedNodeId: number;
  onSelectNode: (nodeId: number) => void;
  onAddWorker: () => void;
  onEditWorker: (item: RosterItem) => void;
}

export function WorkerRosterStrip({
  roster,
  selectedNodeId,
  onSelectNode,
  onAddWorker,
  onEditWorker,
}: WorkerRosterStripProps) {
  return (
    <section
      aria-label="Daftar Personel Lapangan"
      className="rounded-[14px] border border-subtle bg-surface p-3 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="w-full sm:w-auto text-xs font-semibold tracking-wide text-ink-muted uppercase sm:mr-1 shrink-0">
          Personel ({roster.length})
        </span>

        {roster.map((item) => {
          const isSelected = item.nodeId === selectedNodeId;
          const runtime = item.runtime;
          const latest = runtime?.latest ?? null;
          const isSos = runtime?.alarmState === 'SOS';
          const isLost = item.linkStatus === 'LOST';
          const isPre = runtime?.alarmState === 'PRE';
          const isWarn =
            !isSos &&
            !isLost &&
            !isPre &&
            latest !== null &&
            (latest.psiTag === 'WARN' || latest.psiTag === 'CRIT' || latest.spo2 < 95 || latest.hr > 120);

          const statusPill = (() => {
            if (isSos) return { text: 'SOS', cls: 'bg-crit text-surface' };
            if (isLost) return { text: 'TERPUTUS', cls: 'bg-red-100 text-red-900' };
            if (isPre || isWarn) return { text: 'WASPADA', cls: 'bg-amber-100 text-amber-900' };
            if (item.linkStatus === 'LIVE') return { text: 'LIVE', cls: 'bg-hi-vis text-ink' };
            if (item.linkStatus === 'WAITING') return { text: 'SIAGA', cls: 'bg-slate-100 text-ink-muted' };
            return { text: 'OFFLINE', cls: 'bg-slate-100 text-ink-muted' };
          })();

          const cardBorder = isSos
            ? isSelected
              ? 'border-2 border-crit bg-red-50/60'
              : 'border border-crit bg-red-50/40'
            : isSelected
              ? 'border-2 border-ink bg-canvas/70'
              : 'border border-subtle bg-surface hover:border-ink/40';

          return (
            <div
              key={item.nodeId}
              className={`inline-flex items-center rounded-lg transition ${cardBorder}`}
            >
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectNode(item.nodeId)}
                className="flex items-center gap-2.5 px-3 py-1.5 min-h-10 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-l-lg cursor-pointer"
              >
                <span className="font-mono tabular-nums text-xs font-bold text-ink-muted">
                  #{item.nodeId}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-ink truncate max-w-[130px]">
                      {item.name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold leading-none ${statusPill.cls}`}
                    >
                      {statusPill.text}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-ink-muted">
                    {latest ? (
                      <>
                        <span>mPSI {latest.psi.toFixed(1)}</span>
                        <span>HR {latest.hr}</span>
                      </>
                    ) : (
                      <span className="font-sans">
                        {item.zone || 'Belum ada paket'}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onEditWorker(item)}
                title={`Edit atau hapus data personel #${item.nodeId}`}
                aria-label={`Edit personel ${item.name}`}
                className="px-2 self-stretch flex items-center text-ink-muted hover:text-ink border-l border-subtle/80 rounded-r-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
              >
                <EditPencilIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onAddWorker}
        className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 py-2 rounded-lg border border-subtle bg-canvas text-ink text-xs font-semibold hover:bg-slate-200/70 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink transition cursor-pointer"
      >
        <UserPlusIcon className="w-4 h-4" />
        <span>Tambah Personel</span>
      </button>
    </section>
  );
}
