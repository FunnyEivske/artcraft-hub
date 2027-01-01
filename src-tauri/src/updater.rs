use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use tauri::{AppHandle, Emitter};

use crate::diagnostics::chrono_now;
use crate::installer::INSTALL_MUTEX;
use crate::models::{get_hub_home, DownloadProgressPayload, HubUpdateInfo};
use crate::releases::select_best_asset;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const REPO_OWNER_NAME: &str = "FunnyEivske/artcraft-hub";

fn parse_semver_parts(v: &str) -> (Vec<u32>, bool, Option<u64>) {
    let trimmed = v.trim().trim_start_matches('v');
    let mut split = trimmed.splitn(2, '-');
    let core = split.next().unwrap_or("");
    let pre = split.next();
    let is_prerelease = pre.is_some();
    let pre_num = pre.and_then(|p| {
        p.rsplit('.')
            .next()
            .and_then(|seg| seg.parse::<u64>().ok())
            .or_else(|| {
                let digits: String = p
                    .chars()
                    .rev()
                    .take_while(|c| c.is_ascii_digit())
                    .collect::<String>()
                    .chars()
                    .rev()
                    .collect();
                if digits.is_empty() {
                    None
                } else {
                    digits.parse::<u64>().ok()
                }
            })
    });
    let parts: Vec<u32> = core
        .split('.')
        .filter_map(|p| p.parse::<u32>().ok())
        .collect();
    (parts, is_prerelease, pre_num)
}

pub fn is_newer_semver(latest: &str, current: &str) -> bool {
    let (l, l_pre, l_pre_num) = parse_semver_parts(latest);
    let (c, c_pre, c_pre_num) = parse_semver_parts(current);
    if !l.is_empty() && !c.is_empty() {
        if l != c {
            return l > c;
        }
        // Same numeric core: compare trailing numeric prerelease suffixes (e.g. android.3 > android.2)
        if l_pre && c_pre {
            return match (l_pre_num, c_pre_num) {
                (Some(ln), Some(cn)) => ln > cn,
                _ => false,
            };
        }
        // Same numeric core: stable (false) is newer than prerelease (true)
        return !l_pre && c_pre;
    }
    let clean_l = latest.trim().trim_start_matches('v');
    let clean_c = current.trim().trim_start_matches('v');
    !clean_l.is_empty() && clean_l != clean_c
}

