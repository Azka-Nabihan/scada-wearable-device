import { invoke } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import type { TelemetryReading, WorkerProfile } from '../types/telemetry';
import { isTauriRuntime } from './runtime';
import { resolveWorkerDisplay } from './workerRegistry';

export const CSV_HEADERS = [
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

export const CSV_HEADER_LINE = CSV_HEADERS.join(',');

export function formatCsvRowLine(
  item: TelemetryReading,
  workers: WorkerProfile[] = [],
): string {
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
  ].join(',');
}

export async function exportTelemetryCsv(
  records: TelemetryReading[],
  workers: WorkerProfile[] = [],
): Promise<boolean> {
  if (records.length === 0) return false;

  const rows = records.map((item) => formatCsvRowLine(item, workers));
  const csvContent = [CSV_HEADER_LINE, ...rows].join('\r\n');

  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const filename = `scada_telemetry_${dateStr}_${timeStr}.csv`;

  if (isTauriRuntime()) {
    const selectedPath = await save({
      defaultPath: filename,
      filters: [{ name: 'CSV Telemetry', extensions: ['csv'] }],
    });
    if (!selectedPath) return false;
    await invoke('write_csv_export', { path: selectedPath, content: csvContent });
    return true;
  }

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
