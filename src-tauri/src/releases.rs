use std::fs;
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use futures_util::future::join_all;
use serde::{Deserialize, Serialize};

use crate::catalog::{
    load_catalog_entries, load_embedded_android_catalog, load_embedded_android_catalog_file,
};
use crate::detection::{
    detect_android_package_installed, detect_local_app_binary, get_installed_versions_map,
    save_installed_versions_map,
};
use crate::models::{
    get_hub_home, AndroidCatalogEntry, AndroidCatalogFile, AppReleaseInfo, CatalogEntry,
};

const CACHE_TTL_SECS: u64 = 15 * 60;
const ANDROID_CATALOG_URL: &str =
    "https://raw.githubusercontent.com/FunnyEivske/openart-android-apps/main/android-catalog.json";
const ANDROID_CATALOG_API_URL: &str =
    "https://api.github.com/repos/FunnyEivske/openart-android-apps/contents/android-catalog.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CachedReleaseMeta {
    latest_version: String,
    release_name: String,
    release_notes: String,
    published_at: String,
    native_download_url: Option<String>,
    native_asset_name: Option<String>,
    web_download_url: Option<String>,
    web_asset_name: Option<String>,
    android_apk_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ReleasesCacheFile {
    saved_at_secs: u64,
    os: String,
    arch: String,
    entries: std::collections::HashMap<String, CachedReleaseMeta>,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn cache_path() -> std::path::PathBuf {
    get_hub_home().join("Cache").join("releases_cache.json")
}

fn load_cache(os: &str, arch: &str) -> Option<ReleasesCacheFile> {
    let content = fs::read_to_string(cache_path()).ok()?;
    let cache: ReleasesCacheFile = serde_json::from_str(&content).ok()?;
    if cache.os != os || cache.arch != arch {
        return None;
    }
    if now_secs().saturating_sub(cache.saved_at_secs) > CACHE_TTL_SECS {
        return None;
    }
    Some(cache)
}

fn save_cache(cache: &ReleasesCacheFile) {
    let path = cache_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(cache) {
        let _ = fs::write(path, json);
    }
}

/// Scores a GitHub release asset for a given `(os, arch)` tuple. Higher score wins.
/// Returns `None` if the asset does not match the platform at all.
pub fn score_asset_for_platform(name: &str, os: &str, arch: &str) -> Option<i32> {
    let lower = name.to_lowercase();

    // Ignore checksum/signature/source files
    if lower.ends_with(".sha256")
        || lower.ends_with(".sha512")
        || lower.ends_with(".sig")
        || lower.ends_with(".asc")
        || lower.ends_with(".blockmap")
    {
        return None;
    }

    let is_arm64 = lower.contains("arm64") || lower.contains("aarch64");
    let is_x64 = lower.contains("x86_64")
        || lower.contains("amd64")
        || lower.contains("x64")
        || lower.contains("win64");
    let is_x86 = (lower.contains("x86") && !lower.contains("x86_64"))
        || lower.contains("i686")
        || lower.contains("win32");
    let is_universal = lower.contains("universal");

    let arch_score = match arch {
        "aarch64" => {
            if is_arm64 || (os == "macos" && lower.contains("apple")) {
                30
            } else if is_universal {
                20
            } else if is_x64 || is_x86 {
                -50
            } else {
                5
            }
        }
        "x86_64" => {
            if is_x64 {
                30
            } else if is_universal {
                20
            } else if is_arm64 || is_x86 {
                -50
            } else {
                5
            }
        }
        _ => 0,
    };

    match os {
        "windows" => {
            if lower.contains("linux") || lower.contains("mac") || lower.contains("darwin") || lower.contains("android") {
                return None;
            }
            let ext_score = if lower.ends_with(".exe") {
                100
            } else if lower.ends_with(".msi") {
                90
            } else if lower.ends_with(".zip") && (lower.contains("win") || lower.contains("windows")) {
                60
            } else {
                return None;
            };
            Some(ext_score + arch_score)
        }
        "macos" => {
            if lower.contains("win") || lower.contains("linux") || lower.contains("android") {
                return None;
            }
            let ext_score = if lower.ends_with(".dmg") {
                100
            } else if lower.ends_with(".pkg") {
                90
            } else if lower.ends_with(".zip") && (lower.contains("mac") || lower.contains("darwin")) {
                60
            } else {
                return None;
            };
            Some(ext_score + arch_score)
        }
        "linux" => {
            if lower.contains("win") || lower.contains("mac") || lower.contains("darwin") || lower.contains("android") {
                return None;
            }
            let ext_score = if lower.ends_with(".appimage") {
                100
            } else if lower.ends_with(".tar.xz") || lower.ends_with(".tar.gz") {
                85
            } else if lower.ends_with(".deb") {
                75
            } else if lower.ends_with(".rpm") {
                65
            } else if lower.ends_with(".zip") && lower.contains("linux") {
                55
            } else {
                return None;
            };
            Some(ext_score + arch_score)
        }
        "android" => {
            if !lower.ends_with(".apk") {
                return None;
            }
            let abi_score = if lower.contains("arm64-v8a") || lower.contains("aarch64") {
                40
            } else if lower.contains("universal") || (!lower.contains("armeabi") && !lower.contains("x86")) {
                20
            } else {
                -20
            };
            Some(100 + abi_score)
        }
        _ => None,
    }
}

pub fn select_best_asset<'a>(
    assets: &'a [(String, String)],
    os: &str,
    arch: &str,
) -> Option<(&'a String, &'a String)> {
    assets
        .iter()
        .filter_map(|(name, url)| score_asset_for_platform(name, os, arch).map(|s| (s, (name, url))))
        .filter(|(s, _)| *s > 0)
        .max_by_key(|(s, _)| *s)
        .map(|(_, pair)| pair)
}

