import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exportTelemetryCsv } from '../lib/csvExport';
import { buildDemoScenario } from '../lib/demoScenarios';
import { WebSerialTransport } from '../lib/serialTransport';
import {
  applyParsedLineToSession,
  computeNodeElapsedSec,
  computeNodeLinkStatus,
  createEmptyNodeState,
  createEmptySession,
  evaluateGlobalSafety,
  type MultiNodeSessionState,
} from '../lib/sessionEngine';
import { SirenSynthesizer } from '../lib/sirenAudio';
import {
  loadWorkersFromStorage,
  removeWorker,
  resolveWorkerDisplay,
  saveWorkersToStorage,
  upsertWorker,
} from '../lib/workerRegistry';
import type {
  DemoMode,
  NodeRuntimeState,
  SerialTransport,
} from '../types/telemetry';

export interface RosterItem {
  nodeId: number;
  name: string;
  zone: string;
  isRegistered: boolean;
  linkStatus: ReturnType<typeof computeNodeLinkStatus>;
  elapsedSec: number | null;
  runtime: NodeRuntimeState | null;
}

export function useTelemetrySession(customTransport?: SerialTransport) {
  const transportRef = useRef<SerialTransport>(customTransport ?? new WebSerialTransport());
  const sirenRef = useRef<SirenSynthesizer>(new SirenSynthesizer());

  const [session, setSession] = useState<MultiNodeSessionState>(() => {
    const savedWorkers = loadWorkersFromStorage();
    const initial = createEmptySession(savedWorkers);
    if (typeof window === 'undefined') return initial;

    const params = new URLSearchParams(window.location.search);
    const modeRaw = (params.get('demo') ?? '').toLowerCase();
    const validModes: DemoMode[] = [
      'kalibrasi',
      'rest',
      'strain',
      'recovery',
      'sos',
      'lost',
      'multi',
      'multi-sos',
    ];
    if (!validModes.includes(modeRaw as DemoMode)) {
      return initial;
    }

    const mode = modeRaw as DemoMode;
    const bundle = buildDemoScenario(mode);
    let current: MultiNodeSessionState = {
      ...initial,
      isConnected: true,
      isDemoPreview: true,
      demoMode: mode,
      workers: bundle.workers.length > 0 ? bundle.workers : savedWorkers,
      selectedNodeId: bundle.initialSelectedNodeId,
    };

    for (const pkt of bundle.packets) {
      current = applyParsedLineToSession(current, pkt.rawLine, pkt.tsMs).next;
    }

    // Terapkan override waktu paket demo (mis. ?demo=lost -> 24s lalu)
    const patchedNodes: Record<number, NodeRuntimeState> = { ...current.nodesById };
    for (const [idStr, sec] of Object.entries(bundle.nodeElapsedOverrides)) {
      const id = Number(idStr);
      if (patchedNodes[id]) {
        patchedNodes[id] = { ...patchedNodes[id], demoElapsedSecOverride: sec };
      }
    }

    return {
      ...current,
      selectedNodeId: bundle.initialSelectedNodeId,
      nodesById: patchedNodes,
    };
  });

  const [nowEpochMs, setNowEpochMs] = useState<number>(() => Date.now());
  const sessionRef = useRef(session);
  sessionRef.current = session;

  // Watchdog tick setiap 1 detik
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowEpochMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const globalSafety = useMemo(
    () => evaluateGlobalSafety(session, nowEpochMs),
    [session, nowEpochMs],
  );

  // Sinkronisasi sirene audio dengan status SOS lintas seluruh personel
  useEffect(() => {
    if (globalSafety.hasAnySos && !session.isAudioMuted && !session.isDemoPreview) {
      sirenRef.current.start();
    } else if (!globalSafety.hasAnySos || session.isAudioMuted) {
      sirenRef.current.stop();
    }
  }, [globalSafety.hasAnySos, session.isAudioMuted, session.isDemoPreview]);

  // Cleanup saat unmount
  useEffect(() => {
    const siren = sirenRef.current;
    const transport = transportRef.current;
    return () => {
      siren.stop();
      void transport.disconnect();
    };
  }, []);

  const rosterItems: RosterItem[] = useMemo(() => {
    const idSet = new Set<number>();
    session.workers.forEach((w) => idSet.add(w.nodeId));
    Object.keys(session.nodesById).forEach((id) => idSet.add(Number(id)));
    if (idSet.size === 0) {
      idSet.add(session.selectedNodeId || 1);
    }

    return Array.from(idSet)
      .sort((a, b) => a - b)
      .map((nodeId) => {
        const runtime = session.nodesById[nodeId] ?? null;
        const resolved = resolveWorkerDisplay(nodeId, session.workers);
        const linkStatus = computeNodeLinkStatus(
          runtime ?? undefined,
          session.isConnected,
          session.isDemoPreview,
          nowEpochMs,
        );
        const elapsedSec = computeNodeElapsedSec(
          runtime ?? undefined,
          session.isConnected,
          session.isDemoPreview,
          nowEpochMs,
        );
        return {
          nodeId,
          name: resolved.name,
          zone: resolved.zone,
          isRegistered: resolved.isRegistered,
          linkStatus,
          elapsedSec,
          runtime,
        };
      });
  }, [session.workers, session.nodesById, session.selectedNodeId, session.isConnected, session.isDemoPreview, nowEpochMs]);

  const selectedNode: NodeRuntimeState = useMemo(
    () => session.nodesById[session.selectedNodeId] ?? createEmptyNodeState(session.selectedNodeId),
    [session.nodesById, session.selectedNodeId],
  );

  const selectedWorkerMeta = useMemo(
    () => resolveWorkerDisplay(session.selectedNodeId, session.workers),
    [session.selectedNodeId, session.workers],
  );

  const selectedLinkStatus = useMemo(
    () =>
      computeNodeLinkStatus(
        session.nodesById[session.selectedNodeId],
        session.isConnected,
        session.isDemoPreview,
        nowEpochMs,
      ),
    [session.nodesById, session.selectedNodeId, session.isConnected, session.isDemoPreview, nowEpochMs],
  );

  const selectedElapsedSec = useMemo(
    () =>
      computeNodeElapsedSec(
        session.nodesById[session.selectedNodeId],
        session.isConnected,
        session.isDemoPreview,
        nowEpochMs,
      ),
    [session.nodesById, session.selectedNodeId, session.isConnected, session.isDemoPreview, nowEpochMs],
  );

  const toggleAlarmAudio = useCallback(() => {
    setSession((prev) => {
      const safety = evaluateGlobalSafety(prev, Date.now());
      if (!safety.hasAnySos) return prev;
      const nextMuted = !prev.isAudioMuted;
      if (nextMuted) {
        sirenRef.current.stop();
      } else {
        sirenRef.current.start();
      }
      return { ...prev, isAudioMuted: nextMuted };
    });
  }, []);

  // Shortcut Escape untuk mute/unmute sirene SOS
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const safety = evaluateGlobalSafety(sessionRef.current, Date.now());
      if (e.key === 'Escape' && safety.hasAnySos) {
        toggleAlarmAudio();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleAlarmAudio]);

  const ingestLine = useCallback((rawLine: string, tsMsOverride?: number) => {
    setSession((prev) => {
      const base = prev.isConnected ? prev : { ...prev, isConnected: true };
      return applyParsedLineToSession(base, rawLine, tsMsOverride).next;
    });
  }, []);

  const selectNode = useCallback((nodeId: number) => {
    setSession((prev) => ({ ...prev, selectedNodeId: nodeId }));
  }, []);

  const saveWorkerProfile = useCallback(
    (
      input: { nodeId: number; name: string; zone?: string },
      editingNodeId?: number | null,
    ): { ok: true } | { ok: false; error: string } => {
      const result = upsertWorker(sessionRef.current.workers, input, editingNodeId);
      if (!result.ok) {
        return result;
      }
      if (!sessionRef.current.isDemoPreview) {
        saveWorkersToStorage(result.workers);
      }
      setSession((prev) => {
        const nextNodes = { ...prev.nodesById };
        // Jika nodeId berubah saat edit dan data lama ada, migrasikan runtime state
        if (
          editingNodeId !== undefined &&
          editingNodeId !== null &&
          editingNodeId !== input.nodeId &&
          nextNodes[editingNodeId] &&
          !nextNodes[input.nodeId]
        ) {
          nextNodes[input.nodeId] = { ...nextNodes[editingNodeId], nodeId: input.nodeId };
          delete nextNodes[editingNodeId];
        }
        return {
          ...prev,
          workers: result.workers,
          nodesById: nextNodes,
          selectedNodeId: input.nodeId,
        };
      });
      return { ok: true };
    },
    [],
  );

  const deleteWorkerProfile = useCallback((nodeId: number) => {
    setSession((prev) => {
      const nextWorkers = removeWorker(prev.workers, nodeId);
      if (!prev.isDemoPreview) {
        saveWorkersToStorage(nextWorkers);
      }
      const remainingIds = new Set<number>();
      nextWorkers.forEach((w) => remainingIds.add(w.nodeId));
      Object.keys(prev.nodesById).forEach((id) => remainingIds.add(Number(id)));
      const nextSelected =
        prev.selectedNodeId === nodeId
          ? (Array.from(remainingIds).sort((a, b) => a - b)[0] ?? 1)
          : prev.selectedNodeId;

      return {
        ...prev,
        workers: nextWorkers,
        selectedNodeId: nextSelected,
      };
    });
  }, []);

  const connect = useCallback(async () => {
    sirenRef.current.unlock();
    setSession((prev) => ({ ...prev, connectionError: null }));

    try {
      await transportRef.current.connect(
        (line) => {
          ingestLine(line);
        },
        () => {
          sirenRef.current.stop();
          setSession((prev) => ({
            ...prev,
            isConnected: false,
            connectionError: 'Kabel USB Base Station terputus secara fisik.',
          }));
        },
      );
      setSession((prev) => {
        // Jika baru beralih dari mode demo ke USB live, bersihkan paket demo dan muat ulang pekerja nyata
        if (prev.isDemoPreview) {
          const saved = loadWorkersFromStorage();
          return {
            ...createEmptySession(saved),
            isConnected: true,
          };
        }
        return {
          ...prev,
          isConnected: true,
          connectionError: null,
        };
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'Gagal membuka port serial.';
      setSession((prev) => ({ ...prev, connectionError: message }));
    }
  }, [ingestLine]);

  const disconnect = useCallback(async () => {
    await transportRef.current.disconnect();
    sirenRef.current.stop();
    setSession((prev) => ({
      ...prev,
      isConnected: false,
      isDemoPreview: false,
      demoMode: null,
    }));
  }, []);

  const clearSessionLogs = useCallback(() => {
    setSession((prev) => ({ ...prev, sessionLog: [] }));
  }, []);

  const resetSession = useCallback(() => {
    sirenRef.current.stop();
    setSession(createEmptySession(loadWorkersFromStorage()));
  }, []);

  const exportCsv = useCallback(() => {
    return exportTelemetryCsv(sessionRef.current.sessionLog, sessionRef.current.workers);
  }, []);

  // Automation / DevTools hooks untuk pengujian tanpa hardware
  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.ingestTelemetryLine = (rawLine: string, tsMsOverride?: number) => {
      ingestLine(rawLine, tsMsOverride);
    };
    win.resetTelemetrySession = resetSession;
    win.getTelemetryState = () => ({
      ...sessionRef.current,
      selectedLinkStatus,
      selectedElapsedSec,
      globalSafety,
      nodeCount: rosterItems.length,
      selectedHistoryLength: selectedNode.history.length,
      sessionLogCount: sessionRef.current.sessionLog.length,
    });
  }, [
    ingestLine,
    resetSession,
    selectedLinkStatus,
    selectedElapsedSec,
    globalSafety,
    rosterItems.length,
    selectedNode.history.length,
  ]);

  return {
    ...session,
    rosterItems,
    selectedNode,
    selectedWorkerMeta,
    selectedLinkStatus,
    selectedElapsedSec,
    globalSafety,
    isSerialSupported: transportRef.current.isSupported,
    connect,
    disconnect,
    selectNode,
    saveWorkerProfile,
    deleteWorkerProfile,
    toggleAlarmAudio,
    clearSessionLogs,
    exportCsv,
    resetSession,
  };
}
