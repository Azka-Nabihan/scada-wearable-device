import { describe, expect, it } from 'vitest';
import {
  removeWorker,
  resolveWorkerDisplay,
  upsertWorker,
} from '../workerRegistry';
import type { WorkerProfile } from '../../types/telemetry';

describe('workerRegistry CRUD and validation', () => {
  it('registers, sorts, edits, and removes workers without duplicates', () => {
    let list: WorkerProfile[] = [];

    const add2 = upsertWorker(list, { nodeId: 2, name: 'Budi Santoso', zone: 'Boiler' });
    expect(add2.ok).toBe(true);
    if (add2.ok) list = add2.workers;

    const add1 = upsertWorker(list, { nodeId: 1, name: 'Andi Pratama', zone: 'Turbin' });
    expect(add1.ok).toBe(true);
    if (add1.ok) list = add1.workers;

    expect(list.map((w) => w.nodeId)).toEqual([1, 2]);

    // Reject duplicate nodeId when creating a new worker
    const dup = upsertWorker(list, { nodeId: 2, name: 'Duplikat' });
    expect(dup.ok).toBe(false);

    // Allow updating existing worker on same nodeId
    const edit2 = upsertWorker(list, { nodeId: 2, name: 'Budi S.', zone: 'Ruang Bakar' }, 2);
    expect(edit2.ok).toBe(true);
    if (edit2.ok) list = edit2.workers;
    expect(resolveWorkerDisplay(2, list)).toEqual({
      name: 'Budi S.',
      zone: 'Ruang Bakar',
      isRegistered: true,
    });

    // Fallback for unregistered node
    expect(resolveWorkerDisplay(7, list)).toEqual({
      name: 'SCaDA Cuff #7',
      zone: '',
      isRegistered: false,
    });

    list = removeWorker(list, 1);
    expect(list.map((w) => w.nodeId)).toEqual([2]);
  });

  it('rejects empty name or out-of-range nodeId', () => {
    expect(upsertWorker([], { nodeId: 0, name: 'Test' }).ok).toBe(false);
    expect(upsertWorker([], { nodeId: 256, name: 'Test' }).ok).toBe(false);
    expect(upsertWorker([], { nodeId: 1, name: '   ' }).ok).toBe(false);
  });
});