#[tauri::command]
pub async fn check_hub_app_update() -> Result<HubUpdateInfo, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let os = std::env::consts::OS;
    let arch = std::env::consts::ARCH;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent(concat!("OpenArt-Hub/", env!("CARGO_PKG_VERSION")))
        .build()
        .unwrap_or_default();

    let api_url = format!(
        "https://api.github.com/repos/{}/releases/latest",
        REPO_OWNER_NAME
    );

    if let Ok(response) = client
        .get(&api_url)
        .header("Cache-Control", "no-cache")
        .send()
        .await
    {
        if response.status().is_success() {
            if let Ok(json_data) = response.json::<serde_json::Value>().await {
                let tag_name = json_data
                    .get("tag_name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let clean_tag = tag_name.trim_start_matches('v').to_string();
                let release_name = json_data
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or(&tag_name)
                    .to_string();
                let release_notes = json_data
                    .get("body")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Ny versjon av OpenArt Hub.")
                    .to_string();
                let published_at = json_data
                    .get("published_at")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();

                let mut download_url = None;
                let mut asset_name = None;

                if let Some(assets_json) = json_data.get("assets").and_then(|v| v.as_array()) {
                    let pairs: Vec<(String, String)> = assets_json
                        .iter()
                        .filter_map(|a| {
                            let name = a.get("name")?.as_str()?.to_string();
                            let url = a.get("browser_download_url")?.as_str()?.to_string();
                            Some((name, url))
                        })
                        .collect();
                    if let Some((n, u)) = select_best_asset(&pairs, os, arch) {
                        asset_name = Some(n.clone());
                        download_url = Some(u.clone());
                    }
                }

                let update_available =
                    is_newer_semver(&clean_tag, &current_version) && download_url.is_some();

                return Ok(HubUpdateInfo {
                    current_version: current_version.clone(),
                    latest_version: if clean_tag.is_empty() {
                        current_version
                    } else {
                        clean_tag
                    },
                    update_available,
                    release_name,
                    release_notes,
                    published_at,
                    download_url,
                    asset_name,
                });
            }
        }
    }

    // Fallback: web redirect (bypasses GitHub API rate limit)
    let no_redirect = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(6))
        .user_agent(concat!("OpenArt-Hub/", env!("CARGO_PKG_VERSION")))
        .build()
        .unwrap_or_default();

    let latest_web = format!("https://github.com/{}/releases/latest", REPO_OWNER_NAME);
    if let Ok(web_resp) = no_redirect.get(&latest_web).send().await {
        if let Some(location) = web_resp.headers().get("location").and_then(|l| l.to_str().ok()) {
            if let Some(tag) = location.split("/tag/").nth(1) {
                let tag_name = tag.trim().to_string();
                let clean_tag = tag_name.trim_start_matches('v').to_string();
                let assets_url = format!(
                    "https://github.com/{}/releases/expanded_assets/{}",
                    REPO_OWNER_NAME, tag_name
                );

                let mut pairs: Vec<(String, String)> = Vec::new();
                if let Ok(assets_resp) = no_redirect.get(&assets_url).send().await {
                    if let Ok(html) = assets_resp.text().await {
                        let needle = format!("/{}/releases/download/", REPO_OWNER_NAME);
                        for line in html.lines() {
                            if let Some(start) = line.find(&needle) {
                                let sub = &line[start..];
                                if let Some(end) = sub.find('"') {
                                    let href = &sub[..end];
                                    let name = href.split('/').last().unwrap_or("").to_string();
                                    pairs.push((name, format!("https://github.com{}", href)));
                                }
                            }
                        }
                    }
                }

                let (asset_name, download_url) =
                    if let Some((n, u)) = select_best_asset(&pairs, os, arch) {
                        (Some(n.clone()), Some(u.clone()))
                    } else {
                        (None, None)
                    };

                let update_available =
                    is_newer_semver(&clean_tag, &current_version) && download_url.is_some();

                return Ok(HubUpdateInfo {
                    current_version,
                    latest_version: clean_tag,
                    update_available,
                    release_name: format!("OpenArt Hub {}", tag_name),
                    release_notes: "Ny offisiell versjon av OpenArt Hub.".to_string(),
                    published_at: chrono_now(),
                    download_url,
                    asset_name,
                });
            }
        }
    }

    Ok(HubUpdateInfo {
        current_version: current_version.clone(),
        latest_version: current_version,
        update_available: false,
        release_name: "OpenArt Hub".to_string(),
        release_notes: "Du kjører den nyeste versjonen av OpenArt Hub.".to_string(),
        published_at: chrono_now(),
        download_url: None,
        asset_name: None,
    })
}

