import type {
  AlarmState,
  MotionStatus,
  ParsedSerialLine,
  RiskTag,
} from '../types/telemetry';

/**
 * Hitung mPSI (Moran et al., 1998/1999) selaras 1:1 dengan firmware psi_calculator.cpp.
 * Skala 0.0 - 10.0 menggunakan HR dan T_core = T_skin + 0.8 C.
 */
export function computeMoranPsi(hr: number, skinTemp: number): number {
  const hrComp = Math.min(1, Math.max(0, (hr - 75) / (190 - 75)));
  const tCoreComp = Math.min(1, Math.max(0, (skinTemp + 0.8 - 36.8) / (39.5 - 36.8)));
  return Math.min(10, Math.max(0, 5 * hrComp + 5 * tCoreComp));
}

export function classifyPsiTag(psi: number, spo2: number, passState: number): RiskTag {
  if (passState === 2 || passState === 3 || spo2 < 85 || psi >= 6.5 || spo2 < 90) {
    return 'CRIT';
  }
  if (psi >= 3.0 || spo2 < 94) {
    return 'WARN';
  }
  return 'SAFE';
}

function normalizeNodeId(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 255) return 1;
  return num;
}

/**
 * Mem-parsing satu baris string dari receiver LoRa:
 * - Format 0: JSON stream dari firmware/scada_base_station/src/main.cpp
 * - Format 1: Metadata RSSI/SNR dari sketsa uji 06_radio_lora_rx.ino
 * - Format 2: Baris teks telemetri dari 05_multi_sensor_fusion.ino -> 06_radio_lora_rx.ino
 */
export function parseSerialLine(
  rawLine: string,
  context: {
    nextPacketSeq: number;
    lastRssi: number | null;
    lastSnr: number | null;
    tsMsOverride?: number;
  },
): ParsedSerialLine {
  const cleanLine = rawLine.trim();
  if (!cleanLine) return null;

  const nowMs = typeof context.tsMsOverride === 'number' ? context.tsMsOverride : Date.now();
  const dateObj = new Date(nowMs);
  const timestamp = dateObj.toLocaleTimeString('id-ID', { hour12: false });
  const isoTime = dateObj.toISOString();

  // Format 0: JSON Stream dari scada_base_station/src/main.cpp
  if (cleanLine.startsWith('{') && cleanLine.endsWith('}')) {
    try {
      const obj = JSON.parse(cleanLine) as Record<string, unknown>;
      if (obj.type !== 'telemetry') return null;

      const nodeId = normalizeNodeId(obj.node_id);
      const hr = Number(obj.hr) || 0;
      const spo2 = Number(obj.spo2) || 0;
      const temp = Number(obj.temp) || 0;
      const pass = Number(obj.pass) || 0;
      const risk = Number(obj.risk) || 0;

      const rssi = obj.rssi !== undefined ? parseInt(String(obj.rssi), 10) : context.lastRssi;
      const snr = obj.snr !== undefined ? parseFloat(String(obj.snr)) : context.lastSnr;

      const psi = computeMoranPsi(hr, temp);
      const riskTags: RiskTag[] = ['SAFE', 'WARN', 'CRIT'];
      const alarmStates: AlarmState[] = ['OK', 'PRE', 'SOS', 'SOS'];

      return {
        type: 'TELEMETRY',
        timestamp,
        isoTime,
        tsMs: nowMs,
        nodeId,
        node: `SCaDA Cuff #${nodeId}`,
        hr,
        spo2,
        temp,
        psi,
        psiTag: riskTags[risk] ?? classifyPsiTag(psi, spo2, pass),
        stat: pass === 0 ? 'MOVE' : 'STILL',
        alarm: alarmStates[pass] ?? 'OK',
        pkt: context.nextPacketSeq,
        rssi: Number.isFinite(rssi) ? rssi : null,
        snr: Number.isFinite(snr) ? snr : null,
      };
    } catch {
      return null;
    }
  }

  // Format 1: Baris Metadata RSSI & SNR
  if (cleanLine.includes('PAKET MASUK') || cleanLine.includes('RSSI:')) {
    const rssiMatch = cleanLine.match(/RSSI:\s*(-?\d+)\s*dBm/i);
    const snrMatch = cleanLine.match(/SNR:\s*(-?[\d.]+)\s*dB/i);
    const rssi = rssiMatch ? parseInt(rssiMatch[1], 10) : context.lastRssi;
    const snr = snrMatch ? parseFloat(snrMatch[1]) : context.lastSnr;

    return {
      type: 'METADATA',
      rssi: rssi !== null && Number.isFinite(rssi) ? rssi : null,
      snr: snr !== null && Number.isFinite(snr) ? snr : null,
    };
  }

  // Format 2: Baris Data Telemetri Modular Teks
  if (cleanLine.includes('HR:') && cleanLine.includes('SpO2:')) {
    const hrMatch = cleanLine.match(/HR:\s*(\d+)/i);
    const spo2Match = cleanLine.match(/SpO2:\s*(\d+)/i);
    const tempMatch = cleanLine.match(/Temp:\s*([\d.]+)/i);
    if (!hrMatch || !spo2Match || !tempMatch) return null;

    const psiMatch = cleanLine.match(/PSI:\s*([\d.]+)(?:\(([A-Za-z]+)\))?/i);
    const statMatch = cleanLine.match(/Stat:\s*([A-Za-z0-9_-]+)/i);
    const alarmMatch = cleanLine.match(/Alarm:\s*([A-Za-z0-9_-]+)/i);
    const pktMatch = cleanLine.match(/Pkt:\s*(\d+)/i);
    const nodeMatch = cleanLine.match(/(?:Data Diterima\s*:\s*)?([A-Za-z0-9\s#]+?)\s*\|/i);
    const nodeNameRaw = nodeMatch ? nodeMatch[1].trim() : 'Cuff #1';
    const idMatch = nodeNameRaw.match(/#(\d+)/);
    const nodeId = normalizeNodeId(idMatch ? idMatch[1] : 1);

    const rawTag = psiMatch?.[2]?.toUpperCase();
    const psiTag: RiskTag =
      rawTag === 'CRIT' || rawTag === 'WARN' || rawTag === 'SAFE' ? rawTag : 'SAFE';
    const rawStat = statMatch?.[1]?.toUpperCase();
    const stat: MotionStatus = rawStat === 'STILL' ? 'STILL' : 'MOVE';
    const rawAlarm = alarmMatch?.[1]?.toUpperCase();
    const alarm: AlarmState =
      rawAlarm === 'SOS' || rawAlarm === 'PRE' || rawAlarm === 'OK' ? rawAlarm : 'OK';

    return {
      type: 'TELEMETRY',
      timestamp,
      isoTime,
      tsMs: nowMs,
      nodeId,
      node: nodeNameRaw,
      hr: parseInt(hrMatch[1], 10),
      spo2: parseInt(spo2Match[1], 10),
      temp: parseFloat(tempMatch[1]),
      psi: psiMatch ? parseFloat(psiMatch[1]) : 0,
      psiTag,
      stat,
      alarm,
      pkt: pktMatch ? parseInt(pktMatch[1], 10) : context.nextPacketSeq,
      rssi: context.lastRssi,
      snr: context.lastSnr,
    };
  }

  return null;
}
