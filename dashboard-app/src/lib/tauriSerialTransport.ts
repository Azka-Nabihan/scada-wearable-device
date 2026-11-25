import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { SerialTransport } from '../types/telemetry';

export interface PortEntry {
  portName: string;
  description: string;
  manufacturer: string;
  vid: number | null;
  pid: number | null;
  isEsp32Likely: boolean;
}

export class PortSelectionRequiredError extends Error {
  readonly ports: PortEntry[];
  constructor(ports: PortEntry[]) {
    super('Pilih port COM perangkat ESP32 Base Station.');
    this.name = 'PortSelectionRequiredError';
    this.ports = ports;
  }
}

/**
 * Implementasi SerialTransport menggunakan backend Rust Tauri (serialport v4).
 */
export class TauriSerialTransport implements SerialTransport {
  private unlistenLine: UnlistenFn | null = null;
  private unlistenDisconnect: UnlistenFn | null = null;

  get isSupported(): boolean {
    return true;
  }

  async listPorts(): Promise<PortEntry[]> {
    return invoke<PortEntry[]>('list_serial_ports');
  }

  async connect(
    onLine: (line: string) => void,
    onUnexpectedDisconnect: () => void,
  ): Promise<void> {
    const ports = await this.listPorts();
    const espPorts = ports.filter((p) => p.isEsp32Likely);

    if (espPorts.length === 1) {
      await this.connectToPort(espPorts[0].portName, onLine, onUnexpectedDisconnect);
      return;
    }

    throw new PortSelectionRequiredError(ports);
  }

  async connectToPort(
    portName: string,
    onLine: (line: string) => void,
    onUnexpectedDisconnect: () => void,
  ): Promise<void> {
    await this.cleanupListeners();

    this.unlistenLine = await listen<string>('scada://serial-line', (event) => {
      if (typeof event.payload === 'string' && event.payload.trim()) {
        onLine(event.payload);
      }
    });

    this.unlistenDisconnect = await listen<string>('scada://serial-disconnected', () => {
      void this.disconnect();
      onUnexpectedDisconnect();
    });

    try {
      await invoke('connect_serial_port', {
        portName,
        baudRate: 115200,
      });
    } catch (err) {
      await this.cleanupListeners();
      throw new Error(typeof err === 'string' ? err : err instanceof Error ? err.message : String(err));
    }
  }

  private async cleanupListeners(): Promise<void> {
    if (this.unlistenLine) {
      this.unlistenLine();
      this.unlistenLine = null;
    }
    if (this.unlistenDisconnect) {
      this.unlistenDisconnect();
      this.unlistenDisconnect = null;
    }
  }

  async disconnect(): Promise<void> {
    await this.cleanupListeners();
    try {
      await invoke('disconnect_serial_port');
    } catch {
      // Abaikan jika backend sudah tertutup
    }
  }
}
