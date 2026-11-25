import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { RosterItem } from '../hooks/useTelemetrySession';

interface WorkerFormDialogProps {
  isOpen: boolean;
  editingItem: RosterItem | null;
  suggestedNodeId: number;
  onClose: () => void;
  onSave: (
    input: { nodeId: number; name: string; zone?: string },
    editingNodeId?: number | null,
  ) => { ok: true } | { ok: false; error: string };
  onDelete: (nodeId: number) => void;
}

export function WorkerFormDialog({
  isOpen,
  editingItem,
  suggestedNodeId,
  onClose,
  onSave,
  onDelete,
}: WorkerFormDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [nodeIdStr, setNodeIdStr] = useState('1');
  const [name, setName] = useState('');
  const [zone, setZone] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isEditMode = editingItem !== null && editingItem.isRegistered;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (editingItem) {
        setNodeIdStr(String(editingItem.nodeId));
        setName(editingItem.isRegistered ? editingItem.name : '');
        setZone(editingItem.zone ?? '');
      } else {
        setNodeIdStr(String(suggestedNodeId));
        setName('');
        setZone('');
      }
      setErrorMsg(null);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, editingItem, suggestedNodeId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedId = Number(nodeIdStr);
    const res = onSave(
      { nodeId: parsedId, name, zone },
      editingItem ? editingItem.nodeId : null,
    );
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    onClose();
  };

  const handleDelete = () => {
    if (!editingItem) return;
    onDelete(editingItem.nodeId);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="worker-dialog-title"
      className="m-auto w-[min(440px,calc(100vw-2rem))] rounded-[14px] border border-subtle bg-surface p-0 text-ink shadow-[0_16px_40px_rgba(15,23,42,0.18)] backdrop:bg-ink/40"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-subtle">
          <div>
            <h2 id="worker-dialog-title" className="text-base font-bold text-ink">
              {isEditMode ? 'Edit Data Personel' : 'Tambah Personel Baru'}
            </h2>
            <p className="text-xs text-ink-muted">
              Hubungkan ID perangkat ESP32 LoRa (<span className="font-mono">DEFAULT_NODE_ID</span>) dengan identitas personel.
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

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-crit/40 bg-red-50 px-3 py-2 text-xs font-medium text-red-900"
          >
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label htmlFor="worker-node-id" className="block text-xs font-semibold text-ink mb-1">
              ID Perangkat (Node ID)
            </label>
            <input
              id="worker-node-id"
              type="number"
              min={1}
              max={255}
              required
              value={nodeIdStr}
              onChange={(e) => setNodeIdStr(e.target.value)}
              className="w-full min-h-10 px-3 py-2 rounded-lg border border-subtle bg-canvas font-mono tabular-nums text-sm text-ink focus:outline-2 focus:outline-ink"
            />
          </div>

          <div>
            <label htmlFor="worker-name" className="block text-xs font-semibold text-ink mb-1">
              Nama Personel
            </label>
            <input
              id="worker-name"
              type="text"
              required
              maxLength={40}
              placeholder="Mis. Budi Santoso"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-10 px-3 py-2 rounded-lg border border-subtle bg-canvas text-sm text-ink placeholder:text-ink-muted/70 focus:outline-2 focus:outline-ink"
            />
          </div>

          <div>
            <label htmlFor="worker-zone" className="block text-xs font-semibold text-ink mb-1">
              Zona / Tugas <span className="font-normal text-ink-muted">(Opsional)</span>
            </label>
            <input
              id="worker-zone"
              type="text"
              maxLength={40}
              placeholder="Mis. Area Boiler A"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="w-full min-h-10 px-3 py-2 rounded-lg border border-subtle bg-canvas text-sm text-ink placeholder:text-ink-muted/70 focus:outline-2 focus:outline-ink"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-subtle flex flex-wrap items-center justify-between gap-2">
          {isEditMode ? (
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-10 px-3 py-2 rounded-lg border border-crit/40 text-crit text-xs font-semibold hover:bg-red-50 cursor-pointer"
            >
              Hapus Personel
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 px-3.5 py-2 rounded-lg border border-subtle bg-surface text-ink text-xs font-semibold hover:bg-canvas cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-10 px-4 py-2 rounded-lg bg-hi-vis text-ink text-xs font-bold border border-ink/15 hover:brightness-95 cursor-pointer"
            >
              Simpan Personel
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
