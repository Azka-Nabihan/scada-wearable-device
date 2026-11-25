import type { TelemetryReading, WorkerProfile } from '../types/telemetry';
import { resolveWorkerDisplay } from './workerRegistry';

export function exportTelemetryCsv(
  records: TelemetryReading[],
  workers: WorkerProfile[] = [],
): boolean {
  if (records.length === 0) return false;

  const headers = [
    'Timestamp',
    'ISO_Time',
    'Packet_ID',
    'Node_ID',
    'Worker_Name',
    'Zone',
    'Heart_Rate_BPM',
    'SpO2_Percent',
    'Skin_Temp_C',
    'PSI_Score',
    'PSI_Status',
    'Motion_Status',
    'Alarm_State',
    'RSSI_dBm',
    'SNR_dB',
    'AI_Trajectory',
    'AI_Confidence',
  ];

  const rows = records.map((item) => {
    const resolved = resolveWorkerDisplay(item.nodeId, workers);
    const workerName = item.workerName ?? resolved.name;
    const zone = item.workerZone ?? resolved.zone;
    return [
      `"${item.timestamp}"`,
      `"${item.isoTime}"`,
      item.pkt,
      item.nodeId,
      `"${workerName.replace(/"/g, '""')}"`,
      `"${zone.replace(/"/g, '""')}"`,
      item.hr,
      item.spo2,
      item.temp.toFixed(2),
      item.psi.toFixed(2),
      `"${item.psiTag}"`,
      `"${item.stat}"`,
      `"${item.alarm}"`,
      item.rssi !== null ? item.rssi : '',
      item.snr !== null ? item.snr : '',
      `"${item.aiLabel ?? ''}"`,
      item.aiConfidence !== undefined && item.aiConfidence !== null
        ? (item.aiConfidence * 100).toFixed(1)
        : '',
    ];
  });

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const filename = `scada_telemetry_${dateStr}_${timeStr}.csv`;

  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
