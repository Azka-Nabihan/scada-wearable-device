use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub fn sanitize_session_id(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(40)
        .collect();
    if cleaned.is_empty() {
        "default".to_string()
    } else {
        cleaned
    }
}

pub fn append_csv_line_to_path(
    file_path: &PathBuf,
    header: &str,
    row_line: &str,
) -> Result<(), String> {
    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Gagal membuat folder log ({}): {}", parent.display(), e))?;
    }

    let needs_header = match fs::metadata(file_path) {
        Ok(meta) => meta.len() == 0,
        Err(_) => true,
    };

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(file_path)
        .map_err(|e| format!("Gagal membuka file auto-save ({}): {}", file_path.display(), e))?;

    if needs_header {
        writeln!(file, "{}", header)
            .map_err(|e| format!("Gagal menulis header CSV: {}", e))?;
    }
    writeln!(file, "{}", row_line)
        .map_err(|e| format!("Gagal menulis baris CSV: {}", e))?;
    file.flush()
        .map_err(|e| format!("Gagal flush file CSV: {}", e))?;

    Ok(())
}

fn logs_directory(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Gagal mengakses AppLocalData: {}", e))?;
    Ok(base.join("logs"))
}

#[tauri::command]
pub fn get_auto_save_dir(app: AppHandle) -> Result<String, String> {
    let dir = logs_directory(&app)?;
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Gagal menyiapkan folder log ({}): {}", dir.display(), e))?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn append_session_csv_line(
    app: AppHandle,
    session_id: String,
    header: String,
    row_line: String,
) -> Result<String, String> {
    let dir = logs_directory(&app)?;
    let safe_id = sanitize_session_id(&session_id);
    let file_path = dir.join(format!("scada_session_{}.csv", safe_id));
    append_csv_line_to_path(&file_path, &header, &row_line)?;
    Ok(file_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn write_csv_export(path: String, content: String) -> Result<(), String> {
    fs::write(&path, content.as_bytes())
        .map_err(|e| format!("Gagal menyimpan file CSV ke {}: {}", path, e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_session_id_against_path_traversal() {
        assert_eq!(sanitize_session_id("../evil/2026"), "evil2026");
        assert_eq!(sanitize_session_id("20261125_223000"), "20261125_223000");
        assert_eq!(sanitize_session_id("///"), "default");
    }

    #[test]
    fn writes_header_once_and_appends_rows() {
        let tmp = std::env::temp_dir().join("scada_logger_unit_test.csv");
        let _ = fs::remove_file(&tmp);

        append_csv_line_to_path(&tmp, "ColA,ColB", "1,2").unwrap();
        append_csv_line_to_path(&tmp, "ColA,ColB", "3,4").unwrap();

        let content = fs::read_to_string(&tmp).unwrap();
        let _ = fs::remove_file(&tmp);
        assert_eq!(content.lines().collect::<Vec<_>>(), vec!["ColA,ColB", "1,2", "3,4"]);
    }
}
