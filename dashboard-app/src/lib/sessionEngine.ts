import {
  appendBaselineSample,
  createInitialBaseline,
  evaluateAiTrajectory,
} from './aiEngine';
import { parseSerialLine } from './telemetryParser';
import { resolveWorkerDisplay } from './workerRegistry';
import type {
  DemoMode,
  HistoryPoint,
  LinkStatus,
  NodeRuntimeState,
  TelemetryReading,
  WorkerProfile,
} from '../types/telemetry';

export const MAX_HISTORY_POINTS = 1800; // ~45 menit @ interval 1.5 detik
export const MAX_SESSION_LOG = 20000;   // ~4 personel x >60 menit

export interface MultiNodeSessionState {
  isConnected: boolean;
  isDemoPreview: boolean;
  demoMode: DemoMode | null;
  connectionError: string | null;
  totalPackets: number;
  lastRssi: number | null;
  lastSnr: number | null;
  selectedNodeId: number;
  isAudioMuted: boolean;
  workers: WorkerProfile[];
  nodesById: Record<number, NodeRuntimeState>;
  sessionLog: TelemetryReading[];
}

export function createEmptyNodeState(
  nodeId: number,
  demoElapsedSecOverride: number | null = null,
): NodeRuntimeState {
  return {
    nodeId,
    totalPackets: 0,
    lastRssi: null,
    lastSnr: null,
    lastPacketEpochMs: null,
    demoElapsedSecOverride,
    alarmState: 'OK',
    latest: null,
    history: [],
    aiBaseline: createInitialBaseline(),
    aiStatus: { phase: 'IDLE' },
  };
}

export function createEmptySession(workers: WorkerProfile[] = []): MultiNodeSessionState {
  const initialSelected = workers.length > 0 ? workers[0].nodeId : 1;
  return {
    isConnected: false,
    isDemoPreview: false,
    demoMode: null,
    connectionError: null,
    totalPackets: 0,
    lastRssi: null,
    lastSnr: null,
    selectedNodeId: initialSelected,
    isAudioMuted: false,
    workers,
    nodesById: {},
    sessionLog: [],
  };
}

export function computeNodeElapsedSec(
  node: NodeRuntimeState | undefined,
  isConnected: boolean,
  isDemoPreview: boolean,
  nowEpochMs: number,
): number | null {
  if (!isConnected || !node || node.lastPacketEpochMs === null) return null;
  if (isDemoPreview && node.demoElapsedSecOverride !== null) {
    return node.demoElapsedSecOverride;
  }
  return Math.max(0, Math.floor((nowEpochMs - node.lastPacketEpochMs) / 1000));
}

export function computeNodeLinkStatus(
  node: NodeRuntimeState | undefined,
  isConnected: boolean,
  isDemoPreview: boolean,
  nowEpochMs: number,
): LinkStatus {
  if (!isConnected) return 'DISCONNECTED';
  const elapsedSec = computeNodeElapsedSec(node, isConnected, isDemoPreview, nowEpochMs);
  if (elapsedSec === null) return 'WAITING';
  if (elapsedSec < 6) return 'LIVE';
  if (elapsedSec < 15) return 'UNSTABLE';
  return 'LOST';
}

