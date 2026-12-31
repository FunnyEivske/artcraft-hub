use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use crate::catalog::find_catalog_entry;
use crate::models::{get_hub_home, InstalledAppInfo};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[cfg(target_os = "windows")]
pub fn extract_msi_guid(s: &str) -> Option<String> {
    if let Some(start) = s.find('{') {
        if let Some(end) = s[start..].find('}') {
            let guid = &s[start..=start + end];
            if guid.len() >= 36 {
                return Some(guid.to_string());
            }
        }
    }
    None
}

pub fn get_installed_versions_map() -> HashMap<String, InstalledAppInfo> {
    let file_path = get_hub_home().join("installed_versions.json");
    if let Ok(content) = fs::read_to_string(&file_path) {
        if let Ok(map) = serde_json::from_str::<HashMap<String, InstalledAppInfo>>(&content) {
            return map;
        }
    }
    HashMap::new()
}

pub fn save_installed_versions_map(map: &HashMap<String, InstalledAppInfo>) {
    let hub_home = get_hub_home();
    let _ = fs::create_dir_all(&hub_home);
    let file_path = hub_home.join("installed_versions.json");
    if let Ok(json) = serde_json::to_string_pretty(map) {
        let _ = fs::write(file_path, json);
    }
}

/// Checks whether a given candidate filename belongs to a specific app without matching
/// unrelated Storytold apps (only `photocraft` may match legacy `ArtCraft.exe` / `ArtCraft.app`).
pub fn is_valid_binary_name_for_app(app_id: &str, file_name: &str) -> bool {
    let lower = file_name.to_lowercase();
    if lower.contains("installer") || lower.contains("setup") || lower.ends_with(".msi") {
        return false;
    }
    let id_lower = app_id.to_lowercase();
    if lower == "artcraft.exe" || lower == "artcraft.app" || lower == "artcraft" {
        return id_lower == "photocraft";
    }
    true
}

#[cfg(not(target_os = "android"))]
fn find_binary_in_dir(dir: &Path, app_id: &str, os: &str, depth: usize) -> Option<String> {
    if depth > 4 || !dir.is_dir() {
        return None;
    }
    let entries = fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        let file_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string();
        if path.is_file() {
            if !is_valid_binary_name_for_app(app_id, &file_name) {
                continue;
            }
            let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("");
            let matches_ext = (os == "windows" && ext.eq_ignore_ascii_case("exe"))
                || (os == "linux"
                    && (ext.eq_ignore_ascii_case("appimage") || ext.is_empty()));
            if matches_ext {
                let file_len = entry.metadata().map(|m| m.len()).unwrap_or(0);
                if file_len > 50_000 {
                    return Some(path.to_string_lossy().to_string());
                }
            }
        } else if path.is_dir() {
            if os == "macos" && file_name.to_lowercase().ends_with(".app") {
                if is_valid_binary_name_for_app(app_id, &file_name) {
                    return Some(path.to_string_lossy().to_string());
                }
            } else if let Some(found) = find_binary_in_dir(&path, app_id, os, depth + 1) {
                return Some(found);
            }
        }
    }
    None
}

#[cfg(not(target_os = "android"))]
fn find_in_path_env(names: &[&str]) -> Option<String> {
    if let Ok(path_var) = std::env::var("PATH") {
        let sep = if cfg!(target_os = "windows") { ';' } else { ':' };
        for dir in path_var.split(sep) {
            if dir.is_empty() {
                continue;
            }
            for name in names {
                let candidate = Path::new(dir).join(name);
                if candidate.is_file() {
                    return Some(candidate.to_string_lossy().to_string());
                }
            }
        }
    }
    None
}

#[cfg(target_os = "android")]
pub fn detect_android_package_installed(package_name: &str) -> bool {
    if package_name.is_empty() {
        return false;
    }
    if let Ok(output) = std::process::Command::new("pm")
        .args(["list", "packages", package_name])
        .output()
    {
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            return stdout
                .lines()
                .any(|line| line.trim() == format!("package:{}", package_name));
        }
    }
    false
}

#[cfg(not(target_os = "android"))]
#[allow(dead_code)]
pub fn detect_android_package_installed(_package_name: &str) -> bool {
    false
}

