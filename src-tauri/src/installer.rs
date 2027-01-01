use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

use crate::catalog::find_catalog_entry;
use crate::detection::{
    detect_local_app_binary, get_installed_versions_map, save_installed_versions_map,
};
use crate::diagnostics::{append_diagnostic_log, chrono_now};
use crate::models::{get_hub_home, DownloadProgressPayload, InstalledAppInfo};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

pub static INSTALL_MUTEX: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn emit_progress(
    app: &AppHandle,
    app_id: &str,
    downloaded: u64,
    total: u64,
    percent: f32,
    status: &str,
    message: &str,
) {
    let _ = app.emit(
        "download-progress",
        DownloadProgressPayload {
            app_id: app_id.to_string(),
            downloaded,
            total,
            percent,
            status: status.to_string(),
            message: message.to_string(),
        },
    );
}

pub fn verify_sha256(bytes: &[u8], expected_hex: &str) -> bool {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let result = hasher.finalize();
    let hex: String = result.iter().map(|b| format!("{:02x}", b)).collect();
    hex.eq_ignore_ascii_case(expected_hex.trim())
}

#[cfg(target_os = "linux")]
fn write_linux_desktop_entry(app_id: &str, app_name: &str, exec_path: &Path) {
    if let Some(home) = dirs::home_dir() {
        let apps_dir = home.join(".local/share/applications");
        if fs::create_dir_all(&apps_dir).is_ok() {
            let desktop_file = apps_dir.join(format!("openart-{}.desktop", app_id));
            let content = format!(
                "[Desktop Entry]\n\
Type=Application\n\
Name={name}\n\
Exec=\"{exec}\" %U\n\
Terminal=false\n\
Categories=Graphics;AudioVideo;Utility;\n\
Comment=Installed and managed by OpenArt Hub\n",
                name = app_name,
                exec = exec_path.to_string_lossy()
            );
            let _ = fs::write(desktop_file, content);
        }
    }
}

