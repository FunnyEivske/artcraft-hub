use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use crate::diagnostics::{chrono_now, generate_id};
use crate::models::{get_default_workspace_dir, get_hub_home, ProjectFileInfo, ScannerSettings, SmartProject};
use crate::scanner::get_scanner_settings_internal;

pub fn get_compatible_apps_for_ext(ext: &str) -> Vec<String> {
    match ext {
        ".blend" | ".fbx" | ".obj" | ".stl" | ".glb" | ".gltf" => {
            vec!["blender".into(), "texturecraft".into(), "effectcraft".into()]
        }
        ".dxf" | ".dwg" | ".step" | ".stp" | ".iges" | ".igs" => {
            vec!["cadcraft".into(), "blender".into()]
        }
        ".kra" | ".ora" => vec!["krita".into(), "photocraft".into()],
        ".psd" => vec!["photocraft".into(), "krita".into(), "lightcraft".into()],
        ".png" | ".jpg" | ".jpeg" | ".webp" => {
            vec!["photocraft".into(), "krita".into(), "lightcraft".into()]
        }
        ".svg" | ".eps" | ".ai" | ".vectorcraft" => {
            vec!["vectorcraft".into(), "designcraft".into(), "figcraft".into(), "anicraft".into()]
        }
        ".mp4" | ".mov" | ".mkv" | ".webm" => {
            vec!["filmcraft".into(), "effectcraft".into(), "blender".into()]
        }
        ".raw" | ".cr2" | ".nef" | ".dng" | ".arw" => {
            vec!["lightcraft".into(), "photocraft".into()]
        }
        ".pdf" => vec!["pdfcraft".into(), "designcraft".into()],
        ".mg" | ".json" => vec!["effectcraft".into(), "figcraft".into(), "materialcraft".into()],
        ".fig" => vec!["figcraft".into()],
        ".idml" => vec!["designcraft".into()],
        ".wav" | ".mp3" | ".flac" | ".ogg" | ".aac" => {
            vec!["soundcraft".into(), "audacity".into(), "filmcraft".into()]
        }
        ".docx" | ".doc" | ".odt" | ".rtf" | ".txt" | ".md" => {
            vec!["wordcraft".into(), "pdfcraft".into()]
        }
        ".pptx" | ".ppt" | ".odp" => vec!["deckcraft".into(), "pdfcraft".into()],
        ".xlsx" | ".xls" | ".csv" | ".tsv" | ".ods" => vec!["gridcraft".into()],
        _ => vec!["photocraft".into(), "vectorcraft".into()],
    }
}

pub fn get_active_projects_dir(settings: &ScannerSettings) -> PathBuf {
    if let Some(ref custom) = settings.custom_projects_path {
        if !custom.trim().is_empty() {
            return PathBuf::from(custom.trim());
        }
    }
    let ws = settings
        .openart_workspace_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(get_default_workspace_dir);
    let ws_proj = ws.join("Projects");
    if ws_proj.exists() {
        return ws_proj;
    }
    let legacy = get_hub_home().join("Projects");
    if legacy.exists() {
        return legacy;
    }
    ws_proj
}

fn traverse_project_files(root_dir: &Path, current_dir: &Path, list: &mut Vec<ProjectFileInfo>) {
    if let Ok(entries) = fs::read_dir(current_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() {
                let file_name = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("")
                    .to_string();
                if file_name == "project.artcraft.json" {
                    continue;
                }
                let ext = path
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| format!(".{}", e.to_lowercase()))
                    .unwrap_or_default();
                let size_bytes = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
                let relative = path
                    .strip_prefix(root_dir)
                    .unwrap_or(&path)
                    .to_string_lossy()
                    .replace('\\', "/");
                let folder = relative.split('/').next().unwrap_or("Hovedmappe").to_string();
                list.push(ProjectFileInfo {
                    name: file_name,
                    relative_path: relative,
                    absolute_path: path.to_string_lossy().to_string(),
                    compatible_apps: get_compatible_apps_for_ext(&ext),
                    extension: ext,
                    size_bytes,
                    folder,
                });
            } else if path.is_dir() {
                traverse_project_files(root_dir, &path, list);
            }
        }
    }
}

