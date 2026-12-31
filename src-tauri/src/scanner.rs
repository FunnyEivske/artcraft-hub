use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use base64::Engine;

use crate::models::{get_default_workspace_dir, get_hub_home, RecentProjectFile, ScannerSettings};
use crate::projects::{get_active_projects_dir, get_compatible_apps_for_ext};

pub fn get_scanner_settings_internal() -> ScannerSettings {
    let settings_path = get_hub_home().join("Settings").join("scanner.json");
    if let Ok(content) = fs::read_to_string(&settings_path) {
        if let Ok(settings) = serde_json::from_str::<ScannerSettings>(&content) {
            return settings;
        }
    }
    ScannerSettings::default()
}

#[tauri::command]
pub fn get_scanner_settings() -> Result<ScannerSettings, String> {
    Ok(get_scanner_settings_internal())
}

#[tauri::command]
pub fn save_scanner_settings(settings: ScannerSettings) -> Result<bool, String> {
    let settings_dir = get_hub_home().join("Settings");
    fs::create_dir_all(&settings_dir).map_err(|e| e.to_string())?;
    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    fs::write(settings_dir.join("scanner.json"), json).map_err(|e| e.to_string())?;
    let _ = init_or_update_workspace_folders(settings);
    Ok(true)
}

#[tauri::command]
pub fn init_or_update_workspace_folders(settings: ScannerSettings) -> Result<String, String> {
    let workspace_path = settings
        .openart_workspace_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(get_default_workspace_dir);

    fs::create_dir_all(&workspace_path).map_err(|e| e.to_string())?;

    for folder in &settings.workspace_folders {
        if folder.enabled {
            let f_dir = workspace_path.join(&folder.folder_name);
            let _ = fs::create_dir_all(&f_dir);
            if folder.folder_name == "Blender" || folder.folder_name == "Blender_Assets" {
                for sub in ["Projects", "Assets", "Textures", "Renders"] {
                    let _ = fs::create_dir_all(f_dir.join(sub));
                }
            }
        }
    }

    Ok(workspace_path.to_string_lossy().to_string())
}

fn format_relative_time(last_modified_secs: u64) -> String {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    if last_modified_secs > now {
        return "Nylig".to_string();
    }
    let diff = now - last_modified_secs;
    if diff < 90 {
        "Akkurat nå".to_string()
    } else if diff < 3600 {
        format!("{} min siden", diff / 60)
    } else if diff < 86400 {
        let hours = diff / 3600;
        if hours == 1 {
            "1 time siden".to_string()
        } else {
            format!("{} timer siden", hours)
        }
    } else if diff < 172800 {
        "I går".to_string()
    } else {
        format!("{} dager siden", diff / 86400)
    }
}

fn is_blacklisted_dir(dir_name: &str) -> bool {
    let lower = dir_name.to_lowercase();
    if lower.starts_with('.') && lower.len() > 1 {
        return true;
    }
    matches!(
        lower.as_str(),
        "artcraft-hub"
            | "openart-hub"
            | "artcrafthub"
            | "openart.hub"
            | "src-tauri"
            | "public"
            | "assets"
            | "node_modules"
            | "appdata"
            | "application support"
            | "windows"
            | "temp"
            | "tmp"
            | "cache"
            | ".cache"
            | "caches"
            | "$recycle.bin"
            | "system volume information"
            | "program files"
            | "program files (x86)"
            | "programdata"
            | "venv"
            | ".env"
            | "dist"
            | "build"
            | "target"
            | "site-packages"
            | "recovery"
            | "logs"
            | "screenshots"
            | "skjermbilder"
            | "skjermopptak"
            | "captures"
            | "screen recordings"
            | "opptak"
    )
}

