import { describe, expect, it } from 'vitest';
import { buildDemoScenario } from '../demoScenarios';
import {
  applyParsedLineToSession,
  createEmptySession,
  evaluateGlobalSafety,
  MAX_HISTORY_POINTS,
} from '../sessionEngine';

describe('multi-node session isolation & 30m+ buffer', () => {
  it('isolates history, baseline, and AI predictions between nodes', () => {
    const baseWorkers = [
      { nodeId: 1, name: 'Andi', zone: 'Boiler A', createdAt: '2026-11-25T00:00:00Z' },
      { nodeId: 2, name: 'Budi', zone: 'Ruang Bakar', createdAt: '2026-11-25T00:00:00Z' },
    ];
    let session = { ...createEmptySession(baseWorkers), isConnected: true };
    const t0 = 1_700_000_000_000;

    // Phase 1: 20 baseline packets for both Node 1 and Node 2 at rest
    for (let i = 0; i < 20; i++) {
      const ts = t0 + i * 1000;
      const pkt1 = JSON.stringify({
        type: 'telemetry',
        node_id: 1,
        hr: 74,
        spo2: 98,
        temp: 34.4,
        pass: 0,
        risk: 0,
        rssi: -55,
        snr: 9.0,
      });
      const pkt2 = JSON.stringify({
        type: 'telemetry',
        node_id: 2,
        hr: 76,
        spo2: 98,
        temp: 34.5,
        pass: 0,
        risk: 0,
        rssi: -64,
        snr: 7.5,
      });
      session = applyParsedLineToSession(session, pkt1, ts, ts).next;
      session = applyParsedLineToSession(session, pkt2, ts, ts).next;
    }

    // Phase 2: Interleave 65 packets of Node 1 (resting) and Node 2 (active strain -> SOS)
    for (let i = 0; i < 65; i++) {
      const ts = t0 + (20 + i) * 1000;
      const pkt1 = JSON.stringify({
        type: 'telemetry',
        node_id: 1,
        hr: 74,
        spo2: 98,
        temp: 34.4,
        pass: 0,
        risk: 0,
        rssi: -55,
        snr: 9.0,
      });
      const pkt2 = JSON.stringify({
        type: 'telemetry',
        node_id: 2,
        hr: Math.round(115 + i * 0.55),
        spo2: i === 64 ? 88 : 95,
        temp: Number((34.8 + i * 0.015).toFixed(1)),
        pass: i === 64 ? 2 : 0,
        risk: i === 64 ? 2 : 1,
        rssi: -68,
        snr: 6.5,
      });

      session = applyParsedLineToSession(session, pkt1, ts, ts).next;
      session = applyParsedLineToSession(session, pkt2, ts, ts).next;
    }

    const node1 = session.nodesById[1];
    const node2 = session.nodesById[2];

    expect(node1.totalPackets).toBe(85);
    expect(node2.totalPackets).toBe(85);
    expect(node1.aiBaseline.baseHr).toBe(74);
    expect(node2.aiBaseline.baseHr).toBe(76);
    expect(node1.aiStatus.phase).toBe('READY');
    expect(node2.aiStatus.phase).toBe('READY');
    if (node1.aiStatus.phase === 'READY') {
      expect(node1.aiStatus.prediction.label).toBe('NORMAL_REST');
    }
    if (node2.aiStatus.phase === 'READY') {
      expect(node2.aiStatus.prediction.label).toBe('ACTIVE_STRAIN');
    }

    // Global safety detects SOS on Node #2 even while Node #1 is selected
    expect(session.selectedNodeId).toBe(1);
    const safety = evaluateGlobalSafety(session, t0 + 85_000);
    expect(safety.hasAnySos).toBe(true);
    expect(safety.sosNodeIds).toEqual([2]);
  });

  it('produces valid distinct AI trajectories across multi and multi-sos demo bundles', () => {
    const runDemo = (mode: 'multi' | 'multi-sos') => {
      const now = 1_700_000_000_000;
      const bundle = buildDemoScenario(mode, now);
      let session = {
        ...createEmptySession(bundle.workers),
        isConnected: true,
        isDemoPreview: true,
      };
      for (const pkt of bundle.packets) {
        session = applyParsedLineToSession(session, pkt.rawLine, pkt.tsMs, now).next;
      }
      return { session, safety: evaluateGlobalSafety(session, now) };
    };

    const multi = runDemo('multi');
    const n1 = multi.session.nodesById[1].aiStatus;
    const n2 = multi.session.nodesById[2].aiStatus;
    const n3 = multi.session.nodesById[3].aiStatus;
    expect(n1.phase === 'READY' && n1.prediction.label).toBe('NORMAL_REST');
    expect(n2.phase === 'READY' && n2.prediction.label).toBe('ACTIVE_STRAIN');
    expect(n3.phase === 'READY' && n3.prediction.label).toBe('RECOVERY');

    const multiSos = runDemo('multi-sos');
    expect(multiSos.safety.hasAnySos).toBe(true);
    expect(multiSos.safety.sosNodeIds).toEqual([2]);
    const n2Sos = multiSos.session.nodesById[2].aiStatus;
    expect(n2Sos.phase === 'READY' && n2Sos.prediction.label).toBe('ACTIVE_STRAIN');
  });

  it('retains > 1200 samples (30+ min @ 1.5s) up to MAX_HISTORY_POINTS', () => {
    let session = { ...createEmptySession(), isConnected: true };
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 1350; i++) {
      const ts = t0 + i * 1500;
      const line = JSON.stringify({
        type: 'telemetry',
        node_id: 1,
        hr: 80 + (i % 5),
        spo2: 98,
        temp: 34.8,
        pass: 0,
        risk: 0,
      });
      session = applyParsedLineToSession(session, line, ts, ts).next;
    }

    expect(session.nodesById[1].history.length).toBe(1350);
    expect(session.nodesById[1].history.length).toBeLessThanOrEqual(MAX_HISTORY_POINTS);
    expect(session.sessionLog.length).toBe(1350);
  });
});