pub fn detect_local_app_binary(app_id: &str) -> Option<String> {
    #[cfg(target_os = "android")]
    {
        if let Some(entry) = find_catalog_entry(app_id) {
            if let Some(android) = entry.android {
                if detect_android_package_installed(&android.package_name) {
                    return Some(android.package_name);
                }
            }
        }
        return None;
    }

    #[cfg(not(target_os = "android"))]
    {
        let hub_home = get_hub_home();
        let os = std::env::consts::OS;

        // 1. Check user's Hub installation: ~/ArtCraftHub/Apps/{app_id}/
        let hub_app_dir = hub_home.join("Apps").join(app_id);
        if let Some(found) = find_binary_in_dir(&hub_app_dir, app_id, os, 0) {
            return Some(found);
        }

        let app_name = find_catalog_entry(app_id)
            .map(|e| e.name)
            .unwrap_or_else(|| app_id.to_string());

        // 2. Platform-specific system locations
        if os == "linux" {
            let mut candidates: Vec<PathBuf> = vec![
                PathBuf::from(format!("/usr/bin/{}", app_id)),
                PathBuf::from(format!("/usr/local/bin/{}", app_id)),
                PathBuf::from(format!("/snap/bin/{}", app_id)),
            ];
            if let Some(home) = dirs::home_dir() {
                candidates.push(home.join(".local/bin").join(app_id));
                candidates.push(home.join(".local/bin").join(format!("{}.AppImage", app_id)));
            }
            let flatpak_ids: &[&str] = match app_id {
                "blender" => &["org.blender.Blender"],
                "krita" => &["org.kde.krita"],
                "audacity" => &["org.audacityteam.Audacity"],
                "obs" => &["com.obsproject.Studio"],
                _ => &[],
            };
            for fid in flatpak_ids {
                candidates.push(PathBuf::from("/var/lib/flatpak/exports/bin").join(fid));
                if let Some(home) = dirs::home_dir() {
                    candidates.push(home.join(".local/share/flatpak/exports/bin").join(fid));
                }
            }
            for c in candidates {
                if c.is_file() {
                    return Some(c.to_string_lossy().to_string());
                }
            }
            let lower_id = app_id.to_lowercase();
            let lower_name = app_name.to_lowercase();
            return find_in_path_env(&[app_id, &lower_id, &lower_name]);
        }

        if os == "macos" {
            let mut roots = vec![PathBuf::from("/Applications")];
            if let Some(home) = dirs::home_dir() {
                roots.push(home.join("Applications"));
            }
            let bundle_names: Vec<String> = match app_id {
                "obs" => vec!["OBS.app".into(), "OBS Studio.app".into()],
                "krita" => vec!["krita.app".into(), "Krita.app".into()],
                "photocraft" => vec!["PhotoCraft.app".into(), "ArtCraft.app".into()],
                _ => vec![format!("{}.app", app_name), format!("{}.app", app_id)],
            };
            for root in roots {
                for bundle in &bundle_names {
                    let candidate = root.join(bundle);
                    if candidate.exists() {
                        return Some(candidate.to_string_lossy().to_string());
                    }
                }
            }
            return None;
        }

        if os == "windows" {
            let prog_files = [
                std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into()),
                std::env::var("ProgramFiles(x86)").unwrap_or_else(|_| r"C:\Program Files (x86)".into()),
                format!(
                    r"{}\Programs",
                    std::env::var("LOCALAPPDATA").unwrap_or_default()
                ),
            ];

            match app_id {
                "blender" => {
                    for base in [r"C:\Program Files\Blender Foundation", r"C:\Program Files (x86)\Blender Foundation"] {
                        if let Ok(entries) = fs::read_dir(base) {
                            for entry in entries.flatten() {
                                let candidate = entry.path().join("blender.exe");
                                if candidate.is_file() {
                                    return Some(candidate.to_string_lossy().to_string());
                                }
                            }
                        }
                    }
                }
                "krita" => {
                    for c in [
                        r"C:\Program Files\Krita (x64)\bin\krita.exe",
                        r"C:\Program Files\Krita\bin\krita.exe",
                        r"C:\Program Files (x86)\Krita\bin\krita.exe",
                    ] {
                        if Path::new(c).is_file() {
                            return Some(c.to_string());
                        }
                    }
                }
                "obs" => {
                    for base in &prog_files {
                        let c = PathBuf::from(base).join("obs-studio/bin/64bit/obs64.exe");
                        if c.is_file() {
                            return Some(c.to_string_lossy().to_string());
                        }
                    }
                }
                "audacity" => {
                    for base in &prog_files {
                        for exe in ["Audacity.exe", "audacity.exe"] {
                            let c = PathBuf::from(base).join("Audacity").join(exe);
                            if c.is_file() {
                                return Some(c.to_string_lossy().to_string());
                            }
                        }
                    }
                }
                _ => {
                    for base in &prog_files {
                        if base.is_empty() {
                            continue;
                        }
                        let p_base = PathBuf::from(base);
                        let mut candidates = vec![
                            p_base.join(&app_name).join(format!("{}.exe", app_id)),
                            p_base.join(&app_name).join(format!("{}.exe", app_name)),
                            p_base.join(app_id).join(format!("{}.exe", app_id)),
                            p_base.join(app_id).join(format!("{}.exe", app_name)),
                            p_base.join("Storytold").join(&app_name).join(format!("{}.exe", app_id)),
                            p_base.join("Storytold").join(&app_name).join(format!("{}.exe", app_name)),
                            p_base.join("ArtCraft").join(&app_name).join(format!("{}.exe", app_id)),
                            p_base.join("ArtCraft").join(&app_name).join(format!("{}.exe", app_name)),
                            p_base.join("OpenArt").join(&app_name).join(format!("{}.exe", app_id)),
                            p_base.join("OpenArt").join(&app_name).join(format!("{}.exe", app_name)),
                        ];
                        // ONLY PhotoCraft may match legacy ArtCraft.exe!
                        if app_id == "photocraft" {
                            candidates.push(p_base.join("ArtCraft").join("ArtCraft.exe"));
                            candidates.push(p_base.join("ArtCraft").join("artcraft.exe"));
                        }
                        for c in candidates {
                            if c.is_file() {
                                return Some(c.to_string_lossy().to_string());
                            }
                        }
                    }
                }
            }
        }

        None
    }
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct WindowsInstalledApp {
    pub display_name: String,
    pub display_version: String,
    pub uninstall_string: String,
    pub install_location: String,
}