fn fallback_meta(entry: &CatalogEntry, os: &str, arch: &str) -> CachedReleaseMeta {
    let mut meta = CachedReleaseMeta {
        latest_version: "v1.0.0".to_string(),
        release_name: format!("{} Release", entry.name),
        release_notes: entry.description_no.clone(),
        published_at: "2026-10-14T00:00:00Z".to_string(),
        native_download_url: None,
        native_asset_name: None,
        web_download_url: None,
        web_asset_name: None,
        android_apk_url: None,
    };

    match entry.id.as_str() {
        "blender" => {
            meta.latest_version = "v4.3.2".into();
            meta.release_name = "Blender 4.3.2 Official".into();
            meta.release_notes = "Blender 4.3 med EEVEE-Next, forbedret Cycles, Grease Pencil 3.0 og kraftige Geometry Nodes.".into();
            let (name, url) = match os {
                "windows" => (
                    "blender-4.3.2-windows-x64.msi",
                    "https://download.blender.org/release/Blender4.3/blender-4.3.2-windows-x64.msi",
                ),
                "macos" => {
                    if arch == "x86_64" {
                        (
                            "blender-4.3.2-macos-x64.dmg",
                            "https://download.blender.org/release/Blender4.3/blender-4.3.2-macos-x64.dmg",
                        )
                    } else {
                        (
                            "blender-4.3.2-macos-arm64.dmg",
                            "https://download.blender.org/release/Blender4.3/blender-4.3.2-macos-arm64.dmg",
                        )
                    }
                }
                _ => (
                    "blender-4.3.2-linux-x64.tar.xz",
                    "https://download.blender.org/release/Blender4.3/blender-4.3.2-linux-x64.tar.xz",
                ),
            };
            meta.native_asset_name = Some(name.into());
            meta.native_download_url = Some(url.into());
        }
        "krita" => {
            meta.latest_version = "v5.2.9".into();
            meta.release_name = "Krita 5.2.9 Official".into();
            meta.release_notes = "Krita 5.2.9 med avansert penselmotor, bredformat fargehåndtering og offisiell Android/stylus-støtte.".into();
            meta.android_apk_url = Some(
                "https://download.kde.org/stable/krita/5.2.9/krita-arm64-v8a-5.2.9-release-signed.apk".into(),
            );
            let (name, url) = match os {
                "windows" => (
                    "krita-x64-5.2.9-setup.exe",
                    "https://download.kde.org/stable/krita/5.2.9/krita-x64-5.2.9-setup.exe",
                ),
                "macos" => (
                    "krita-5.2.9.dmg",
                    "https://download.kde.org/stable/krita/5.2.9/krita-5.2.9.dmg",
                ),
                "android" => (
                    "krita-arm64-v8a-5.2.9-release-signed.apk",
                    "https://download.kde.org/stable/krita/5.2.9/krita-arm64-v8a-5.2.9-release-signed.apk",
                ),
                _ => (
                    "krita-5.2.9-x86_64.appimage",
                    "https://download.kde.org/stable/krita/5.2.9/krita-5.2.9-x86_64.appimage",
                ),
            };
            meta.native_asset_name = Some(name.into());
            meta.native_download_url = Some(url.into());
        }
        "audacity" => {
            meta.latest_version = "v4.0.1".into();
            meta.release_name = "Audacity 4.0.1 Official".into();
            let (name, url) = match os {
                "windows" => (
                    "audacity-win-4.0.1-x86_64.msi",
                    "https://github.com/audacity/audacity/releases/download/Audacity-4.0.1/audacity-win-4.0.1-x86_64.msi",
                ),
                "macos" => (
                    "audacity-macOS-4.0.1-universal.dmg",
                    "https://github.com/audacity/audacity/releases/download/Audacity-4.0.1/audacity-macOS-4.0.1-universal.dmg",
                ),
                _ => (
                    "audacity-linux-4.0.1-x86_64.AppImage",
                    "https://github.com/audacity/audacity/releases/download/Audacity-4.0.1/audacity-linux-4.0.1-x86_64.AppImage",
                ),
            };
            meta.native_asset_name = Some(name.into());
            meta.native_download_url = Some(url.into());
        }
        "obs" => {
            meta.latest_version = "v31.0.0".into();
            meta.release_name = "OBS Studio 31.0.0".into();
            let (name, url) = match os {
                "windows" => (
                    "OBS-Studio-31.0.0-Windows-Installer.exe",
                    "https://github.com/obsproject/obs-studio/releases/download/31.0.0/OBS-Studio-31.0.0-Windows-Installer.exe",
                ),
                "macos" => {
                    if arch == "x86_64" {
                        (
                            "OBS-Studio-31.0.0-macOS-Intel.dmg",
                            "https://github.com/obsproject/obs-studio/releases/download/31.0.0/OBS-Studio-31.0.0-macOS-Intel.dmg",
                        )
                    } else {
                        (
                            "OBS-Studio-31.0.0-macOS-Apple.dmg",
                            "https://github.com/obsproject/obs-studio/releases/download/31.0.0/OBS-Studio-31.0.0-macOS-Apple.dmg",
                        )
                    }
                }
                _ => (
                    "OBS-Studio-31.0.0-Ubuntu-64bit.deb",
                    "https://github.com/obsproject/obs-studio/releases/download/31.0.0/OBS-Studio-31.0.0-Ubuntu-64bit.deb",
                ),
            };
            meta.native_asset_name = Some(name.into());
            meta.native_download_url = Some(url.into());
        }
        "photocraft" => {
            meta.latest_version = "v0.16.0".into();
            meta.release_name = "PhotoCraft v0.16.0".into();
            let (name, url) = match os {
                "windows" => (
                    "photocraft-0.16.0-windows-x64.msi",
                    "https://github.com/storytold/photocraft/releases/download/v0.16.0/photocraft-0.16.0-windows-x64.msi",
                ),
                "macos" => (
                    "photocraft-0.16.0-macos-universal.dmg",
                    "https://github.com/storytold/photocraft/releases/download/v0.16.0/photocraft-0.16.0-macos-universal.dmg",
                ),
                _ => (
                    "photocraft-0.16.0-linux-x86_64.AppImage",
                    "https://github.com/storytold/photocraft/releases/download/v0.16.0/photocraft-0.16.0-linux-x86_64.AppImage",
                ),
            };
            meta.native_asset_name = Some(name.into());
            meta.native_download_url = Some(url.into());
            meta.web_asset_name = Some("photocraft-web-0.16.0.zip".into());
            meta.web_download_url = Some(
                "https://github.com/storytold/photocraft/releases/download/v0.16.0/photocraft-web-0.16.0.zip".into(),
            );
        }
        "sysmocap" => {
            meta.latest_version = "v0.3.3".into();
            let (name, url) = match os {
                "windows" => (
                    "SysMocap-v0.3.3-win64.zip",
                    "https://github.com/xianfei/SysMocap/releases/download/v0.3.3/SysMocap-v0.3.3-win64.zip",
                ),
                "macos" => (
                    "SysMocap-v0.3.3-macOS.zip",
                    "https://github.com/xianfei/SysMocap/releases/download/v0.3.3/SysMocap-v0.3.3-macOS.zip",
                ),
                _ => (
                    "SysMocap-v0.3.3-linux.zip",
                    "https://github.com/xianfei/SysMocap/releases/download/v0.3.3/SysMocap-v0.3.3-linux.zip",
                ),
            };
            meta.native_asset_name = Some(name.into());
            meta.native_download_url = Some(url.into());
        }
        "openvtuber" => {
            meta.latest_version = "v1.2.0".into();
            meta.native_asset_name = Some("OpenVtuber.zip".into());
            meta.native_download_url =
                Some("https://github.com/1996scarlet/OpenVtuber/archive/refs/heads/master.zip".into());
        }
        "pyngtuber" => {
            meta.latest_version = "v1.0.0".into();
            meta.native_asset_name = Some("PyNGtuber.zip".into());
            meta.native_download_url =
                Some("https://github.com/Gemmstone/PyNGtuber/archive/refs/heads/main.zip".into());
        }
        "open-llm-vtuber" => {
            meta.latest_version = "v1.1.0".into();
            meta.native_asset_name = Some("Open-LLM-VTuber.zip".into());
            meta.native_download_url = Some(
                "https://github.com/Open-LLM-VTuber/Open-LLM-VTuber/archive/refs/heads/main.zip".into(),
            );
        }
        _ => {}
    }

    meta
}

