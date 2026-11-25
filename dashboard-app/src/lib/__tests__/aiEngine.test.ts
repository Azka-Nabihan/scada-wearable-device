import { describe, expect, it } from 'vitest';
import {
  appendBaselineSample,
  createInitialBaseline,
  evaluateAiTrajectory,
  MODEL_WEIGHTS,
  predictFromFeatures,
} from '../aiEngine';
import { buildDemoScenario } from '../demoScenarios';
import { parseSerialLine } from '../telemetryParser';
import type { HistoryPoint } from '../../types/telemetry';

describe('aiEngine parity & trajectory classification', () => {
  it('matches all parity_samples from model_weights.json within 1e-4 tolerance', () => {
    const samples = MODEL_WEIGHTS.parity_samples ?? [];
    expect(samples.length).toBeGreaterThanOrEqual(3);

    for (const sample of samples) {
      const pred = predictFromFeatures(sample.sample_features);
      expect(pred).not.toBeNull();
      expect(pred!.classId).toBe(sample.expected_class);
      sample.expected_probs.forEach((expectedProb, idx) => {
        expect(Math.abs(pred!.probs[idx] - expectedProb)).toBeLessThan(1e-4);
      });
    }
  });

  it('requires 10 samples before leaving CALIBRATING phase', () => {
    let baseline = createInitialBaseline();
    const history: HistoryPoint[] = [];

    for (let i = 0; i < 9; i++) {
      baseline = appendBaselineSample(baseline, 74, 34.4);
      history.push({ hr: 74, temp: 34.4, psi: 0.4, time: '00:00:00', tsMs: 1000 * i });
    }

    const status = evaluateAiTrajectory(history, baseline);
    expect(status.phase).toBe('CALIBRATING');
  });

  it('classifies demo scenarios rest, strain, recovery, and sos accurately', () => {
    const runScenario = (mode: 'rest' | 'strain' | 'recovery' | 'sos') => {
      const { packets } = buildDemoScenario(mode, 1_700_000_000_000);
      let baseline = createInitialBaseline();
      const history: HistoryPoint[] = [];

      packets.forEach((pkt, idx) => {
        const parsed = parseSerialLine(pkt.rawLine, {
          nextPacketSeq: idx + 1,
          lastRssi: -58,
          lastSnr: 8.5,
          tsMsOverride: pkt.tsMs,
        });
        if (parsed && parsed.type === 'TELEMETRY') {
          baseline = appendBaselineSample(baseline, parsed.hr, parsed.temp);
          history.push({
            hr: parsed.hr,
            temp: parsed.temp,
            psi: parsed.psi,
            time: parsed.timestamp,
            tsMs: parsed.tsMs,
          });
        }
      });

      return evaluateAiTrajectory(history.slice(-60), baseline);
    };

    const rest = runScenario('rest');
    expect(rest.phase).toBe('READY');
    if (rest.phase === 'READY') expect(rest.prediction.label).toBe('NORMAL_REST');

    const strain = runScenario('strain');
    expect(strain.phase).toBe('READY');
    if (strain.phase === 'READY') expect(strain.prediction.label).toBe('ACTIVE_STRAIN');

    const recovery = runScenario('recovery');
    expect(recovery.phase).toBe('READY');
    if (recovery.phase === 'READY') expect(recovery.prediction.label).toBe('RECOVERY');

    const sos = runScenario('sos');
    expect(sos.phase).toBe('READY');
    if (sos.phase === 'READY') expect(sos.prediction.label).toBe('ACTIVE_STRAIN');
  });
});
