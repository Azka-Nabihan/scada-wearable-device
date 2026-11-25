use serde::Serialize;
use serialport::SerialPortType;
use std::io::{ErrorKind, Read};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub const EVENT_SERIAL_LINE: &str = "scada://serial-line";
pub const EVENT_SERIAL_DISCONNECTED: &str = "scada://serial-disconnected";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PortEntry {
    pub port_name: String,
    pub description: String,
    pub manufacturer: String,
    pub vid: Option<u16>,
    pub pid: Option<u16>,
    pub is_esp32_likely: bool,
}

pub fn is_esp32_usb_vid(vid: u16) -> bool {
    matches!(
        vid,
        0x10C4 // Silicon Labs CP210x
            | 0x1A86 // QinHeng CH340 / CH9102
            | 0x0403 // FTDI FT232
            | 0x303A // Espressif Native USB JTAG/Serial
    )
}

pub fn drain_complete_lines(pending: &mut Vec<u8>) -> Vec<String> {
    let mut lines = Vec::new();
    while let Some(pos) = pending.iter().position(|&b| b == b'\n') {
        let raw_line: Vec<u8> = pending.drain(..=pos).collect();
        let trimmed = String::from_utf8_lossy(&raw_line)
            .trim_end_matches(&['\r', '\n'][..])
            .trim()
            .to_string();
        if !trimmed.is_empty() {
            lines.push(trimmed);
        }
    }
    lines
}

struct ActiveConnection {
    stop_flag: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

#[derive(Default)]
pub struct SerialManager {
    active: Mutex<Option<ActiveConnection>>,
}

impl SerialManager {
    pub fn list_ports(&self) -> Result<Vec<PortEntry>, String> {
        let ports = serialport::available_ports()
            .map_err(|e| format!("Gagal memindai port COM: {}", e))?;

        let mut entries: Vec<PortEntry> = ports
            .into_iter()
            .map(|p| match p.port_type {
                SerialPortType::UsbPort(info) => {
                    let likely = is_esp32_usb_vid(info.vid);
                    PortEntry {
                        port_name: p.port_name,
                        description: info
                            .product
                            .unwrap_or_else(|| "Perangkat USB Serial".to_string()),
                        manufacturer: info.manufacturer.unwrap_or_default(),
                        vid: Some(info.vid),
                        pid: Some(info.pid),
                        is_esp32_likely: likely,
                    }
                }
                SerialPortType::BluetoothPort => PortEntry {
                    port_name: p.port_name,
                    description: "Bluetooth Serial".to_string(),
                    manufacturer: String::new(),
                    vid: None,
                    pid: None,
                    is_esp32_likely: false,
                },
                SerialPortType::PciPort => PortEntry {
                    port_name: p.port_name,
                    description: "PCI Serial Port".to_string(),
                    manufacturer: String::new(),
                    vid: None,
                    pid: None,
                    is_esp32_likely: false,
                },
                SerialPortType::Unknown => PortEntry {
                    port_name: p.port_name,
                    description: "Port Serial".to_string(),
                    manufacturer: String::new(),
                    vid: None,
                    pid: None,
                    is_esp32_likely: false,
                },
            })
            .collect();

        entries.sort_by(|a, b| {
            b.is_esp32_likely
                .cmp(&a.is_esp32_likely)
                .then_with(|| a.port_name.cmp(&b.port_name))
        });

        Ok(entries)
    }

    pub fn connect(
        &self,
        app: AppHandle,
        port_name: String,
        baud_rate: u32,
    ) -> Result<(), String> {
        self.disconnect();

        let mut port = serialport::new(&port_name, baud_rate)
            .timeout(Duration::from_millis(250))
            .open()
            .map_err(|e| {
                format!(
                    "Gagal membuka {} ({}). Pastikan Serial Monitor Arduino IDE sudah ditutup.",
                    port_name, e
                )
            })?;

        let stop_flag = Arc::new(AtomicBool::new(false));
        let thread_stop = Arc::clone(&stop_flag);

        let handle = thread::spawn(move || {
            let mut buf = [0u8; 512];
            let mut pending: Vec<u8> = Vec::with_capacity(1024);

            while !thread_stop.load(Ordering::Relaxed) {
                match port.read(&mut buf) {
                    Ok(n) if n > 0 => {
                        pending.extend_from_slice(&buf[..n]);
                        for line in drain_complete_lines(&mut pending) {
                            let _ = app.emit(EVENT_SERIAL_LINE, line);
                        }
                    }
                    Ok(_) => {}
                    Err(ref e)
                        if e.kind() == ErrorKind::TimedOut || e.kind() == ErrorKind::Interrupted =>
                    {
                        continue;
                    }
                    Err(e) => {
                        if !thread_stop.load(Ordering::Relaxed) {
                            let _ = app.emit(EVENT_SERIAL_DISCONNECTED, e.to_string());
                        }
                        break;
                    }
                }
            }
        });

        let mut guard = self.active.lock().map_err(|e| e.to_string())?;
        *guard = Some(ActiveConnection {
            stop_flag,
            handle: Some(handle),
        });

        Ok(())
    }

    pub fn disconnect(&self) {
        if let Ok(mut guard) = self.active.lock() {
            if let Some(mut conn) = guard.take() {
                conn.stop_flag.store(true, Ordering::Relaxed);
                if let Some(handle) = conn.handle.take() {
                    let _ = handle.join();
                }
            }
        }
    }
}

#[tauri::command]
pub fn list_serial_ports(
    manager: tauri::State<'_, SerialManager>,
) -> Result<Vec<PortEntry>, String> {
    manager.list_ports()
}

#[tauri::command]
pub fn connect_serial_port(
    app: AppHandle,
    manager: tauri::State<'_, SerialManager>,
    port_name: String,
    baud_rate: Option<u32>,
) -> Result<(), String> {
    manager.connect(app, port_name, baud_rate.unwrap_or(115200))
}

#[tauri::command]
pub fn disconnect_serial_port(manager: tauri::State<'_, SerialManager>) {
    manager.disconnect();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_common_esp32_usb_vids() {
        assert!(is_esp32_usb_vid(0x10C4)); // CP210x
        assert!(is_esp32_usb_vid(0x1A86)); // CH340
        assert!(is_esp32_usb_vid(0x0403)); // FTDI
        assert!(is_esp32_usb_vid(0x303A)); // Espressif USB
        assert!(!is_esp32_usb_vid(0x1234));
    }

    #[test]
    fn drains_complete_lines_across_partial_chunks() {
        let mut pending = b"{\"type\":\"telemetry\"".to_vec();
        assert!(drain_complete_lines(&mut pending).is_empty());

        pending.extend_from_slice(b",\"hr\":78}\r\n{\"hr\":80");
        let first = drain_complete_lines(&mut pending);
        assert_eq!(first, vec!["{\"type\":\"telemetry\",\"hr\":78}"]);
        assert_eq!(pending, b"{\"hr\":80");

        pending.extend_from_slice(b"}\n");
        let second = drain_complete_lines(&mut pending);
        assert_eq!(second, vec!["{\"hr\":80}"]);
        assert!(pending.is_empty());
    }
}