async fn fetch_single_release(
    client: reqwest::Client,
    entry: CatalogEntry,
    os: String,
    arch: String,
) -> (String, CachedReleaseMeta) {
    let mut meta = fallback_meta(&entry, &os, &arch);

    // Blender & Krita are distributed via download.blender.org / download.kde.org
    if entry.id == "blender" || entry.id == "krita" {
        return (entry.id, meta);
    }

    let url = format!("https://api.github.com/repos/{}/releases/latest", entry.repo);
    let resp = client
        .get(&url)
        .header("User-Agent", "OpenArt-Hub/2.0")
        .send()
        .await;

    if let Ok(response) = resp {
        if response.status().is_success() {
            if let Ok(json_data) = response.json::<serde_json::Value>().await {
                if let Some(tag) = json_data.get("tag_name").and_then(|v| v.as_str()) {
                    let clean = tag
                        .trim_start_matches(&format!("{}-", entry.id))
                        .trim_start_matches("artcraft-")
                        .trim_start_matches("Audacity-")
                        .trim_start_matches('v');
                    meta.latest_version = format!("v{}", clean);
                }
                if let Some(n) = json_data.get("name").and_then(|v| v.as_str()) {
                    meta.release_name = n.to_string();
                }
                if let Some(b) = json_data.get("body").and_then(|v| v.as_str()) {
                    meta.release_notes = b.to_string();
                }
                if let Some(p) = json_data.get("published_at").and_then(|v| v.as_str()) {
                    meta.published_at = p.to_string();
                }

                if let Some(assets_json) = json_data.get("assets").and_then(|v| v.as_array()) {
                    let pairs: Vec<(String, String)> = assets_json
                        .iter()
                        .filter_map(|asset| {
                            let name = asset.get("name")?.as_str()?.to_string();
                            let d_url = asset.get("browser_download_url")?.as_str()?.to_string();
                            Some((name, d_url))
                        })
                        .collect();

                    for (name, d_url) in &pairs {
                        let lower = name.to_lowercase();
                        if lower.ends_with("-web.zip") || (lower.ends_with(".zip") && lower.contains("web")) {
                            meta.web_asset_name = Some(name.clone());
                            meta.web_download_url = Some(d_url.clone());
                        }
                    }

                    if let Some((best_name, best_url)) = select_best_asset(&pairs, &os, &arch) {
                        meta.native_asset_name = Some(best_name.clone());
                        meta.native_download_url = Some(best_url.clone());
                    }

                    if let Some((_, apk_url)) = select_best_asset(&pairs, "android", "aarch64") {
                        meta.android_apk_url = Some(apk_url.clone());
                    }
                }
            }
        }
    }

    (entry.id, meta)
}