fn is_path_blacklisted(path: &Path, allow_downloads: bool) -> bool {
    let path_str = path.to_string_lossy().to_lowercase();
    let hub_home_str = get_hub_home().to_string_lossy().to_lowercase();
    if path_str.starts_with(&hub_home_str) && !path_str.contains("projects") {
        return true;
    }
    for part in path_str.split(|c| c == '/' || c == '\\') {
        if part.starts_with('.') && part.len() > 1 {
            return true;
        }
        if matches!(
            part,
            "artcraft-hub"
                | "openart-hub"
                | "artcrafthub"
                | "openart.hub"
                | "src-tauri"
                | "appdata"
                | "localappdata"
                | "windows"
                | "temp"
                | "tmp"
                | "cache"
                | "caches"
                | ".cache"
                | "$recycle.bin"
                | "system volume information"
                | "program files"
                | "program files (x86)"
                | "programdata"
                | "node_modules"
                | "site-packages"
                | "venv"
                | "target"
                | "dist"
                | "build"
                | "recovery"
                | "screenshots"
                | "skjermbilder"
                | "skjermopptak"
                | "captures"
                | "screen recordings"
                | "opptak"
        ) {
            return true;
        }
        if !allow_downloads && (part == "downloads" || part == "nedlastinger") {
            return true;
        }
    }
    false
}

fn is_screenshot_filename(file_name: &str) -> bool {
    let lower = file_name.to_lowercase();
    lower.contains("screenshot")
        || lower.contains("skjermbilde")
        || lower.contains("skjermopptak")
        || lower.contains("screen shot")
        || lower.contains("screenclip")
        || lower.contains("screen-shot")
        || lower.contains("capture_")
        || lower.starts_with("prtscr")
        || lower.starts_with("win_")
}

fn is_creative_extension(ext: &str) -> bool {
    matches!(
        ext,
        ".blend"
            | ".fbx"
            | ".obj"
            | ".stl"
            | ".glb"
            | ".gltf"
            | ".dxf"
            | ".dwg"
            | ".step"
            | ".stp"
            | ".iges"
            | ".igs"
            | ".kra"
            | ".ora"
            | ".clip"
            | ".psd"
            | ".svg"
            | ".eps"
            | ".ai"
            | ".vectorcraft"
            | ".png"
            | ".jpg"
            | ".jpeg"
            | ".webp"
            | ".raw"
            | ".cr2"
            | ".nef"
            | ".dng"
            | ".arw"
            | ".tiff"
            | ".tif"
            | ".exr"
            | ".hdr"
            | ".mp4"
            | ".mov"
            | ".mkv"
            | ".webm"
            | ".wav"
            | ".mp3"
            | ".flac"
            | ".ogg"
            | ".idml"
            | ".fig"
            | ".pdf"
    )
}

fn create_recent_file_item(path: &Path, source_app: &str) -> Option<RecentProjectFile> {
    if !path.is_file() {
        return None;
    }
    let metadata = fs::metadata(path).ok()?;
    let modified = metadata
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e.to_lowercase()))
        .unwrap_or_default();
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Fil")
        .to_string();
    let parent_folder = path
        .parent()
        .and_then(|p| p.file_name())
        .and_then(|n| n.to_str())
        .unwrap_or("Mappe")
        .to_string();

    let compatible_apps = get_compatible_apps_for_ext(&ext);
    let recommended_app = match ext.as_str() {
        ".blend" | ".fbx" | ".obj" | ".stl" | ".glb" | ".gltf" => "blender".into(),
        ".dxf" | ".dwg" | ".step" | ".stp" | ".iges" | ".igs" => "cadcraft".into(),
        ".kra" | ".ora" => "krita".into(),
        ".svg" | ".eps" | ".ai" | ".vectorcraft" => "vectorcraft".into(),
        ".mp4" | ".mov" | ".mkv" | ".webm" => "filmcraft".into(),
        ".raw" | ".cr2" | ".nef" | ".dng" | ".arw" => "lightcraft".into(),
        ".pdf" => "pdfcraft".into(),
        ".mg" => "effectcraft".into(),
        ".fig" => "figcraft".into(),
        ".idml" => "designcraft".into(),
        ".wav" | ".mp3" | ".flac" | ".ogg" | ".aac" => "soundcraft".into(),
        _ => "photocraft".into(),
    };

    let has_thumbnail = matches!(
        ext.as_str(),
        ".blend" | ".kra" | ".ora" | ".svg" | ".png" | ".jpg" | ".jpeg" | ".webp"
    );

    Some(RecentProjectFile {
        file_path: path.to_string_lossy().to_string(),
        file_name,
        extension: ext,
        folder: parent_folder,
        size_bytes: metadata.len(),
        last_modified: modified,
        last_modified_str: format_relative_time(modified),
        source_app: source_app.to_string(),
        recommended_app,
        compatible_apps,
        has_thumbnail,
    })
}

