pub mod catalog;
pub mod detection;
pub mod diagnostics;
pub mod installer;
pub mod models;
pub mod palettes;
pub mod platform;
pub mod projects;
pub mod releases;
pub mod scanner;
pub mod updater;
pub mod webapp_server;

#[cfg(not(target_os = "android"))]
use std::time::Duration;
#[cfg(not(target_os = "android"))]
use notify::{Config, RecursiveMode, Watcher};
#[cfg(not(target_os = "android"))]
use tauri::Emitter;
#[cfg(not(target_os = "android"))]
use crate::models::get_hub_home;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::default().build())
        .setup(|_app| {
            #[cfg(not(target_os = "android"))]
            {
                let handle = _app.handle().clone();
                let projects_dir = get_hub_home().join("Projects");
                let _ = std::fs::create_dir_all(&projects_dir);

                std::thread::spawn(move || {
                    let (tx, rx) = std::sync::mpsc::channel();
                    let mut watcher = match notify::RecommendedWatcher::new(
                        move |res| {
                            let _ = tx.send(res);
                        },
                        Config::default(),
                    ) {
                        Ok(w) => w,
                        Err(e) => {
                            eprintln!("[FileWatcher] Kunne ikke opprette watcher: {}", e);
                            return;
                        }
                    };

                    if let Err(e) = watcher.watch(&projects_dir, RecursiveMode::Recursive) {
                        eprintln!("[FileWatcher] Kunne ikke overvåke {:?}: {}", projects_dir, e);
                        return;
                    }

                    let mut last_emit = std::time::Instant::now() - Duration::from_secs(10);
                    while let Ok(event_res) = rx.recv() {
                        if event_res.is_ok() && last_emit.elapsed() > Duration::from_millis(300) {
                            last_emit = std::time::Instant::now();
                            let _ = handle.emit("projects-updated", ());
                        }
                    }
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            platform::get_app_version,
            platform::get_system_info,
            platform::get_default_workspace_dir_path,
            platform::open_path_in_explorer,
            platform::pick_custom_folder,
            platform::pick_custom_file,
            releases::check_github_releases,
            releases::get_android_catalog,
            installer::install_or_update_app,
            installer::launch_app,
            installer::uninstall_app,
            webapp_server::launch_offline_webapp,
            projects::create_smart_project,
            projects::scan_projects_and_files,
            projects::import_file_to_project,
            palettes::load_palettes,
            palettes::save_palettes,
            scanner::discover_all_recent_files,
            scanner::get_file_thumbnail,
            scanner::get_scanner_settings,
            scanner::save_scanner_settings,
            scanner::init_or_update_workspace_folders,
            updater::check_hub_app_update,
            updater::download_and_install_hub_update,
            diagnostics::get_diagnostic_logs,
            diagnostics::clear_diagnostic_logs,
            diagnostics::log_client_diagnostic,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenArt Hub");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_loads_required_apps() {
        let entries = catalog::load_catalog_entries();
        assert!(entries.len() >= 21, "expected at least 21 catalog apps");
        for id in [
            "photocraft",
            "vectorcraft",
            "anicraft",
            "texturecraft",
            "materialcraft",
            "blender",
            "krita",
            "obs",
        ] {
            assert!(
                entries.iter().any(|e| e.id == id),
                "missing catalog app: {}",
                id
            );
        }
    }

    #[test]
    fn android_catalog_loads_valid_entries() {
        let entries = catalog::load_embedded_android_catalog();
        assert_eq!(entries.len(), 19, "expected Krita + Blender + Blockbench + all 16 native ArtCraft apps");
        let expected_ids = [
            "krita",
            "blender",
            "blockbench",
            "vectorcraft",
            "photocraft",
            "anicraft",
            "texturecraft",
            "materialcraft",
            "filmcraft",
            "lightcraft",
            "pdfcraft",
            "effectcraft",
            "designcraft",
            "figcraft",
            "soundcraft",
            "cadcraft",
            "wordcraft",
            "deckcraft",
            "gridcraft",
        ];
        for id in expected_ids {
            let entry = entries
                .iter()
                .find(|e| e.app_id == id)
                .unwrap_or_else(|| panic!("missing android catalog entry: {}", id));
            if id == "krita" {
                assert_eq!(entry.package_name, "org.krita");
                assert!(entry.apk_url.is_some());
                assert!(entry.stylus_ready);
            } else if id == "blender" {
                assert_eq!(entry.package_name, "org.blender.blender");
                assert!(entry.apk_url.is_some());
                assert!(entry.stylus_ready);
            } else if id == "blockbench" {
                assert_eq!(entry.package_name, "com.openart.blockbench");
                assert!(entry.apk_url.is_some());
                assert!(entry.stylus_ready);
            } else {
                assert_eq!(entry.package_name, format!("com.openart.{}", id));
                assert!(entry.upstream_repo.starts_with("storytold/"));
            }
            assert!(
                !entry.release_notes.to_lowercase().contains("wasm"),
                "android catalog entry {} must not expose WASM jargon",
                id
            );
        }
        let priority_ids = [
            "vectorcraft",
            "photocraft",
            "cadcraft",
            "filmcraft",
            "effectcraft",
            "designcraft",
            "figcraft",
            "lightcraft",
            "soundcraft",
        ];
        for id in priority_ids {
            let entry = entries
                .iter()
                .find(|e| e.app_id == id)
                .unwrap_or_else(|| panic!("missing priority android app: {}", id));
            assert!(
                entry.stylus_ready && entry.lenovo_pen_plus,
                "priority tablet app {} must have stylus_ready && lenovo_pen_plus",
                id
            );
        }
    }

    #[test]
    fn android_release_list_is_curated_and_detects_updates() {
        let catalog = catalog::load_catalog_entries();
        let curated = vec![models::AndroidCatalogEntry {
            app_id: "vectorcraft".into(),
            name: "VectorCraft Android".into(),
            package_name: "com.openart.vectorcraft".into(),
            version_name: "0.2.0".into(),
            version_code: 2,
            upstream_repo: "storytold/vectorcraft".into(),
            upstream_ref: "main".into(),
            upstream_commit: Some("0123456789abcdef0123456789abcdef01234567".into()),
            apk_url: Some("https://example.invalid/vectorcraft-0.2.0.apk".into()),
            sha256: Some("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824".into()),
            stylus_ready: true,
            lenovo_pen_plus: true,
            wasm_fallback: false,
            release_notes: "Gjennomgått oppdatering.".into(),
            published_at: "2026-12-31T00:00:00Z".into(),
            status: "NotInstalled".into(),
            installed_version_code: None,
        }];
        let mut installed = std::collections::HashMap::new();
        installed.insert(
            "vectorcraft".to_string(),
            models::InstalledAppInfo {
                version: "0.1.0".into(),
                target_type: "native".into(),
                installed_at: "2026-12-30T00:00:00Z".into(),
                executable_path: None,
            },
        );

        let list = releases::build_android_release_list(&catalog, &curated, &installed);
        assert_eq!(list.len(), 1, "desktop-only apps must be excluded on Android");
        let vc = &list[0];
        assert_eq!(vc.app_id, "vectorcraft");
        assert_eq!(vc.status, "UpdateAvailable");
        assert_eq!(
            vc.android_sha256.as_deref(),
            Some("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824")
        );
        assert_eq!(vc.android_version_code, Some(2));
        assert_eq!(
            vc.upstream_commit.as_deref(),
            Some("0123456789abcdef0123456789abcdef01234567")
        );
        assert_eq!(
            vc.native_download_url.as_deref(),
            Some("https://example.invalid/vectorcraft-0.2.0.apk")
        );
    }

    #[test]
    fn semver_comparison_handles_upgrade_paths() {
        assert!(updater::is_newer_semver("2.0.0", "1.0.14"));
        assert!(updater::is_newer_semver("v2.0.0", "1.0.14"));
        assert!(updater::is_newer_semver("2.0.0", "2.0.0-beta.1"));
        assert!(updater::is_newer_semver("0.27.0-android.3", "0.27.0-android.2"));
        assert!(!updater::is_newer_semver("0.27.0-android.2", "0.27.0-android.3"));
        assert!(!updater::is_newer_semver("0.27.0-android.3", "0.27.0-android.3"));
        assert!(!updater::is_newer_semver("5.3.1", "5.3.1"));
        assert!(!updater::is_newer_semver("1.0.14", "2.0.0"));
        assert!(!updater::is_newer_semver("2.0.0", "2.0.0"));
    }

    #[test]
    fn asset_selection_respects_os_and_arch() {
        let assets = vec![
            ("OpenArt.Hub_2.0.0_x64-setup.exe".into(), "u_win_x64_exe".into()),
            ("OpenArt.Hub_2.0.0_x64_en-US.msi".into(), "u_win_x64_msi".into()),
            ("OpenArt.Hub_2.0.0_aarch64.dmg".into(), "u_mac_arm".into()),
            ("OpenArt.Hub_2.0.0_x64.dmg".into(), "u_mac_intel".into()),
            ("OpenArt.Hub_2.0.0_amd64.AppImage".into(), "u_linux_app".into()),
            ("OpenArt.Hub_2.0.0_amd64.deb".into(), "u_linux_deb".into()),
            ("OpenArt.Hub_v2.0.0_arm64-v8a.apk".into(), "u_android".into()),
        ];

        assert_eq!(
            releases::select_best_asset(&assets, "windows", "x86_64").unwrap().1,
            "u_win_x64_exe"
        );
        assert_eq!(
            releases::select_best_asset(&assets, "macos", "aarch64").unwrap().1,
            "u_mac_arm"
        );
        assert_eq!(
            releases::select_best_asset(&assets, "macos", "x86_64").unwrap().1,
            "u_mac_intel"
        );
        assert_eq!(
            releases::select_best_asset(&assets, "linux", "x86_64").unwrap().1,
            "u_linux_app"
        );
        assert_eq!(
            releases::select_best_asset(&assets, "android", "aarch64").unwrap().1,
            "u_android"
        );
    }

    #[test]
    fn binary_detection_avoids_artcraft_false_positives() {
        assert!(detection::is_valid_binary_name_for_app("photocraft", "ArtCraft.exe"));
        assert!(!detection::is_valid_binary_name_for_app("vectorcraft", "ArtCraft.exe"));
        assert!(!detection::is_valid_binary_name_for_app("filmcraft", "ArtCraft.app"));
        assert!(!detection::is_valid_binary_name_for_app("vectorcraft", "vectorcraft-setup.exe"));
        assert!(detection::is_valid_binary_name_for_app("vectorcraft", "VectorCraft.AppImage"));
    }

    #[test]
    fn sha256_verification_works() {
        let digest = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";
        assert!(installer::verify_sha256(b"hello", digest));
        assert!(!installer::verify_sha256(b"world", digest));
    }
}
