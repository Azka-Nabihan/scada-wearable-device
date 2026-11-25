mod logger;
mod serial;

use serial::SerialManager;
use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(SerialManager::default())
        .invoke_handler(tauri::generate_handler![
            serial::list_serial_ports,
            serial::connect_serial_port,
            serial::disconnect_serial_port,
            logger::get_auto_save_dir,
            logger::append_session_csv_line,
            logger::write_csv_export,
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::Destroyed = event {
                let manager = window.state::<SerialManager>();
                manager.disconnect();
            }
        })
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan aplikasi SCaDA Command Center");
}
