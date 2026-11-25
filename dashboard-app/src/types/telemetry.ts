export type LinkStatus = 'DISCONNECTED' | 'WAITING' | 'LIVE' | 'UNSTABLE' | 'LOST';
export type AlarmState = 'OK' | 'PRE' | 'SOS';
export type RiskTag = 'SAFE' | 'WARN' | 'CRIT';
export type MotionStatus = 'MOVE' | 'STILL';
export type AiLabel = 'NORMAL_REST' | 'ACTIVE_STRAIN' | 'RECOVERY';
export type DemoMode =
  | 'kalibrasi'
  | 'rest'
  | 'strain'
  | 'recovery'
  | 'sos'
  | 'lost'
  | 'multi'
  | 'multi-sos';
export type ChartRangeMinutes = 1 | 5 | 15 | 30;

export interface WorkerProfile {
  nodeId: number;
  name: string;
  zone: string;
  createdAt: string;
}

export interface TelemetryReading {
  type: 'TELEMETRY';
  timestamp: string;
  isoTime: string;
  tsMs: number;
  nodeId: number;
  node: string;
  workerName?: string;
  workerZone?: string;
  hr: number;
  spo2: number;
  temp: number;
  psi: number;
  psiTag: RiskTag;
  stat: MotionStatus;
  alarm: AlarmState;
  pkt: number;
  rssi: number | null;
  snr: number | null;
  aiLabel?: string;
  aiConfidence?: number | null;
}

export interface RadioMetadata {
  type: 'METADATA';
  rssi: number | null;
  snr: number | null;
}

export type ParsedSerialLine = TelemetryReading | RadioMetadata | null;

export interface HistoryPoint {
  hr: number;
  temp: number;
  psi: number;
  time: string;
  tsMs: number;
}

export interface AiPrediction {
  classId: number;
  label: AiLabel;
  confidence: number;
  probs: number[];
}

export interface AiBaselineState {
  hrSamples: number[];
  tempSamples: number[];
  baseHr: number | null;
  baseTemp: number | null;
  maxSamples: number;
}

export type AiTrajectoryStatus =
  | { phase: 'IDLE' }
  | { phase: 'CALIBRATING'; samples: number; required: number }
  | { phase: 'READY'; prediction: AiPrediction }
  | { phase: 'UNAVAILABLE' };

export interface NodeRuntimeState {
  nodeId: number;
  totalPackets: number;
  lastRssi: number | null;
  lastSnr: number | null;
  lastPacketEpochMs: number | null;
  demoElapsedSecOverride: number | null;
  alarmState: AlarmState;
  latest: TelemetryReading | null;
  history: HistoryPoint[];
  aiBaseline: AiBaselineState;
  aiStatus: AiTrajectoryStatus;
}

export interface SerialTransport {
  readonly isSupported: boolean;
  connect(onLine: (line: string) => void, onUnexpectedDisconnect: () => void): Promise<void>;
  disconnect(): Promise<void>;
}
