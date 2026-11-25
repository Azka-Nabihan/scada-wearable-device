import { describe, expect, it } from 'vitest';
import { computeMoranPsi, parseSerialLine } from '../telemetryParser';

describe('telemetryParser & mPSI calculation', () => {
  it('computes Moran mPSI matching firmware psi_calculator.cpp bounds', () => {
    expect(computeMoranPsi(75, 36.0)).toBeCloseTo(0, 5);
    expect(computeMoranPsi(190, 38.7)).toBeCloseTo(10, 5);
    expect(computeMoranPsi(60, 32.0)).toBe(0);
    expect(computeMoranPsi(132.5, 37.35)).toBeCloseTo(5.0, 2);
  });

  it('parses JSON telemetry stream from scada_base_station', () => {
    const raw = JSON.stringify({
      type: 'telemetry',
      node_id: 2,
      hr: 142,
      spo2: 96,
      temp: 37.2,
      rr: 0,
      pass: 2,
      risk: 2,
      rssi: -63,
      snr: 7.5,
    });

    const parsed = parseSerialLine(raw, {
      nextPacketSeq: 12,
      lastRssi: null,
      lastSnr: null,
      tsMsOverride: 1_700_000_000_000,
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe('TELEMETRY');
    if (parsed && parsed.type === 'TELEMETRY') {
      expect(parsed.nodeId).toBe(2);
      expect(parsed.node).toBe('SCaDA Cuff #2');
      expect(parsed.pkt).toBe(12);
      expect(parsed.alarm).toBe('SOS');
      expect(parsed.stat).toBe('STILL');
      expect(parsed.psiTag).toBe('CRIT');
      expect(parsed.rssi).toBe(-63);
      expect(parsed.snr).toBe(7.5);
    }
  });

  it('parses modular text lines from 06_radio_lora_rx', () => {
    const meta = parseSerialLine('[PAKET MASUK!] Panjang: 96 byte | RSSI: -54 dBm | SNR: 8.5 dB', {
      nextPacketSeq: 1,
      lastRssi: null,
      lastSnr: null,
    });
    expect(meta).toEqual({ type: 'METADATA', rssi: -54, snr: 8.5 });

    const data = parseSerialLine(
      'Data Diterima : SCaDA Cuff #3 | HR: 88 BPM | SpO2: 98% | Temp: 35.2 C | PSI: 1.4(SAFE) | Stat: MOVE | Alarm: OK | Pkt: 45',
      {
        nextPacketSeq: 1,
        lastRssi: -54,
        lastSnr: 8.5,
      },
    );
    expect(data).not.toBeNull();
    if (data && data.type === 'TELEMETRY') {
      expect(data.nodeId).toBe(3);
      expect(data.hr).toBe(88);
      expect(data.spo2).toBe(98);
      expect(data.temp).toBe(35.2);
      expect(data.psi).toBe(1.4);
      expect(data.pkt).toBe(45);
      expect(data.rssi).toBe(-54);
    }
  });
});