pub fn build_android_release_list(
    catalog: &[CatalogEntry],
    android_entries: &[AndroidCatalogEntry],
    installed_map: &std::collections::HashMap<String, crate::models::InstalledAppInfo>,
) -> Vec<AppReleaseInfo> {
    let mut results = Vec::with_capacity(android_entries.len());

    for item in android_entries {
        let cat = catalog.iter().find(|c| c.id == item.app_id);
        let pkg_installed = detect_android_package_installed(&item.package_name);
        let tracked = installed_map.get(&item.app_id);
        let is_installed = pkg_installed || tracked.is_some();

        let (status, installed_version, installed_type) = if is_installed {
            let ver = tracked
                .map(|i| i.version.clone())
                .unwrap_or_else(|| item.version_name.clone());
            let clean_latest = item.version_name.trim_start_matches('v').trim();
            let clean_curr = ver.trim_start_matches('v').trim();
            let has_update = !clean_latest.is_empty()
                && !clean_latest.ends_with("-planned")
                && item.apk_url.is_some()
                && crate::updater::is_newer_semver(clean_latest, clean_curr);
            if has_update {
                ("UpdateAvailable".to_string(), Some(ver), Some("native".to_string()))
            } else {
                ("Installed".to_string(), Some(ver), Some("native".to_string()))
            }
        } else {
            ("NotInstalled".to_string(), None, None)
        };

        results.push(AppReleaseInfo {
            app_id: item.app_id.clone(),
            app_name: item.name.clone(),
            alternative_to: cat.map(|c| c.alternative_to.clone()).unwrap_or_default(),
            description: cat
                .map(|c| c.description_no.clone())
                .unwrap_or_else(|| item.release_notes.clone()),
            category: cat
                .map(|c| c.category.clone())
                .unwrap_or_else(|| "Kreativ".to_string()),
            color_accent: cat
                .map(|c| c.color_accent.clone())
                .unwrap_or_else(|| "#6366f1".to_string()),
            icon_name: cat
                .map(|c| c.icon_name.clone())
                .unwrap_or_else(|| "Sparkles".to_string()),
            file_types: cat.map(|c| c.file_types.clone()).unwrap_or_default(),
            latest_version: item.version_name.clone(),
            release_name: format!("{} {}", item.name, item.version_name),
            release_notes: item.release_notes.clone(),
            published_at: item.published_at.clone(),
            native_download_url: item.apk_url.clone(),
            native_asset_name: item
                .apk_url
                .as_deref()
                .and_then(|u| u.split('/').last().map(|s| s.to_string())),
            web_download_url: None,
            web_asset_name: None,
            status,
            installed_version,
            installed_type,
            has_web_app: false,
            android_apk_url: item.apk_url.clone(),
            android_package_name: Some(item.package_name.clone()),
            android_sha256: item.sha256.clone(),
            android_version_code: Some(item.version_code),
            upstream_commit: item.upstream_commit.clone(),
            stylus_ready: item.stylus_ready,
            suites: cat.map(|c| c.suites.clone()).unwrap_or_default(),
        });
    }

    results
}

