import type { SerialTransport } from '../types/telemetry';
import { isTauriRuntime } from './runtime';
import { TauriSerialTransport } from './tauriSerialTransport';

interface MinimalSerialPort {
  readable: ReadableStream<BufferSource> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<MinimalSerialPort>;
    addEventListener(type: string, listener: EventListener): void;
    removeEventListener(type: string, listener: EventListener): void;
  };
}

/**
 * Implementasi SerialTransport menggunakan Web Serial API (Chrome/Edge).
 * Diisolasi di modul ini agar ke depan mudah ditambah TauriSerialTransport (Rust IPC)
 * tanpa mengubah logika komponen UI atau AI.
 */
export class WebSerialTransport implements SerialTransport {
  private port: MinimalSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<string> | null = null;
  private abortController: AbortController | null = null;
  private readableClosed: Promise<void> | null = null;
  private disconnectHandler: EventListener | null = null;

  get isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  async connect(
    onLine: (line: string) => void,
    onUnexpectedDisconnect: () => void,
  ): Promise<void> {
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) {
      throw new Error(
        'Browser ini tidak mendukung Web Serial API. Buka dashboard di Google Chrome atau Microsoft Edge melalui http://localhost.',
      );
    }

    const port = await nav.serial.requestPort();
    try {
      await port.open({ baudRate: 115200 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Gagal membuka port serial (${msg}). Tutup Serial Monitor Arduino IDE atau scripts/receiver.py terlebih dahulu.`,
      );
    }

    this.port = port;
    this.abortController = new AbortController();

    this.disconnectHandler = () => {
      void this.disconnect();
      onUnexpectedDisconnect();
    };
    nav.serial.addEventListener('disconnect', this.disconnectHandler);

    if (port.readable) {
      const decoder = new TextDecoderStream();
      this.readableClosed = port.readable.pipeTo(decoder.writable, {
        signal: this.abortController.signal,
      });
      this.reader = decoder.readable.getReader();
      void this.readLoop(this.reader, this.abortController.signal, onLine);
    }
  }

  private async readLoop(
    reader: ReadableStreamDefaultReader<string>,
    signal: AbortSignal,
    onLine: (line: string) => void,
  ): Promise<void> {
    let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (line.trim()) {
              onLine(line);
            }
          }
        }
      }
    } catch (err) {
      if (!signal.aborted) {
        console.error('Error membaca stream serial:', err);
      }
    } finally {
      reader.releaseLock();
      if (this.readableClosed) {
        await this.readableClosed.catch(() => undefined);
      }
    }
  }

  async disconnect(): Promise<void> {
    const nav = navigator as NavigatorWithSerial;
    if (this.disconnectHandler && nav.serial) {
      nav.serial.removeEventListener('disconnect', this.disconnectHandler);
      this.disconnectHandler = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // Ignore stream cancel race
      }
      this.reader = null;
    }
    if (this.port) {
      try {
        await this.port.close();
      } catch {
        // Ignore close failure if physically unplugged
      }
      this.port = null;
    }
    this.readableClosed = null;
  }
}

export function createDefaultSerialTransport(): SerialTransport {
  return isTauriRuntime() ? new TauriSerialTransport() : new WebSerialTransport();
}