#[tauri::command]
pub async fn download_and_install_hub_update(
    app: AppHandle,
    download_url: String,
    file_name: String,
) -> Result<String, String> {
    let _lock = INSTALL_MUTEX.lock().await;
    let updates_dir = get_hub_home().join("Updates");
    fs::create_dir_all(&updates_dir).map_err(|e| e.to_string())?;

    let target_file = updates_dir.join(file_name.trim());
    let part_file = updates_dir.join(format!("{}.part", file_name.trim()));
    let client = reqwest::Client::builder()
        .user_agent(concat!("OpenArt-Hub/", env!("CARGO_PKG_VERSION")))
        .build()
        .unwrap_or_default();

    let _ = app.emit(
        "download-progress",
        DownloadProgressPayload {
            app_id: "openart-hub".into(),
            downloaded: 0,
            total: 100,
            percent: 5.0,
            status: "starting".into(),
            message: "Laster ned OpenArt Hub-oppdatering...".into(),
        },
    );

    let resp = client
        .get(download_url.trim())
        .send()
        .await
        .map_err(|e| format!("Nettverksfeil ved nedlasting: {}", e))?;

    if !resp.status().is_success() {
        let status_code = resp.status().as_u16();
        if status_code == 404 {
            return Err(
                "Oppdateringspakken er ikke ferdig lastet opp på GitHub ennå (HTTP 404). Prøv igjen om et par minutter."
                    .to_string(),
            );
        }
        return Err(format!(
            "Kunne ikke hente oppdateringspakken fra GitHub Releases (HTTP {}).",
            status_code
        ));
    }

    let total_size = resp.content_length().unwrap_or(25_000_000);
    let file = File::create(&part_file)
        .map_err(|e| format!("Kunne ikke opprette midlertidig oppdateringsfil: {}", e))?;
    let mut writer = BufWriter::with_capacity(64 * 1024, file);
    let mut stream = resp.bytes_stream();
    let mut current_bytes = 0u64;
    let mut last_emit = Instant::now();

    while let Some(chunk) = stream.next().await {
        match chunk {
            Ok(bytes) => {
                if let Err(e) = writer.write_all(&bytes) {
                    drop(writer);
                    let _ = fs::remove_file(&part_file);
                    return Err(format!("Kunne ikke skrive oppdatering til disk: {}", e));
                }
                current_bytes += bytes.len() as u64;
                if last_emit.elapsed() >= Duration::from_millis(200) {
                    let percent = ((current_bytes as f32 / total_size as f32) * 95.0).min(95.0);
                    let _ = app.emit(
                        "download-progress",
                        DownloadProgressPayload {
                            app_id: "openart-hub".into(),
                            downloaded: current_bytes,
                            total: total_size,
                            percent,
                            status: "downloading".into(),
                            message: format!(
                                "Laster ned oppdatering... {:.1} MB / {:.1} MB",
                                current_bytes as f64 / 1_048_576.0,
                                total_size as f64 / 1_048_576.0
                            ),
                        },
                    );
                    last_emit = Instant::now();
                }
            }
            Err(e) => {
                drop(writer);
                let _ = fs::remove_file(&part_file);
                return Err(format!("Nedlasting av oppdatering ble avbrutt: {}", e));
            }
        }
    }

    if let Err(e) = writer.flush() {
        drop(writer);
        let _ = fs::remove_file(&part_file);
        return Err(format!("Kunne ikke lagre oppdatering: {}", e));
    }
    drop(writer);

    if current_bytes < 1_000_000 {
        let _ = fs::remove_file(&part_file);
        return Err("Nedlastet oppdateringsfil var ufullstendig.".to_string());
    }

    let _ = fs::remove_file(&target_file);
    fs::rename(&part_file, &target_file)
        .map_err(|e| format!("Kunne ikke lagre oppdatering: {}", e))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if target_file
            .extension()
            .and_then(|e| e.to_str())
            .map_or(false, |e| e.eq_ignore_ascii_case("appimage"))
        {
            if let Ok(meta) = fs::metadata(&target_file) {
                let mut perms = meta.permissions();
                perms.set_mode(0o755);
                let _ = fs::set_permissions(&target_file, perms);
            }
        }
    }

    let _ = app.emit(
        "download-progress",
        DownloadProgressPayload {
            app_id: "openart-hub".into(),
            downloaded: current_bytes,
            total: current_bytes,
            percent: 100.0,
            status: "completed".into(),
            message: "Oppdatering klar! Starter installasjon...".into(),
        },
    );

    #[cfg(target_os = "windows")]
    {
        let path_str = target_file.to_string_lossy().to_string();
        if path_str.to_lowercase().ends_with(".msi") {
            let _ = std::process::Command::new("msiexec")
                .args(["/i", &path_str])
                .spawn();
        } else {
            let mut cmd = std::process::Command::new("cmd");
            cmd.args(["/C", "start", "", &path_str]);
            cmd.creation_flags(CREATE_NO_WINDOW);
            let _ = cmd.spawn();
        }
        let handle = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(1200)).await;
            handle.exit(0);
        });
    }

    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(&target_file).spawn();
        let handle = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(1200)).await;
            handle.exit(0);
        });
    }

    #[cfg(target_os = "linux")]
    {
        if target_file
            .extension()
            .and_then(|e| e.to_str())
            .map_or(false, |e| e.eq_ignore_ascii_case("appimage"))
        {
            let launch_path = if let Ok(current_appimage) = std::env::var("APPIMAGE") {
                let current_path = std::path::PathBuf::from(&current_appimage);
                let tmp_path = current_path.with_extension("AppImage.new");
                if fs::copy(&target_file, &tmp_path).is_ok()
                    && fs::rename(&tmp_path, &current_path).is_ok()
                {
                    current_path
                } else {
                    target_file.clone()
                }
            } else {
                target_file.clone()
            };
            let _ = std::process::Command::new(&launch_path).spawn();
        } else {
            let _ = std::process::Command::new("xdg-open")
                .arg(&target_file)
                .spawn();
        }
        let handle = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(1200)).await;
            handle.exit(0);
        });
    }

    #[cfg(target_os = "android")]
    {
        let _ = app.emit(
            "android-install-apk",
            serde_json::json!({
                "app_id": "openart-hub",
                "app_name": "OpenArt Hub",
                "package_name": "com.openart.hub",
                "path": target_file.to_string_lossy().to_string(),
            }),
        );
        return Ok(format!("INSTALL_APK:{}", target_file.to_string_lossy()));
    }

    Ok("Oppdateringsinstallatør startet.".to_string())
}