export function applyParsedLineToSession(
  prev: MultiNodeSessionState,
  rawLine: string,
  tsMsOverride?: number,
  packetEpochOverrideMs?: number,
): { next: MultiNodeSessionState; parsedType: 'TELEMETRY' | 'METADATA' | null } {
  const parsed = parseSerialLine(rawLine, {
    nextPacketSeq: prev.totalPackets + 1,
    lastRssi: prev.lastRssi,
    lastSnr: prev.lastSnr,
    tsMsOverride,
  });

  if (!parsed) {
    return { next: prev, parsedType: null };
  }

  if (parsed.type === 'METADATA') {
    return {
      parsedType: 'METADATA',
      next: {
        ...prev,
        lastRssi: parsed.rssi,
        lastSnr: parsed.snr,
      },
    };
  }

  const nodeId = parsed.nodeId;
  const existingNode = prev.nodesById[nodeId] ?? createEmptyNodeState(nodeId);
  const nextBaseline = appendBaselineSample(existingNode.aiBaseline, parsed.hr, parsed.temp);
  const nextHistory: HistoryPoint[] = [
    ...existingNode.history,
    {
      hr: parsed.hr,
      temp: parsed.temp,
      psi: parsed.psi,
      time: parsed.timestamp,
      tsMs: parsed.tsMs,
    },
  ].slice(-MAX_HISTORY_POINTS);

  const aiStatus = evaluateAiTrajectory(nextHistory, nextBaseline);
  const resolvedWorker = resolveWorkerDisplay(nodeId, prev.workers);
  const enrichedReading: TelemetryReading = {
    ...parsed,
    workerName: resolvedWorker.name,
    workerZone: resolvedWorker.zone,
    aiLabel: aiStatus.phase === 'READY' ? aiStatus.prediction.label : undefined,
    aiConfidence: aiStatus.phase === 'READY' ? aiStatus.prediction.confidence : null,
  };

  const nextNode: NodeRuntimeState = {
    ...existingNode,
    totalPackets: existingNode.totalPackets + 1,
    lastRssi: enrichedReading.rssi,
    lastSnr: enrichedReading.snr,
    lastPacketEpochMs: packetEpochOverrideMs ?? Date.now(),
    alarmState: enrichedReading.alarm,
    latest: enrichedReading,
    history: nextHistory,
    aiBaseline: nextBaseline,
    aiStatus,
  };

  const nextNodesById: Record<number, NodeRuntimeState> = {
    ...prev.nodesById,
    [nodeId]: nextNode,
  };

  const anySos = Object.values(nextNodesById).some((n) => n.alarmState === 'SOS');
  // Jika belum ada node aktif yang menerima paket dan belum ada pekerja terdaftar, fokus otomatis ke node pertama masuk
  const shouldAutoSelect =
    Object.keys(prev.nodesById).length === 0 && prev.workers.length === 0;

  const nextSessionLog =
    prev.sessionLog.length >= MAX_SESSION_LOG
      ? [...prev.sessionLog.slice(-(MAX_SESSION_LOG - 1)), enrichedReading]
      : [...prev.sessionLog, enrichedReading];

  return {
    parsedType: 'TELEMETRY',
    next: {
      ...prev,
      totalPackets: prev.totalPackets + 1,
      lastRssi: enrichedReading.rssi,
      lastSnr: enrichedReading.snr,
      selectedNodeId: shouldAutoSelect ? nodeId : prev.selectedNodeId,
      isAudioMuted: anySos ? prev.isAudioMuted : false,
      nodesById: nextNodesById,
      sessionLog: nextSessionLog,
    },
  };
}

export interface GlobalSafetySummary {
  hasAnySos: boolean;
  sosNodeIds: number[];
  lostNodeIds: number[];
  critNodeIds: number[];
  preNodeIds: number[];
  warnNodeIds: number[];
}

export function evaluateGlobalSafety(
  session: MultiNodeSessionState,
  nowEpochMs: number,
): GlobalSafetySummary {
  const sosNodeIds: number[] = [];
  const lostNodeIds: number[] = [];
  const critNodeIds: number[] = [];
  const preNodeIds: number[] = [];
  const warnNodeIds: number[] = [];

  const allNodeIds = Object.keys(session.nodesById)
    .map(Number)
    .sort((a, b) => a - b);

  for (const nodeId of allNodeIds) {
    const node = session.nodesById[nodeId];
    if (!node) continue;
    const link = computeNodeLinkStatus(
      node,
      session.isConnected,
      session.isDemoPreview,
      nowEpochMs,
    );
    if (link === 'LOST') {
      lostNodeIds.push(nodeId);
    }
    if (node.alarmState === 'SOS') {
      sosNodeIds.push(nodeId);
      continue;
    }
    const latest = node.latest;
    if (latest && (latest.psiTag === 'CRIT' || latest.spo2 < 90 || latest.temp > 38.0)) {
      critNodeIds.push(nodeId);
      continue;
    }
    if (node.alarmState === 'PRE') {
      preNodeIds.push(nodeId);
      continue;
    }
    if (
      latest &&
      (latest.psiTag === 'WARN' || latest.spo2 < 95 || latest.hr > 120 || latest.temp > 37.5)
    ) {
      warnNodeIds.push(nodeId);
    }
  }

  return {
    hasAnySos: sosNodeIds.length > 0,
    sosNodeIds,
    lostNodeIds,
    critNodeIds,
    preNodeIds,
    warnNodeIds,
  };
}