#[tauri::command]
pub async fn install_or_update_app(
    app: AppHandle,
    app_id: String,
    download_url: String,
    target_type: String,
    version: String,
    expected_sha256: Option<String>,
) -> Result<String, String> {
    let _lock = INSTALL_MUTEX.lock().await;

    if download_url.trim().is_empty() {
        let err_msg = format!("Installasjonspakken for «{}» er ikke tilgjengelig ennå.", app_id);
        emit_progress(&app, &app_id, 0, 100, 0.0, "error", &err_msg);
        return Err(err_msg);
    }

    let hub_home = get_hub_home();
    let apps_dir = hub_home.join("Apps").join(&app_id);
    let webapps_dir = hub_home.join("WebApps").join(&app_id);
    fs::create_dir_all(&apps_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&webapps_dir).map_err(|e| e.to_string())?;

    let os = std::env::consts::OS;
    let raw_name = download_url
        .split('?')
        .next()
        .unwrap_or("")
        .split('/')
        .last()
        .unwrap_or("");
    let lower_name = raw_name.to_lowercase();
    let app_name = find_catalog_entry(&app_id)
        .map(|e| e.name)
        .unwrap_or_else(|| app_id.clone());

    let is_zip = lower_name.ends_with(".zip");
    let is_tar = lower_name.ends_with(".tar.xz") || lower_name.ends_with(".tar.gz");
    let is_appimage = lower_name.ends_with(".appimage");
    let is_dmg = lower_name.ends_with(".dmg");
    let is_apk = lower_name.ends_with(".apk");

    let installer_name = if is_zip {
        "archive.zip".to_string()
    } else if is_appimage {
        format!("{}.AppImage", app_id)
    } else if !raw_name.is_empty() {
        raw_name.to_string()
    } else {
        match os {
            "windows" => format!("{}-setup.msi", app_id),
            "macos" => format!("{}.dmg", app_id),
            "android" => format!("{}.apk", app_id),
            _ => format!("{}.AppImage", app_id),
        }
    };

    let target_file = if target_type == "web" {
        webapps_dir.join("package.zip")
    } else {
        apps_dir.join(&installer_name)
    };
    let part_file = if target_type == "web" {
        webapps_dir.join("package.zip.part")
    } else {
        apps_dir.join(format!("{}.part", installer_name))
    };

    emit_progress(
        &app,
        &app_id,
        0,
        100,
        5.0,
        "starting",
        &format!("Starter nedlasting av {} ({})...", app_id, target_type),
    );

    let client = reqwest::Client::builder()
        .user_agent(concat!("OpenArt-Hub/", env!("CARGO_PKG_VERSION")))
        .build()
        .unwrap_or_default();

    let response = client.get(&download_url).send().await;
    let mut current_bytes = 0u64;
    let mut hasher = Sha256::new();
    let mut success_download = false;

    if let Ok(resp) = response {
        if resp.status().is_success() {
            let total_size = resp.content_length().unwrap_or(25_000_000);
            let file = File::create(&part_file).map_err(|e| format!("Kunne ikke opprette midlertidig fil: {}", e))?;
            let mut writer = BufWriter::with_capacity(64 * 1024, file);
            let mut stream = resp.bytes_stream();
            let mut last_emit = Instant::now();
            let mut stream_err: Option<String> = None;

            while let Some(chunk) = stream.next().await {
                match chunk {
                    Ok(bytes) => {
                        if let Err(e) = writer.write_all(&bytes) {
                            stream_err = Some(format!("Kunne ikke skrive til disk: {}", e));
                            break;
                        }
                        hasher.update(&bytes);
                        current_bytes += bytes.len() as u64;
                        if last_emit.elapsed() >= Duration::from_millis(200) {
                            let percent = ((current_bytes as f32 / total_size as f32) * 90.0).min(90.0);
                            emit_progress(
                                &app,
                                &app_id,
                                current_bytes,
                                total_size,
                                percent,
                                "downloading",
                                &format!(
                                    "Laster ned... {:.1} MB / {:.1} MB",
                                    current_bytes as f64 / 1_048_576.0,
                                    total_size as f64 / 1_048_576.0
                                ),
                            );
                            last_emit = Instant::now();
                        }
                    }
                    Err(e) => {
                        stream_err = Some(format!("Nedlasting avbrutt: {}", e));
                        break;
                    }
                }
            }

            if let Some(err_msg) = stream_err {
                drop(writer);
                let _ = fs::remove_file(&part_file);
                emit_progress(&app, &app_id, 0, 100, 0.0, "error", &err_msg);
                return Err(err_msg);
            }

            if let Err(e) = writer.flush() {
                drop(writer);
                let _ = fs::remove_file(&part_file);
                let err_msg = format!("Kunne ikke lagre nedlastet fil: {}", e);
                emit_progress(&app, &app_id, 0, 100, 0.0, "error", &err_msg);
                return Err(err_msg);
            }
            drop(writer);
            success_download = true;
        }
    }

    if !success_download || current_bytes == 0 {
        let _ = fs::remove_file(&part_file);
        let err_msg = format!(
            "Kunne ikke laste ned {} fra {}. Filen er utilgjengelig.",
            app_id, download_url
        );
        emit_progress(&app, &app_id, 0, 100, 0.0, "error", &err_msg);
        return Err(err_msg);
    }

    let actual_hex: String = hasher
        .finalize()
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect();

    if let Some(ref expected) = expected_sha256 {
        let trimmed = expected.trim();
        if !trimmed.is_empty() && !actual_hex.eq_ignore_ascii_case(trimmed) {
            let _ = fs::remove_file(&part_file);
            let err_msg = format!(
                "Sikkerhetssjekk feilet for {}: SHA-256 sjekksummen stemmer ikke overens. Installasjonen ble avbrutt.",
                app_id
            );
            append_diagnostic_log(
                "ERROR",
                "integrity_check",
                &err_msg,
                Some(&format!("expected: {}, actual: {}", trimmed, actual_hex)),
            );
            emit_progress(&app, &app_id, 0, 100, 0.0, "error", &err_msg);
            return Err(err_msg);
        }
    }

    let _ = fs::remove_file(&target_file);
    fs::rename(&part_file, &target_file)
        .map_err(|e| format!("Kunne ikke flytte nedlastet fil: {}", e))?;

    emit_progress(
        &app,
        &app_id,
        current_bytes,
        current_bytes,
        94.0,
        "extracting",
        "Klargjør og installerer applikasjonen...",
    );

    let mut executable_path: Option<String> = None;

    if target_type == "web" {
        // Offline web bundle extraction
        let zip_file_path = target_file.clone();
        let dest_clone = webapps_dir.clone();
        let extracted = tokio::task::spawn_blocking(move || -> bool {
            let ok = if let Ok(file) = File::open(&zip_file_path) {
                if let Ok(mut archive) = zip::ZipArchive::new(file) {
                    archive.extract(&dest_clone).is_ok()
                } else {
                    false
                }
            } else {
                false
            };
            let _ = fs::remove_file(&zip_file_path);
            ok
        })
        .await
        .unwrap_or(false);

        if !extracted {
            let err_msg = format!("Kunne ikke pakke ut offline-pakken for {}.", app_id);
            emit_progress(&app, &app_id, 0, 100, 0.0, "error", &err_msg);
            return Err(err_msg);
        }
        executable_path = Some(webapps_dir.to_string_lossy().to_string());
    } else {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if is_appimage {
                if let Ok(metadata) = fs::metadata(&target_file) {
                    let mut perms = metadata.permissions();
                    perms.set_mode(0o755);
                    let _ = fs::set_permissions(&target_file, perms);
                }
            }
        }

        if is_apk {
            executable_path = Some(target_file.to_string_lossy().to_string());
            let pkg_name = find_catalog_entry(&app_id)
                .and_then(|e| e.android.map(|a| a.package_name))
                .unwrap_or_else(|| format!("com.openart.{}", app_id));
            append_diagnostic_log(
                "INFO",
                "install_android",
                &format!("Lastet ned og verifiserte APK for {}", app_name),
                Some(&target_file.to_string_lossy()),
            );
            #[cfg(target_os = "android")]
            {
                let _ = app.emit(
                    "android-install-apk",
                    serde_json::json!({
                        "app_id": app_id,
                        "app_name": app_name,
                        "package_name": pkg_name,
                        "path": target_file.to_string_lossy().to_string(),
                    }),
                );
                emit_progress(
                    &app,
                    &app_id,
                    100,
                    100,
                    100.0,
                    "completed",
                    &format!("APK verifisert — åpner Android-installatør for {}...", app_name),
                );
                return Ok(format!("INSTALL_APK:{}", target_file.to_string_lossy()));
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = pkg_name;
            }
        } else if is_zip {
            let zip_path = target_file.clone();
            let dest = apps_dir.clone();
            tokio::task::spawn_blocking(move || {
                if let Ok(file) = File::open(&zip_path) {
                    if let Ok(mut archive) = zip::ZipArchive::new(file) {
                        let _ = archive.extract(&dest);
                    }
                }
                let _ = fs::remove_file(&zip_path);
            })
            .await
            .ok();
            executable_path = detect_local_app_binary(&app_id);
        } else if is_tar {
            #[cfg(unix)]
            {
                let tar_path = target_file.clone();
                let dest = apps_dir.clone();
                let ok = tokio::task::spawn_blocking(move || {
                    let status = std::process::Command::new("tar")
                        .args(["-xf", &tar_path.to_string_lossy(), "-C", &dest.to_string_lossy()])
                        .status();
                    let _ = fs::remove_file(&tar_path);
                    status.map(|s| s.success()).unwrap_or(false)
                })
                .await
                .unwrap_or(false);
                if ok {
                    executable_path = detect_local_app_binary(&app_id);
                    #[cfg(target_os = "linux")]
                    if let Some(ref exec) = executable_path {
                        write_linux_desktop_entry(&app_id, &app_name, Path::new(exec));
                    }
                }
            }
        } else if is_appimage {
            #[cfg(target_os = "linux")]
            {
                write_linux_desktop_entry(&app_id, &app_name, &target_file);
                executable_path = Some(target_file.to_string_lossy().to_string());
            }
        } else if is_dmg {
            #[cfg(target_os = "macos")]
            {
                let dmg_path = target_file.clone();
                let dest_fallback = apps_dir.clone();
                executable_path = tokio::task::spawn_blocking(move || -> Option<String> {
                    let mount_point = format!("/tmp/openart_mount_{}", std::process::id());
                    let _ = fs::create_dir_all(&mount_point);
                    let attached = std::process::Command::new("hdiutil")
                        .args(["attach", "-nobrowse", "-quiet", "-mountpoint", &mount_point, &dmg_path.to_string_lossy()])
                        .status()
                        .map(|s| s.success())
                        .unwrap_or(false);
                    if !attached {
                        let _ = std::process::Command::new("open").arg(&dmg_path).spawn();
                        return None;
                    }
                    let mut installed_app: Option<String> = None;
                    let target_root = dirs::home_dir()
                        .map(|h| h.join("Applications"))
                        .unwrap_or(dest_fallback);
                    let _ = fs::create_dir_all(&target_root);
                    if let Ok(entries) = fs::read_dir(&mount_point) {
                        for entry in entries.flatten() {
                            let p = entry.path();
                            if p.extension().and_then(|e| e.to_str()) == Some("app") {
                                if let Some(name) = p.file_name() {
                                    let dest_app = target_root.join(name);
                                    let _ = std::process::Command::new("cp")
                                        .args(["-R", &p.to_string_lossy(), &dest_app.to_string_lossy()])
                                        .status();
                                    if dest_app.exists() {
                                        installed_app = Some(dest_app.to_string_lossy().to_string());
                                        break;
                                    }
                                }
                            }
                        }
                    }
                    let _ = std::process::Command::new("hdiutil")
                        .args(["detach", &mount_point, "-quiet"])
                        .status();
                    let _ = fs::remove_dir(&mount_point);
                    installed_app
                })
                .await
                .ok()
                .flatten();
            }
        } else {
            // Native OS installer (.exe / .msi / .pkg / .deb)
            emit_progress(
                &app,
                &app_id,
                current_bytes,
                current_bytes,
                97.0,
                "installing",
                &format!("Installasjonsprogrammet kjører for {}...", app_name),
            );
            let path_clone = target_file.clone();
            let installer_success = tokio::task::spawn_blocking(move || -> bool {
                #[cfg(target_os = "windows")]
                {
                    let path_str = path_clone.to_string_lossy().to_string();
                    let status = if path_str.to_lowercase().ends_with(".msi") {
                        std::process::Command::new("msiexec")
                            .args(["/i", &path_str])
                            .status()
                    } else {
                        let mut cmd = std::process::Command::new("cmd");
                        cmd.args(["/C", "start", "/wait", "", &path_str]);
                        cmd.creation_flags(CREATE_NO_WINDOW);
                        cmd.status()
                    };
                    return status.map(|s| s.success()).unwrap_or(false);
                }
                #[cfg(target_os = "macos")]
                {
                    return std::process::Command::new("open")
                        .arg("-W")
                        .arg(&path_clone)
                        .status()
                        .map(|s| s.success())
                        .unwrap_or(false);
                }
                #[cfg(target_os = "linux")]
                {
                    return std::process::Command::new("xdg-open")
                        .arg(&path_clone)
                        .status()
                        .map(|s| s.success())
                        .unwrap_or(false);
                }
                #[cfg(target_os = "android")]
                {
                    let _ = path_clone;
                    false
                }
            })
            .await
            .unwrap_or(false);

            tokio::time::sleep(tokio::time::Duration::from_millis(400)).await;
            executable_path = detect_local_app_binary(&app_id);

            if !installer_success || executable_path.is_none() {
                let err_msg = format!("Installasjonen av {} ble avbrutt eller ikke fullført.", app_name);
                emit_progress(&app, &app_id, 0, 100, 0.0, "error", &err_msg);
                return Err(err_msg);
            }
        }
    }

    let mut installed_map = get_installed_versions_map();
    installed_map.insert(
        app_id.clone(),
        InstalledAppInfo {
            version,
            target_type,
            installed_at: chrono_now(),
            executable_path,
        },
    );
    save_installed_versions_map(&installed_map);

    emit_progress(
        &app,
        &app_id,
        100,
        100,
        100.0,
        "completed",
        &format!("{} er nå installert og klar til bruk!", app_id),
    );

    Ok(format!("{} er nå installert og klar til bruk!", app_id))
}