fn load_cached_or_embedded_android_catalog(cache_file: &Path) -> Vec<AndroidCatalogEntry> {
    let cached = fs::read_to_string(cache_file)
        .ok()
        .and_then(|c| serde_json::from_str::<AndroidCatalogFile>(&c).ok())
        .filter(|f| !f.apps.is_empty());
    let embedded = load_embedded_android_catalog_file().filter(|f| !f.apps.is_empty());

    match (cached, embedded) {
        (Some(c), Some(e)) => {
            // Prefer embedded on tie so upgrading the Hub APK always wins over a stale disk cache.
            if c.updated_at > e.updated_at {
                c.apps
            } else {
                e.apps
            }
        }
        (Some(c), None) => c.apps,
        (None, Some(e)) => e.apps,
        (None, None) => Vec::new(),
    }
}

async fn fetch_remote_android_catalog(
    client: &reqwest::Client,
) -> Result<(AndroidCatalogFile, String), String> {
    let busted_url = format!("{}?t={}", ANDROID_CATALOG_URL, now_secs());
    let mut last_err = String::new();

    match client
        .get(&busted_url)
        .header("Cache-Control", "no-cache")
        .header("Pragma", "no-cache")
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => match resp.text().await {
            Ok(body) => match serde_json::from_str::<AndroidCatalogFile>(&body) {
                Ok(parsed) if !parsed.apps.is_empty() => return Ok((parsed, body)),
                Ok(_) => last_err = "Ekstern Android-katalog var tom.".to_string(),
                Err(e) => last_err = format!("Ugyldig JSON fra raw-katalog: {}", e),
            },
            Err(e) => last_err = format!("Kunne ikke lese katalogtekst: {}", e),
        },
        Ok(resp) => last_err = format!("Ekstern raw-katalog svarte HTTP {}", resp.status()),
        Err(e) => last_err = format!("Raw-katalog feilet: {}", e),
    }

    match client
        .get(ANDROID_CATALOG_API_URL)
        .header("Accept", "application/vnd.github.raw+json")
        .header("Cache-Control", "no-cache")
        .header("Pragma", "no-cache")
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => match resp.text().await {
            Ok(body) => match serde_json::from_str::<AndroidCatalogFile>(&body) {
                Ok(parsed) if !parsed.apps.is_empty() => return Ok((parsed, body)),
                Ok(_) => last_err = "GitHub API-katalog var tom.".to_string(),
                Err(e) => last_err = format!("Ugyldig JSON fra GitHub API-katalog: {}", e),
            },
            Err(e) => last_err = format!("Kunne ikke lese GitHub API-katalogtekst: {}", e),
        },
        Ok(resp) => last_err = format!("GitHub API-katalog svarte HTTP {}", resp.status()),
        Err(e) => last_err = format!("{} | API-katalog feilet: {}", last_err, e),
    }

    Err(last_err)
}

