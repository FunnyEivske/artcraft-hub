use std::fs;
use crate::models::{get_hub_home, DiagnosticLogEntry};

const MAX_DIAGNOSTIC_ENTRIES: usize = 150;

pub fn format_unix_timestamp(secs: u64) -> String {
    let days = secs / 86400;
    let rem_secs = secs % 86400;
    let hours = rem_secs / 3600;
    let minutes = (rem_secs % 3600) / 60;
    let seconds = rem_secs % 60;

    let z = days as i64 + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y_final = if m <= 2 { y + 1 } else { y };

    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02} UTC",
        y_final, m, d, hours, minutes, seconds
    )
}

pub fn chrono_now() -> String {
    let duration = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    format!("timestamp-{}", duration.as_secs())
}

pub fn generate_id() -> String {
    let duration = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    format!("{:x}", duration.as_millis())
}

pub fn append_diagnostic_log(level: &str, source: &str, message: &str, details: Option<&str>) {
    let hub_home = get_hub_home();
    let logs_dir = hub_home.join("Logs");
    let _ = fs::create_dir_all(&logs_dir);
    let log_file = logs_dir.join("diagnostics.json");
    let mut entries: Vec<DiagnosticLogEntry> = if log_file.exists() {
        fs::read_to_string(&log_file)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    let now = std::time::SystemTime::now();
    let duration = now.duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
    let timestamp_ms = duration.as_millis() as u64;
    let timestamp_str = format_unix_timestamp(duration.as_secs());
    let id = format!("{}-{}", timestamp_ms, (timestamp_ms % 9999) + 1);

    entries.push(DiagnosticLogEntry {
        id,
        timestamp_ms,
        timestamp_str,
        level: level.to_string(),
        source: source.to_string(),
        message: message.to_string(),
        details: details.map(|s| s.to_string()),
    });

    if entries.len() > MAX_DIAGNOSTIC_ENTRIES {
        let remove_count = entries.len() - MAX_DIAGNOSTIC_ENTRIES;
        entries.drain(0..remove_count);
    }

    if let Ok(json) = serde_json::to_string_pretty(&entries) {
        let _ = fs::write(log_file, json);
    }
}

#[tauri::command]
pub async fn get_diagnostic_logs() -> Result<Vec<DiagnosticLogEntry>, String> {
    let log_file = get_hub_home().join("Logs").join("diagnostics.json");
    if !log_file.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(&log_file).map_err(|e| e.to_string())?;
    let entries: Vec<DiagnosticLogEntry> = serde_json::from_str(&content).unwrap_or_default();
    Ok(entries)
}

#[tauri::command]
pub async fn clear_diagnostic_logs() -> Result<bool, String> {
    let log_file = get_hub_home().join("Logs").join("diagnostics.json");
    if log_file.exists() {
        let _ = fs::write(&log_file, "[]");
    }
    Ok(true)
}

#[tauri::command]
pub async fn log_client_diagnostic(
    level: String,
    source: String,
    message: String,
    details: Option<String>,
) -> Result<bool, String> {
    append_diagnostic_log(&level, &source, &message, details.as_deref());
    Ok(true)
}