fn scan_directory_for_creative_files(
    dir: &Path,
    depth: usize,
    max_depth: usize,
    source_tag: &str,
    settings: &ScannerSettings,
    map: &mut HashMap<String, RecentProjectFile>,
) {
    if depth > max_depth || !dir.is_dir() || is_path_blacklisted(dir, settings.scan_downloads) {
        return;
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            let file_name = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or_default();
            if file_name.starts_with('.') || is_path_blacklisted(&path, settings.scan_downloads) {
                continue;
            }
            if path.is_dir() {
                if !is_blacklisted_dir(file_name) {
                    scan_directory_for_creative_files(
                        &path,
                        depth + 1,
                        max_depth,
                        source_tag,
                        settings,
                        map,
                    );
                }
            } else if path.is_file() {
                let ext = path
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| format!(".{}", e.to_lowercase()))
                    .unwrap_or_default();
                if !is_creative_extension(&ext) {
                    continue;
                }
                if (settings.filter_noise || settings.ignore_screenshots)
                    && is_screenshot_filename(file_name)
                {
                    continue;
                }
                if let Ok(meta) = fs::metadata(&path) {
                    if settings.filter_noise
                        && matches!(ext.as_str(), ".png" | ".jpg" | ".jpeg" | ".webp")
                        && meta.len() < 15_000
                    {
                        continue;
                    }
                    let key = path.to_string_lossy().to_lowercase();
                    if !map.contains_key(&key) {
                        if let Some(item) = create_recent_file_item(&path, source_tag) {
                            map.insert(key, item);
                        }
                    }
                }
            }
        }
    }
}