#[tauri::command]
pub async fn check_github_releases(
    force_refresh: Option<bool>,
) -> Result<Vec<AppReleaseInfo>, String> {
    let os = std::env::consts::OS;
    let arch = std::env::consts::ARCH;
    let force = force_refresh.unwrap_or(false);
    let catalog = load_catalog_entries();
    let hub_home = get_hub_home();

    // On Android, NEVER fetch unreviewed upstream storytold/* releases directly.
    // Only trust the maintainer-curated, pinned-commit Android catalog.
    if os == "android" {
        let android_cache = hub_home.join("Cache").join("android_catalog.json");
        let client = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(15))
            .user_agent(concat!("OpenArt-Hub/", env!("CARGO_PKG_VERSION")))
            .build()
            .unwrap_or_default();

        let android_entries = match fetch_remote_android_catalog(&client).await {
            Ok((parsed, body)) => {
                let embedded_newer = load_embedded_android_catalog_file()
                    .filter(|e| !e.apps.is_empty())
                    .filter(|e| e.updated_at > parsed.updated_at);
                if let Some(embedded) = embedded_newer {
                    embedded.apps
                } else {
                    if let Some(parent) = android_cache.parent() {
                        let _ = fs::create_dir_all(parent);
                    }
                    let _ = fs::write(&android_cache, &body);
                    parsed.apps
                }
            }
            Err(e) => {
                crate::diagnostics::append_diagnostic_log(
                    "WARN",
                    "android_catalog",
                    "Ingen kontakt med ekstern Android-katalog — bruker lokal kopi.",
                    Some(&e),
                );
                load_cached_or_embedded_android_catalog(&android_cache)
            }
        };

        let installed_map = get_installed_versions_map();
        return Ok(build_android_release_list(&catalog, &android_entries, &installed_map));
    }

    let meta_map = if !force {
        if let Some(cached) = load_cache(os, arch) {
            cached.entries
        } else {
            fetch_all_and_cache(&catalog, os, arch).await
        }
    } else {
        fetch_all_and_cache(&catalog, os, arch).await
    };

    let mut installed_map = get_installed_versions_map();
    let mut installed_map_dirty = false;
    let mut results = Vec::with_capacity(catalog.len());

    // Load embedded android catalog as fallback metadata for android_apk_url / stylus_ready
    let android_entries = load_embedded_android_catalog();

    for entry in catalog {
        let meta = meta_map
            .get(&entry.id)
            .cloned()
            .unwrap_or_else(|| fallback_meta(&entry, os, arch));

        let mut local_exe = detect_local_app_binary(&entry.id);
        if local_exe.is_none() {
            if let Some(info) = installed_map.get(&entry.id) {
                if let Some(ref path) = info.executable_path {
                    if Path::new(path).is_file() {
                        local_exe = Some(path.clone());
                    }
                }
            }
        }

        let webapp_index = hub_home.join("WebApps").join(&entry.id).join("index.html");
        let is_web_installed = webapp_index.is_file()
            || installed_map
                .get(&entry.id)
                .map_or(false, |info| info.target_type == "web" && webapp_index.is_file());

        let is_installed = local_exe.is_some() || is_web_installed;

        if !is_installed && installed_map.contains_key(&entry.id) {
            installed_map.remove(&entry.id);
            installed_map_dirty = true;
        }

        let (status, installed_version, installed_type) = if is_installed {
            let info = installed_map.get(&entry.id);
            let ver = info
                .map(|i| i.version.clone())
                .unwrap_or_else(|| meta.latest_version.clone());
            let i_type = info
                .map(|i| i.target_type.clone())
                .unwrap_or_else(|| if local_exe.is_some() { "native".into() } else { "web".into() });

            let is_update = if !meta.latest_version.is_empty()
                && meta.latest_version != "v0.0.0"
                && !ver.contains("(System)")
            {
                let clean_latest = meta.latest_version.trim_start_matches('v').trim();
                let clean_curr = ver.trim_start_matches('v').trim();
                crate::updater::is_newer_semver(clean_latest, clean_curr)
            } else {
                false
            };

            if is_update {
                ("UpdateAvailable".to_string(), Some(ver), Some(i_type))
            } else {
                ("Installed".to_string(), Some(ver), Some(i_type))
            }
        } else {
            ("NotInstalled".to_string(), None, None)
        };

        let android_entry = android_entries.iter().find(|a| a.app_id == entry.id);
        let android_apk_url = meta
            .android_apk_url
            .or_else(|| android_entry.and_then(|a| a.apk_url.clone()));
        let android_package_name = entry
            .android
            .as_ref()
            .map(|a| a.package_name.clone())
            .or_else(|| android_entry.map(|a| a.package_name.clone()));
        let stylus_ready = entry
            .android
            .as_ref()
            .map(|a| a.stylus_optimized)
            .unwrap_or(false);

        let has_web_app = entry.supports_web_wasm && (meta.web_download_url.is_some() || is_web_installed);

        let android_sha256 = android_entry.and_then(|a| a.sha256.clone());
        let android_version_code = android_entry.map(|a| a.version_code);
        let upstream_commit = android_entry.and_then(|a| a.upstream_commit.clone());

        results.push(AppReleaseInfo {
            app_id: entry.id,
            app_name: entry.name,
            alternative_to: entry.alternative_to,
            description: entry.description_no,
            category: entry.category,
            color_accent: entry.color_accent,
            icon_name: entry.icon_name,
            file_types: entry.file_types,
            latest_version: meta.latest_version,
            release_name: meta.release_name,
            release_notes: meta.release_notes,
            published_at: meta.published_at,
            native_download_url: meta.native_download_url,
            native_asset_name: meta.native_asset_name,
            web_download_url: meta.web_download_url,
            web_asset_name: meta.web_asset_name,
            status,
            installed_version,
            installed_type,
            has_web_app,
            android_apk_url,
            android_package_name,
            android_sha256,
            android_version_code,
            upstream_commit,
            stylus_ready,
            suites: entry.suites,
        });
    }

    if installed_map_dirty {
        save_installed_versions_map(&installed_map);
    }

    Ok(results)
}

