import type { DemoMode, WorkerProfile } from '../types/telemetry';
import { classifyPsiTag, computeMoranPsi } from './telemetryParser';

export interface DemoPacket {
  rawLine: string;
  tsMs: number;
}

export interface DemoScenarioBundle {
  packets: DemoPacket[];
  workers: WorkerProfile[];
  initialSelectedNodeId: number;
  nodeElapsedOverrides: Record<number, number>;
}

export function buildDemoScenario(
  mode: DemoMode,
  nowMs = Date.now(),
): DemoScenarioBundle {
  const packets: DemoPacket[] = [];
  const nodeElapsedOverrides: Record<number, number> = {};

  const pushPkt = (
    nodeId: number,
    tsMs: number,
    hr: number,
    spo2: number,
    temp: number,
    pass = 0,
    rssi = -58,
  ) => {
    const psi = computeMoranPsi(hr, temp);
    const riskTag = classifyPsiTag(psi, spo2, pass);
    const risk = riskTag === 'CRIT' ? 2 : riskTag === 'WARN' ? 1 : 0;

    packets.push({
      tsMs,
      rawLine: JSON.stringify({
        type: 'telemetry',
        node_id: nodeId,
        hr: Math.round(hr),
        spo2: Math.round(spo2),
        temp: Number(temp.toFixed(1)),
        rr: 0,
        pass,
        risk,
        rssi,
        snr: 8.5,
      }),
    });
  };

  if (mode === 'multi' || mode === 'multi-sos') {
    const workers: WorkerProfile[] = [
      { nodeId: 1, name: 'Andi Pratama', zone: 'Boiler A', createdAt: new Date(nowMs).toISOString() },
      { nodeId: 2, name: 'Budi Santoso', zone: 'Ruang Bakar', createdAt: new Date(nowMs).toISOString() },
      { nodeId: 3, name: 'Citra Dewi', zone: 'Koridor Evakuasi', createdAt: new Date(nowMs).toISOString() },
    ];

    // Bangun riwayat panjang (~15 menit) agar pemilih rentang 1m/5m/15m/30m langsung terlihat nyata
    // sambil menjaga 60 detik terakhir berinterval 1 detik agar window AI 60s akurat
    const start15m = nowMs - 15 * 60_000;
    for (let m = 0; m < 14; m++) {
      const baseTs = start15m + m * 60_000;
      for (let s = 0; s < 4; s++) {
        const ts = baseTs + s * 15_000;
        pushPkt(1, ts, 74 + Math.sin(m + s) * 2, 98, 34.4, 0, -56);
        // Node #2 istirahat 6 menit awal (m < 6) lalu meningkat bertahap ke beban aktif
        const n2Hr = m < 6 ? 76 + Math.sin(s) * 1.5 : 84 + (m - 6) * 6.5;
        const n2Temp = m < 6 ? 34.5 : 34.6 + (m - 6) * 0.14;
        pushPkt(2, ts, n2Hr, m < 6 ? 98 : 96, n2Temp, 0, -63);
        // Node #3: baseline istirahat (m < 5), puncak kerja (m = 5..13), lalu pemulihan di 60s terakhir
        const n3Hr = m < 5 ? 74 + Math.sin(s) * 1.2 : 112 + (m - 5) * 4.5;
        const n3Temp = m < 5 ? 34.4 : 35.1 + (m - 5) * 0.1;
        pushPkt(3, ts, n3Hr, 96, n3Temp, 0, -61);
      }
    }

    const last60s = nowMs - 60_000;
    // Node #1: Istirahat Normal
    for (let i = 0; i < 60; i++) {
      pushPkt(1, last60s + i * 1000, 74 + Math.sin(i * 0.25) * 1.5, 98, 34.4, 0, -56);
    }

    // Node #2: Beban Aktif (atau SOS pada multi-sos)
    if (mode === 'multi-sos') {
      for (let i = 0; i < 59; i++) {
        pushPkt(2, last60s + i * 1000, 134 + i * 0.52, 92 - i * 0.08, 35.8 + i * 0.015, 0, -68);
      }
      pushPkt(2, nowMs, 166, 87, 36.9, 2, -71);
    } else {
      for (let i = 0; i < 60; i++) {
        pushPkt(2, last60s + i * 1000, 132 + i * 0.45, 95, 35.6 + i * 0.012, 0, -64);
      }
    }

    // Node #3: Pemulihan
    for (let i = 0; i < 60; i++) {
      pushPkt(3, last60s + i * 1000, 148 - i * 0.85, 97, 35.9 - i * 0.01, 0, -60);
    }

    nodeElapsedOverrides[1] = 0;
    nodeElapsedOverrides[2] = 0;
    nodeElapsedOverrides[3] = 0;

    return {
      packets,
      workers,
      initialSelectedNodeId: 1,
      nodeElapsedOverrides,
    };
  }

  // Mode single-node klasik
  const t0 = nowMs - 120_000;
  let seq = 0;
  const pushSingle = (hr: number, spo2: number, temp: number, pass = 0, rssi = -58) => {
    pushPkt(1, t0 + seq * 1000, hr, spo2, temp, pass, rssi);
    seq++;
  };

  if (mode === 'kalibrasi') {
    for (let i = 0; i < 5; i++) pushSingle(74, 98, 34.4, 0);
  } else if (mode === 'rest') {
    for (let i = 0; i < 40; i++) pushSingle(74 + Math.sin(i * 0.25) * 1.5, 98, 34.4, 0);
  } else if (mode === 'strain') {
    for (let i = 0; i < 20; i++) pushSingle(74, 98, 34.4, 0);
    for (let i = 0; i < 60; i++) pushSingle(115 + i * 0.55, 97, 34.8 + i * 0.015, 0);
  } else if (mode === 'recovery') {
    for (let i = 0; i < 20; i++) pushSingle(74, 98, 34.4, 0);
    for (let i = 0; i < 25; i++) pushSingle(110 + i * 1.5, 96, 35.8, 0);
    for (let i = 0; i < 60; i++) pushSingle(148 - i * 0.85, 97, 35.9 - i * 0.01, 0);
  } else if (mode === 'sos') {
    for (let i = 0; i < 20; i++) pushSingle(74, 98, 34.4, 0);
    for (let i = 0; i < 59; i++) pushSingle(132 + i * 0.55, 92 - i * 0.08, 35.8 + i * 0.015, 0);
    pushSingle(166, 87, 38.4, 2, -64);
  } else if (mode === 'lost') {
    for (let i = 0; i < 25; i++) pushSingle(84, 97, 35.1, 0, -96);
  }

  nodeElapsedOverrides[1] = mode === 'lost' ? 24 : 0;

  return {
    packets,
    workers: [],
    initialSelectedNodeId: 1,
    nodeElapsedOverrides,
  };
}