fn scan_single_project(project_dir: &Path) -> Result<SmartProject, String> {
    let folder_name = project_dir
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Ukjent prosjekt")
        .to_string();

    let manifest_path = project_dir.join("project.artcraft.json");
    let mut proj_id = format!("proj-{}", folder_name);
    let mut proj_name = folder_name;
    let mut proj_type = "Generelt prosjekt".to_string();
    let mut description = String::new();
    let mut created_at = chrono_now();
    let mut updated_at = chrono_now();
    let mut recommended_apps = vec!["photocraft".to_string(), "vectorcraft".to_string()];
    let mut structure: Option<Vec<String>> = None;

    if let Ok(content) = fs::read_to_string(&manifest_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
            if let Some(v) = json.get("id").and_then(|v| v.as_str()) {
                proj_id = v.to_string();
            }
            if let Some(v) = json.get("name").and_then(|v| v.as_str()) {
                proj_name = v.to_string();
            }
            if let Some(v) = json.get("type").and_then(|v| v.as_str()) {
                proj_type = v.to_string();
            }
            if let Some(v) = json.get("description").and_then(|v| v.as_str()) {
                description = v.to_string();
            }
            if let Some(v) = json.get("createdAt").and_then(|v| v.as_str()) {
                created_at = v.to_string();
            }
            if let Some(v) = json.get("updatedAt").and_then(|v| v.as_str()) {
                updated_at = v.to_string();
            }
            if let Some(apps) = json.get("recommendedApps").and_then(|v| v.as_array()) {
                recommended_apps = apps
                    .iter()
                    .filter_map(|v| v.as_str().map(String::from))
                    .collect();
            }
            if let Some(st) = json.get("structure").and_then(|v| v.as_array()) {
                let s_list: Vec<String> = st
                    .iter()
                    .filter_map(|v| v.as_str().map(String::from))
                    .collect();
                if !s_list.is_empty() {
                    structure = Some(s_list);
                }
            }
        }
    }

    let mut files = Vec::new();
    traverse_project_files(project_dir, project_dir, &mut files);

    Ok(SmartProject {
        id: proj_id,
        name: proj_name,
        project_type: proj_type,
        description,
        created_at,
        updated_at,
        folder_path: project_dir.to_string_lossy().to_string(),
        files,
        recommended_apps,
        structure,
    })
}

#[tauri::command]
pub fn create_smart_project(
    project_name: String,
    project_type: String,
    description: String,
) -> Result<SmartProject, String> {
    let sanitized_name = project_name
        .trim()
        .replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
    if sanitized_name.is_empty() {
        return Err("Ugyldig prosjektnavn".to_string());
    }

    let settings = get_scanner_settings_internal();
    let is_blender = project_type.to_lowercase().contains("blender")
        || project_type.to_lowercase().contains("3d");

    let ws_path = settings
        .openart_workspace_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(get_default_workspace_dir);

    let target_parent = if is_blender {
        let bp = ws_path.join("Blender").join("Projects");
        let _ = fs::create_dir_all(&bp);
        if bp.exists() {
            bp
        } else {
            get_active_projects_dir(&settings)
        }
    } else {
        get_active_projects_dir(&settings)
    };

    let project_dir = target_parent.join(&sanitized_name);
    if project_dir.exists() {
        return Err(format!("Et prosjekt med navnet '{}' finnes allerede", sanitized_name));
    }
    fs::create_dir_all(&project_dir).map_err(|e| e.to_string())?;

    let (subfolders, recommended): (Vec<&str>, Vec<String>) = match project_type.as_str() {
        "Blender 3D Modellering & Sculpt" | "3D Modellering" | "3D & Modellering" => (
            vec!["01_References", "02_Textures_and_Materials", "03_HighPoly_Sculpt", "04_LowPoly_Retopo", "05_Renders", "06_Exports_FBX_OBJ"],
            vec!["blender".into(), "texturecraft".into(), "photocraft".into()],
        ),
        "Blender 3D Animasjon & Rigg" | "3D Animasjon" | "3D & Animasjon" => (
            vec!["01_Storyboards_and_References", "02_Characters_and_Rigs", "03_Animation_Caches", "04_Frames_and_Renders", "05_Audio_and_Voice", "06_Final_Video"],
            vec!["blender".into(), "filmcraft".into(), "soundcraft".into()],
        ),
        "Blender VFX & Simulering" | "VFX & Simulering" => (
            vec!["01_Footage_and_Plates", "02_Simulation_Cache_Physics", "03_Textures_and_Shaders", "04_Compositing_Nodes", "05_Renders"],
            vec!["blender".into(), "effectcraft".into(), "filmcraft".into()],
        ),
        "Blender Game Assets & Props" | "Game Assets & Spillprops" => (
            vec!["01_Concept_Art", "02_HighPoly", "03_LowPoly", "04_Baked_PBR_Maps", "05_Engine_Exports_GLTF_FBX"],
            vec!["blender".into(), "texturecraft".into(), "materialcraft".into()],
        ),
        "Brand Identity" | "Vektor & Logo" => (
            vec!["01_References", "02_Vectors_and_Patterns", "03_Photos_and_Textures", "04_Audio_and_Video", "05_Exports"],
            vec!["vectorcraft".into(), "designcraft".into(), "figcraft".into()],
        ),
        "Foto & Retusj" | "Fotografi" => (
            vec!["01_References", "02_RAW_and_Originals", "03_Edits_and_Layers", "04_Exports_Web", "05_Print_Ready"],
            vec!["lightcraft".into(), "photocraft".into(), "krita".into()],
        ),
        "Digital Maling" | "Illustrasjon" => (
            vec!["01_Skisser_og_Referanser", "02_Kra_Prosjektfiler", "03_Paletter_og_Brushes", "04_Eksporter_og_Trykk"],
            vec!["krita".into(), "photocraft".into(), "anicraft".into()],
        ),
        "Film & Motion" | "Video & VFX" | "Videoproduksjon" => (
            vec!["01_Raw_Footage", "02_Audio_and_Music", "03_Graphics_and_Titles", "04_Timeline_Edits", "05_Rendered_Videos"],
            vec!["filmcraft".into(), "effectcraft".into(), "soundcraft".into()],
        ),
        _ => (
            vec!["01_References", "02_Assets_and_Textures", "03_Working_Files", "04_Renders_and_Output", "05_Exports"],
            vec!["blender".into(), "photocraft".into(), "vectorcraft".into(), "krita".into()],
        ),
    };

    for sub in &subfolders {
        fs::create_dir_all(project_dir.join(sub)).map_err(|e| e.to_string())?;
    }

    let manifest = serde_json::json!({
        "id": format!("proj-{}", generate_id()),
        "name": sanitized_name,
        "type": project_type,
        "description": description,
        "createdAt": chrono_now(),
        "updatedAt": chrono_now(),
        "structure": subfolders,
        "recommendedApps": recommended,
    });
    let _ = fs::write(
        project_dir.join("project.artcraft.json"),
        serde_json::to_string_pretty(&manifest).unwrap_or_default(),
    );

    scan_single_project(&project_dir)
}