#[tauri::command]
pub fn launch_app(app_id: String, file_path_optional: Option<String>) -> Result<String, String> {
    if let Some(exe_path) = detect_local_app_binary(&app_id) {
        #[cfg(target_os = "android")]
        {
            let _ = file_path_optional;
            let _ = std::process::Command::new("monkey")
                .args(["-p", &exe_path, "-c", "android.intent.category.LAUNCHER", "1"])
                .spawn();
            return Ok(format!("Åpner {}", app_id));
        }

        #[cfg(not(target_os = "android"))]
        {
            #[cfg(target_os = "macos")]
            if exe_path.ends_with(".app") {
                let mut cmd = std::process::Command::new("open");
                cmd.arg("-a").arg(&exe_path);
                if let Some(ref path) = file_path_optional {
                    cmd.arg(path);
                }
                cmd.spawn().map_err(|e| format!("Feil ved oppstart av {}: {}", app_id, e))?;
                return Ok(format!("Startet {}", app_id));
            }

            let mut cmd = std::process::Command::new(&exe_path);
            if let Some(ref path) = file_path_optional {
                cmd.arg(path);
            }
            cmd.spawn()
                .map_err(|e| format!("Feil ved oppstart av {} ({}): {}", app_id, exe_path, e))?;
            return Ok(format!("Startet {}", app_id));
        }
    }

    if let Some(ref path) = file_path_optional {
        #[cfg(target_os = "windows")]
        {
            let mut cmd = std::process::Command::new("cmd");
            cmd.args(["/c", "start", "", path]);
            cmd.creation_flags(CREATE_NO_WINDOW);
            let _ = cmd.spawn();
        }
        #[cfg(target_os = "macos")]
        let _ = std::process::Command::new("open").arg(path).spawn();
        #[cfg(target_os = "linux")]
        let _ = std::process::Command::new("xdg-open").arg(path).spawn();
        return Ok("Åpnet fil med systemets standardprogram".to_string());
    }

    Err(format!(
        "Applikasjonen «{}» er ikke installert ennå. Klikk «Installer» for å laste ned.",
        app_id
    ))
}

