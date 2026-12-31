use std::fs;
use std::path::PathBuf;

use crate::catalog::get_app_catalog;
use crate::models::{get_default_workspace_dir, get_hub_home, SystemInfo};
use crate::palettes::get_default_palettes;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub fn get_system_info() -> Result<SystemInfo, String> {
    let os = std::env::consts::OS.to_string();
    let arch = std::env::consts::ARCH.to_string();
    let is_mobile = matches!(os.as_str(), "android" | "ios");
    let hub_home = get_hub_home();
    let apps_dir = hub_home.join("Apps");
    let webapps_dir = hub_home.join("WebApps");
    let projects_dir = hub_home.join("Projects");
    let assets_dir = hub_home.join("Assets");

    fs::create_dir_all(&hub_home).map_err(|e| e.to_string())?;
    fs::create_dir_all(&apps_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&webapps_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&projects_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;

    if !is_mobile {
        for app in get_app_catalog() {
            let _ = fs::create_dir_all(apps_dir.join(&app.id));
        }
    }

    let installed_file = hub_home.join("installed_versions.json");
    if !installed_file.exists() {
        let _ = fs::write(&installed_file, "{}");
    }

    let palettes_file = assets_dir.join("palettes.json");
    if !palettes_file.exists() {
        let defaults = get_default_palettes();
        if let Ok(json) = serde_json::to_string_pretty(&defaults) {
            let _ = fs::write(&palettes_file, json);
        }
    }

    Ok(SystemInfo {
        os,
        arch,
        hub_home: hub_home.to_string_lossy().to_string(),
        apps_dir: apps_dir.to_string_lossy().to_string(),
        webapps_dir: webapps_dir.to_string_lossy().to_string(),
        projects_dir: projects_dir.to_string_lossy().to_string(),
        assets_dir: assets_dir.to_string_lossy().to_string(),
        hub_version: env!("CARGO_PKG_VERSION").to_string(),
        is_mobile,
    })
}

#[tauri::command]
pub fn get_default_workspace_dir_path() -> Result<String, String> {
    Ok(get_default_workspace_dir().to_string_lossy().to_string())
}

#[tauri::command]
pub fn open_path_in_explorer(path: String) -> Result<bool, String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err("Stien finnes ikke på disken".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer").arg(&p).spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(&p).spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open").arg(&p).spawn();
    }
    #[cfg(target_os = "android")]
    {
        let _ = p;
        return Err("Filutforsker er ikke tilgjengelig direkte på Android ennå.".to_string());
    }

    Ok(true)
}

#[tauri::command]
pub async fn pick_custom_folder() -> Result<Option<String>, String> {
    #[cfg(target_os = "android")]
    {
        return Ok(None);
    }

    #[cfg(target_os = "windows")]
    {
        tokio::task::spawn_blocking(|| {
            let mut cmd = std::process::Command::new("powershell");
            cmd.args([
                "-NoProfile",
                "-Command",
                "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; $dialog = New-Object System.Windows.Forms.FolderBrowserDialog; $dialog.Description = 'Velg mappe for OpenArt Hub'; if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.SelectedPath }",
            ]);
            cmd.creation_flags(CREATE_NO_WINDOW);
            match cmd.output() {
                Ok(out) => {
                    let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !path.is_empty() && PathBuf::from(&path).is_dir() {
                        Ok(Some(path))
                    } else {
                        Ok(None)
                    }
                }
                Err(e) => Err(format!("Kunne ikke åpne mappevalg: {}", e)),
            }
        })
        .await
        .map_err(|e| e.to_string())?
    }

    #[cfg(target_os = "macos")]
    {
        tokio::task::spawn_blocking(|| {
            let output = std::process::Command::new("osascript")
                .args([
                    "-e",
                    "POSIX path of (choose folder with prompt \"Velg mappe for OpenArt Hub\")",
                ])
                .output();
            match output {
                Ok(out) => {
                    let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !path.is_empty() && PathBuf::from(&path).is_dir() {
                        Ok(Some(path))
                    } else {
                        Ok(None)
                    }
                }
                Err(_) => Ok(None),
            }
        })
        .await
        .map_err(|e| e.to_string())?
    }

    #[cfg(target_os = "linux")]
    {
        tokio::task::spawn_blocking(|| {
            if let Ok(out) = std::process::Command::new("zenity")
                .args(["--file-selection", "--directory", "--title=Velg mappe for OpenArt Hub"])
                .output()
            {
                let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !path.is_empty() && PathBuf::from(&path).is_dir() {
                    return Ok(Some(path));
                }
                if out.status.code() == Some(1) {
                    return Ok(None);
                }
            }
            if let Ok(out) = std::process::Command::new("kdialog")
                .args(["--getexistingdirectory", ".", "--title", "Velg mappe for OpenArt Hub"])
                .output()
            {
                let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !path.is_empty() && PathBuf::from(&path).is_dir() {
                    return Ok(Some(path));
                }
            }
            Ok(None)
        })
        .await
        .map_err(|e| e.to_string())?
    }
}

#[tauri::command]
pub async fn pick_custom_file() -> Result<Option<String>, String> {
    #[cfg(target_os = "android")]
    {
        return Ok(None);
    }

    #[cfg(target_os = "windows")]
    {
        tokio::task::spawn_blocking(|| {
            let mut cmd = std::process::Command::new("powershell");
            cmd.args([
                "-NoProfile",
                "-Command",
                "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; $dialog = New-Object System.Windows.Forms.OpenFileDialog; $dialog.Title = 'Velg fil (f.eks. recent-files.txt eller kritarc)'; if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.FileName }",
            ]);
            cmd.creation_flags(CREATE_NO_WINDOW);
            match cmd.output() {
                Ok(out) => {
                    let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !path.is_empty() && PathBuf::from(&path).is_file() {
                        Ok(Some(path))
                    } else {
                        Ok(None)
                    }
                }
                Err(e) => Err(format!("Kunne ikke åpne filvalg: {}", e)),
            }
        })
        .await
        .map_err(|e| e.to_string())?
    }

    #[cfg(target_os = "macos")]
    {
        tokio::task::spawn_blocking(|| {
            let output = std::process::Command::new("osascript")
                .args([
                    "-e",
                    "POSIX path of (choose file with prompt \"Velg konfigurasjonsfil for OpenArt Hub\")",
                ])
                .output();
            match output {
                Ok(out) => {
                    let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !path.is_empty() && PathBuf::from(&path).is_file() {
                        Ok(Some(path))
                    } else {
                        Ok(None)
                    }
                }
                Err(_) => Ok(None),
            }
        })
        .await
        .map_err(|e| e.to_string())?
    }

    #[cfg(target_os = "linux")]
    {
        tokio::task::spawn_blocking(|| {
            if let Ok(out) = std::process::Command::new("zenity")
                .args(["--file-selection", "--title=Velg konfigurasjonsfil for OpenArt Hub"])
                .output()
            {
                let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !path.is_empty() && PathBuf::from(&path).is_file() {
                    return Ok(Some(path));
                }
                if out.status.code() == Some(1) {
                    return Ok(None);
                }
            }
            if let Ok(out) = std::process::Command::new("kdialog")
                .args(["--getopenfilename", ".", "--title", "Velg konfigurasjonsfil for OpenArt Hub"])
                .output()
            {
                let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !path.is_empty() && PathBuf::from(&path).is_file() {
                    return Ok(Some(path));
                }
            }
            Ok(None)
        })
        .await
        .map_err(|e| e.to_string())?
    }
}