#[tauri::command]
pub fn scan_projects_and_files() -> Result<Vec<SmartProject>, String> {
    let settings = get_scanner_settings_internal();
    let active_dir = get_active_projects_dir(&settings);
    fs::create_dir_all(&active_dir).map_err(|e| e.to_string())?;

    let ws_path = settings
        .openart_workspace_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(get_default_workspace_dir);

    let mut dirs_to_scan = vec![active_dir];
    for extra in [
        ws_path.join("Projects"),
        ws_path.join("Blender").join("Projects"),
        get_hub_home().join("Projects"),
    ] {
        if extra.exists() && !dirs_to_scan.contains(&extra) {
            dirs_to_scan.push(extra);
        }
    }

    let mut projects = Vec::new();
    let mut seen = HashSet::new();
    for p_dir in dirs_to_scan {
        if let Ok(entries) = fs::read_dir(&p_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    let key = path.to_string_lossy().to_lowercase();
                    if seen.insert(key) {
                        if let Ok(proj) = scan_single_project(&path) {
                            projects.push(proj);
                        }
                    }
                }
            }
        }
    }

    projects.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(projects)
}

#[tauri::command]
pub fn import_file_to_project(
    file_path: String,
    project_name: String,
    subfolder: String,
    copy_only: bool,
) -> Result<String, String> {
    let source_path = PathBuf::from(&file_path);
    if !source_path.exists() {
        return Err("Kildefilen finnes ikke lenger på disken".to_string());
    }
    let file_name = source_path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Ugyldig filnavn".to_string())?;

    let settings = get_scanner_settings_internal();
    let target_dir = get_active_projects_dir(&settings)
        .join(&project_name)
        .join(&subfolder);
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;
    let destination = target_dir.join(file_name);

    if copy_only {
        fs::copy(&source_path, &destination)
            .map_err(|e| format!("Kunne ikke kopiere filen: {}", e))?;
        Ok(format!(
            "Kopierte '{}' til '{}' / {}",
            file_name, project_name, subfolder
        ))
    } else {
        if fs::rename(&source_path, &destination).is_err() {
            fs::copy(&source_path, &destination)
                .map_err(|e| format!("Kunne ikke flytte filen: {}", e))?;
            let _ = fs::remove_file(&source_path);
        }
        Ok(format!(
            "Flyttet '{}' til '{}' / {}",
            file_name, project_name, subfolder
        ))
    }
}