#[allow(unused_variables)]
pub fn find_windows_installed_app(app_name: &str, app_id: &str) -> Option<WindowsInstalledApp> {
    #[cfg(target_os = "windows")]
    {
        let hives = [
            r"HKLM\Software\Microsoft\Windows\CurrentVersion\Uninstall",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall",
            r"HKLM\Software\Wow6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
        ];

        let name_lower = app_name.to_lowercase();
        let id_lower = app_id.to_lowercase();

        for hive in &hives {
            let mut cmd = std::process::Command::new("reg");
            cmd.args(["query", hive, "/s", "/f", app_name]);
            cmd.creation_flags(CREATE_NO_WINDOW);
            if let Ok(out) = cmd.output() {
                let stdout = String::from_utf8_lossy(&out.stdout);
                for line in stdout.lines() {
                    let trimmed = line.trim();
                    if !trimmed.starts_with("HKEY_") {
                        continue;
                    }
                    let mut key_cmd = std::process::Command::new("reg");
                    key_cmd.args(["query", trimmed]);
                    key_cmd.creation_flags(CREATE_NO_WINDOW);
                    if let Ok(k_out) = key_cmd.output() {
                        let text = String::from_utf8_lossy(&k_out.stdout);
                        let mut name = String::new();
                        let mut version = String::new();
                        let mut uninstall = String::new();
                        let mut location = String::new();

                        for k_line in text.lines() {
                            let parts: Vec<&str> = k_line.trim().split_whitespace().collect();
                            if parts.len() >= 3 {
                                let prop = parts[0];
                                let val = parts[2..].join(" ");
                                if prop.eq_ignore_ascii_case("DisplayName") {
                                    name = val;
                                } else if prop.eq_ignore_ascii_case("DisplayVersion") {
                                    version = val;
                                } else if prop.eq_ignore_ascii_case("UninstallString") {
                                    uninstall = val;
                                } else if prop.eq_ignore_ascii_case("InstallLocation") {
                                    location = val;
                                }
                            }
                        }

                        let n_low = name.to_lowercase();
                        let matches_app = n_low.contains(&name_lower)
                            || n_low.contains(&id_lower)
                            || (id_lower == "photocraft" && n_low.contains("artcraft"));
                        if matches_app && (!uninstall.is_empty() || !location.is_empty()) {
                            return Some(WindowsInstalledApp {
                                display_name: name,
                                display_version: version,
                                uninstall_string: uninstall,
                                install_location: location,
                            });
                        }
                    }
                }
            }
        }
    }
    None
}