#[tauri::command]
pub async fn uninstall_app(app_id: String) -> Result<String, String> {
    let hub_home = get_hub_home();
    let app_name = find_catalog_entry(&app_id)
        .map(|e| e.name)
        .unwrap_or_else(|| app_id.clone());

    append_diagnostic_log(
        "INFO",
        "uninstall",
        &format!("Starter avinstallasjon av «{}»", app_name),
        Some(&format!("app_id: {}", app_id)),
    );

    #[cfg(target_os = "windows")]
    {
        if let Some(reg_app) = crate::detection::find_windows_installed_app(&app_name, &app_id) {
            let u_str = reg_app.uninstall_string.trim();
            if !u_str.is_empty() {
                if let Some(guid) = crate::detection::extract_msi_guid(u_str) {
                    let _ = std::process::Command::new("msiexec")
                        .args(["/x", &guid, "/passive"])
                        .status();
                } else if u_str.to_lowercase().contains("msiexec") {
                    let parts: Vec<&str> = u_str.split_whitespace().collect();
                    let mut args = vec!["/x".to_string()];
                    for part in parts.iter().skip(1) {
                        let lower = part.to_lowercase();
                        if !lower.starts_with("/i") && !lower.starts_with("/x") {
                            args.push(part.to_string());
                        }
                    }
                    args.push("/passive".to_string());
                    let _ = std::process::Command::new("msiexec").args(&args).status();
                } else {
                    let _ = std::process::Command::new("cmd")
                        .args(["/C", u_str])
                        .status();
                }
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(home) = dirs::home_dir() {
            let desktop_file = home
                .join(".local/share/applications")
                .join(format!("openart-{}.desktop", app_id));
            if desktop_file.exists() {
                let _ = fs::remove_file(desktop_file);
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        let mac_app = std::path::PathBuf::from(format!("/Applications/{}.app", app_name));
        if mac_app.exists() {
            let _ = fs::remove_dir_all(&mac_app);
        }
        if let Some(home) = dirs::home_dir() {
            let user_app = home.join("Applications").join(format!("{}.app", app_name));
            if user_app.exists() {
                let _ = fs::remove_dir_all(&user_app);
            }
        }
    }

    let app_dir = hub_home.join("Apps").join(&app_id);
    let web_dir = hub_home.join("WebApps").join(&app_id);
    if app_dir.exists() {
        let _ = fs::remove_dir_all(&app_dir);
    }
    if web_dir.exists() {
        let _ = fs::remove_dir_all(&web_dir);
    }

    let mut installed_map = get_installed_versions_map();
    installed_map.remove(&app_id);
    save_installed_versions_map(&installed_map);

    append_diagnostic_log(
        "INFO",
        "uninstall",
        &format!("«{}» ble avinstallert.", app_name),
        None,
    );

    Ok(format!("«{}» ble avinstallert.", app_name))
}