async fn fetch_all_and_cache(
    catalog: &[CatalogEntry],
    os: &str,
    arch: &str,
) -> std::collections::HashMap<String, CachedReleaseMeta> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent("OpenArt-Hub/2.0")
        .build()
        .unwrap_or_default();

    let tasks = catalog.iter().cloned().map(|entry| {
        fetch_single_release(client.clone(), entry, os.to_string(), arch.to_string())
    });

    let pairs = join_all(tasks).await;
    let map: std::collections::HashMap<String, CachedReleaseMeta> = pairs.into_iter().collect();

    save_cache(&ReleasesCacheFile {
        saved_at_secs: now_secs(),
        os: os.to_string(),
        arch: arch.to_string(),
        entries: map.clone(),
    });

    map
}

#[tauri::command]
pub async fn get_android_catalog() -> Result<Vec<AndroidCatalogEntry>, String> {
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(6))
        .timeout(Duration::from_secs(10))
        .user_agent(concat!("OpenArt-Hub/", env!("CARGO_PKG_VERSION")))
        .build()
        .unwrap_or_default();

    let busted_url = format!("{}?t={}", ANDROID_CATALOG_URL, now_secs());
    let mut entries = if let Ok(resp) = client
        .get(&busted_url)
        .header("Cache-Control", "no-cache")
        .header("Pragma", "no-cache")
        .send()
        .await
    {
        if resp.status().is_success() {
            resp.json::<AndroidCatalogFile>()
                .await
                .map(|f| f.apps)
                .unwrap_or_else(|_| load_embedded_android_catalog())
        } else {
            load_embedded_android_catalog()
        }
    } else {
        load_embedded_android_catalog()
    };

    let installed_map = get_installed_versions_map();
    for item in &mut entries {
        let pkg_installed = detect_android_package_installed(&item.package_name);
        let tracked = installed_map.get(&item.app_id);
        if pkg_installed || tracked.is_some() {
            item.status = "Installed".to_string();
            if let Some(info) = tracked {
                if !info.version.is_empty() && info.version != item.version_name {
                    if crate::updater::is_newer_semver(&item.version_name, &info.version) {
                        item.status = "UpdateAvailable".to_string();
                    }
                }
            }
        } else if item.apk_url.is_none() {
            item.status = "Planned".to_string();
        } else {
            item.status = "NotInstalled".to_string();
        }
    }

    Ok(entries)
}
