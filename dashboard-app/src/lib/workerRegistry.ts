import type { WorkerProfile } from '../types/telemetry';

export const WORKER_REGISTRY_STORAGE_KEY = 'scada_worker_registry_v1';

export function loadWorkersFromStorage(): WorkerProfile[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(WORKER_REGISTRY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is WorkerProfile =>
          typeof item === 'object' &&
          item !== null &&
          Number.isInteger(item.nodeId) &&
          item.nodeId >= 1 &&
          item.nodeId <= 255 &&
          typeof item.name === 'string' &&
          item.name.trim().length > 0,
      )
      .map((item) => ({
        nodeId: item.nodeId,
        name: item.name.trim(),
        zone: typeof item.zone === 'string' ? item.zone.trim() : '',
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      }))
      .sort((a, b) => a.nodeId - b.nodeId);
  } catch {
    return [];
  }
}

export function saveWorkersToStorage(workers: WorkerProfile[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WORKER_REGISTRY_STORAGE_KEY, JSON.stringify(workers));
  } catch {
    // Abaikan jika storage penuh / mode privat terbatas
  }
}

export function upsertWorker(
  current: WorkerProfile[],
  input: { nodeId: number; name: string; zone?: string },
  editingNodeId?: number | null,
): { ok: true; workers: WorkerProfile[] } | { ok: false; error: string } {
  const nodeId = Math.trunc(input.nodeId);
  if (!Number.isInteger(nodeId) || nodeId < 1 || nodeId > 255) {
    return { ok: false, error: 'ID perangkat (Node ID) harus berupa angka 1 sampai 255.' };
  }

  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: 'Nama personel wajib diisi.' };
  }

  const zone = (input.zone ?? '').trim();
  const conflict = current.find(
    (w) => w.nodeId === nodeId && (editingNodeId === undefined || editingNodeId === null || w.nodeId !== editingNodeId),
  );
  if (conflict) {
    return {
      ok: false,
      error: `Node ID #${nodeId} sudah terdaftar untuk ${conflict.name}. Gunakan ID lain atau edit personel tersebut.`,
    };
  }

  const existing = current.find((w) => w.nodeId === (editingNodeId ?? nodeId));
  const filtered = current.filter(
    (w) => w.nodeId !== nodeId && w.nodeId !== editingNodeId,
  );

  const nextProfile: WorkerProfile = {
    nodeId,
    name,
    zone,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };

  return {
    ok: true,
    workers: [...filtered, nextProfile].sort((a, b) => a.nodeId - b.nodeId),
  };
}

export function removeWorker(current: WorkerProfile[], nodeId: number): WorkerProfile[] {
  return current.filter((w) => w.nodeId !== nodeId);
}

export function resolveWorkerDisplay(
  nodeId: number,
  workers: WorkerProfile[],
): { name: string; zone: string; isRegistered: boolean } {
  const found = workers.find((w) => w.nodeId === nodeId);
  if (found) {
    return { name: found.name, zone: found.zone, isRegistered: true };
  }
  return { name: `SCaDA Cuff #${nodeId}`, zone: '', isRegistered: false };
}