#[tauri::command]
pub fn discover_all_recent_files(
    custom_settings: Option<ScannerSettings>,
) -> Result<Vec<RecentProjectFile>, String> {
    let settings = custom_settings.unwrap_or_else(get_scanner_settings_internal);
    let mut files_map: HashMap<String, RecentProjectFile> = HashMap::new();

    // 1. Blender recent-files.txt
    if settings.scan_blender {
        let mut lines = Vec::new();
        if let Some(ref custom) = settings.custom_blender_path {
            let p = PathBuf::from(custom.trim());
            if p.is_file() {
                if let Ok(c) = fs::read_to_string(&p) {
                    lines.extend(c.lines().map(|s| s.trim().to_string()));
                }
            }
        }
        if lines.is_empty() {
            #[allow(unused_mut)]
            let mut b_dirs: Vec<PathBuf> = Vec::new();
            #[cfg(target_os = "windows")]
            if let Ok(appdata) = std::env::var("APPDATA") {
                b_dirs.push(PathBuf::from(appdata).join("Blender Foundation/Blender"));
            }
            #[cfg(target_os = "macos")]
            if let Some(h) = dirs::home_dir() {
                b_dirs.push(h.join("Library/Application Support/Blender"));
            }
            #[cfg(target_os = "linux")]
            if let Some(h) = dirs::home_dir() {
                b_dirs.push(h.join(".config/blender"));
            }
            for b_dir in b_dirs {
                if let Ok(entries) = fs::read_dir(b_dir) {
                    for entry in entries.flatten() {
                        let rf = entry.path().join("config/recent-files.txt");
                        if let Ok(c) = fs::read_to_string(rf) {
                            lines.extend(c.lines().map(|s| s.trim().to_string()));
                        }
                    }
                }
            }
        }
        for line in lines {
            if line.is_empty() {
                continue;
            }
            let p = PathBuf::from(&line);
            if p.is_file() {
                let key = p.to_string_lossy().to_lowercase();
                if !files_map.contains_key(&key) {
                    if let Some(item) = create_recent_file_item(&p, "blender") {
                        files_map.insert(key, item);
                    }
                }
            }
        }
    }

    // 2. Krita kritarc
    if settings.scan_krita {
        let mut kritarc_paths = Vec::new();
        if let Some(ref custom) = settings.custom_krita_path {
            let p = PathBuf::from(custom.trim());
            if p.is_file() {
                kritarc_paths.push(p);
            }
        }
        if kritarc_paths.is_empty() {
            #[cfg(target_os = "windows")]
            {
                if let Ok(local) = std::env::var("LOCALAPPDATA") {
                    kritarc_paths.push(PathBuf::from(local).join("kritarc"));
                }
                if let Ok(roam) = std::env::var("APPDATA") {
                    kritarc_paths.push(PathBuf::from(roam).join("kritarc"));
                }
            }
            #[cfg(target_os = "macos")]
            if let Some(h) = dirs::home_dir() {
                kritarc_paths.push(h.join("Library/Preferences/kritarc"));
            }
            #[cfg(target_os = "linux")]
            if let Some(h) = dirs::home_dir() {
                kritarc_paths.push(h.join(".config/kritarc"));
            }
        }
        for kp in kritarc_paths {
            if let Ok(content) = fs::read_to_string(kp) {
                let mut in_recent = false;
                for line in content.lines() {
                    let trimmed = line.trim();
                    if trimmed.starts_with('[') {
                        in_recent = trimmed.eq_ignore_ascii_case("[Recent Files]");
                        continue;
                    }
                    if in_recent || trimmed.starts_with("File") {
                        if let Some(idx) = trimmed.find('=') {
                            let mut val = trimmed[idx + 1..].trim();
                            if val.starts_with("[$e]") {
                                val = &val[4..];
                            }
                            let cleaned = val
                                .replace("file:///", "")
                                .replace("file://", "")
                                .replace("%20", " ");
                            let p = PathBuf::from(cleaned);
                            if p.is_file() {
                                let key = p.to_string_lossy().to_lowercase();
                                if !files_map.contains_key(&key) {
                                    if let Some(item) = create_recent_file_item(&p, "krita") {
                                        files_map.insert(key, item);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. OpenArt Workspace
    let ws_path = settings
        .openart_workspace_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(get_default_workspace_dir);
    if ws_path.is_dir() {
        for folder_cfg in &settings.workspace_folders {
            if folder_cfg.enabled {
                let sub = ws_path.join(&folder_cfg.folder_name);
                if sub.is_dir() {
                    scan_directory_for_creative_files(&sub, 0, 3, "workspace", &settings, &mut files_map);
                }
            }
        }
    }

    // 4. Projects dirs
    if settings.scan_artcraft_projects {
        let active = get_active_projects_dir(&settings);
        if active.is_dir() {
            scan_directory_for_creative_files(&active, 0, 3, "projects", &settings, &mut files_map);
        }
        let legacy = get_hub_home().join("Projects");
        if legacy != active && legacy.is_dir() {
            scan_directory_for_creative_files(&legacy, 0, 3, "projects", &settings, &mut files_map);
        }
    }

    // 5. Standard OS user directories
    #[cfg(not(target_os = "android"))]
    {
        if settings.scan_pictures {
            if let Some(d) = dirs::picture_dir() {
                scan_directory_for_creative_files(&d, 0, 3, "pictures", &settings, &mut files_map);
            }
        }
        if settings.scan_documents {
            if let Some(d) = dirs::document_dir() {
                scan_directory_for_creative_files(&d, 0, 3, "documents", &settings, &mut files_map);
            }
        }
        if settings.scan_desktop {
            if let Some(d) = dirs::desktop_dir() {
                scan_directory_for_creative_files(&d, 0, 2, "desktop", &settings, &mut files_map);
            }
        }
        if settings.scan_downloads {
            if let Some(d) = dirs::download_dir() {
                scan_directory_for_creative_files(&d, 0, 2, "downloads", &settings, &mut files_map);
            }
        }
    }

    // 6. Custom watch folders
    for custom_path_str in &settings.custom_folders {
        let d = PathBuf::from(custom_path_str);
        if d.is_dir() {
            scan_directory_for_creative_files(&d, 0, 4, "custom", &settings, &mut files_map);
        }
    }

    let mut result: Vec<RecentProjectFile> = files_map.into_values().collect();
    result.sort_by(|a, b| b.last_modified.cmp(&a.last_modified));
    result.truncate(60);
    Ok(result)
}

#[tauri::command]
pub fn get_file_thumbnail(file_path: String) -> Result<String, String> {
    let path = PathBuf::from(&file_path);
    if !path.is_file() {
        return Err("Filen finnes ikke".to_string());
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e.to_lowercase()))
        .unwrap_or_default();

    if ext == ".kra" || ext == ".ora" {
        if let Ok(file) = File::open(&path) {
            if let Ok(mut archive) = zip::ZipArchive::new(file) {
                for entry_name in ["preview.png", "mergedimage.png"] {
                    if let Ok(mut entry) = archive.by_name(entry_name) {
                        let mut buf = Vec::new();
                        if entry.read_to_end(&mut buf).is_ok() {
                            let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
                            return Ok(format!("data:image/png;base64,{}", b64));
                        }
                    }
                }
            }
        }
    }

    if ext == ".blend" {
        if let Ok(mut file) = File::open(&path) {
            let mut buffer = vec![0u8; 350_000];
            let n = file.read(&mut buffer).unwrap_or(0);
            buffer.truncate(n);
            if let Some(pos) = buffer.windows(4).position(|w| w == b"TEST") {
                if pos + 32 <= buffer.len() {
                    let w = u32::from_le_bytes([buffer[pos + 24], buffer[pos + 25], buffer[pos + 26], buffer[pos + 27]]);
                    let h = u32::from_le_bytes([buffer[pos + 28], buffer[pos + 29], buffer[pos + 30], buffer[pos + 31]]);
                    let pixel_count = (w as usize) * (h as usize) * 4;
                    let start = pos + 32;
                    let end = start + pixel_count;
                    if w > 0 && w <= 512 && h > 0 && h <= 512 && end <= buffer.len() {
                        let mut bmp = Vec::with_capacity(54 + pixel_count);
                        bmp.extend_from_slice(b"BM");
                        bmp.extend_from_slice(&((54 + pixel_count) as u32).to_le_bytes());
                        bmp.extend_from_slice(&[0, 0, 0, 0]);
                        bmp.extend_from_slice(&54u32.to_le_bytes());
                        bmp.extend_from_slice(&40u32.to_le_bytes());
                        bmp.extend_from_slice(&(w as i32).to_le_bytes());
                        bmp.extend_from_slice(&(h as i32).to_le_bytes());
                        bmp.extend_from_slice(&1u16.to_le_bytes());
                        bmp.extend_from_slice(&32u16.to_le_bytes());
                        bmp.extend_from_slice(&0u32.to_le_bytes());
                        bmp.extend_from_slice(&(pixel_count as u32).to_le_bytes());
                        bmp.extend_from_slice(&2835u32.to_le_bytes());
                        bmp.extend_from_slice(&2835u32.to_le_bytes());
                        bmp.extend_from_slice(&0u32.to_le_bytes());
                        bmp.extend_from_slice(&0u32.to_le_bytes());
                        for chunk in buffer[start..end].chunks_exact(4) {
                            bmp.extend_from_slice(&[chunk[2], chunk[1], chunk[0], chunk[3]]);
                        }
                        let b64 = base64::engine::general_purpose::STANDARD.encode(&bmp);
                        return Ok(format!("data:image/bmp;base64,{}", b64));
                    }
                }
            }
        }
    }

    if ext == ".svg" {
        if let Ok(content) = fs::read_to_string(&path) {
            let b64 = base64::engine::general_purpose::STANDARD.encode(content.as_bytes());
            return Ok(format!("data:image/svg+xml;base64,{}", b64));
        }
    }

    if matches!(ext.as_str(), ".png" | ".jpg" | ".jpeg" | ".webp") {
        if let Ok(metadata) = fs::metadata(&path) {
            if metadata.len() <= 12 * 1024 * 1024 {
                if let Ok(bytes) = fs::read(&path) {
                    let mime = match ext.as_str() {
                        ".png" => "image/png",
                        ".jpg" | ".jpeg" => "image/jpeg",
                        ".webp" => "image/webp",
                        _ => "image/png",
                    };
                    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                    return Ok(format!("data:{};base64,{}", mime, b64));
                }
            }
        }
    }

    Err("Ingen miniatyrbilde-støtte for denne filtypen".to_string())
}
