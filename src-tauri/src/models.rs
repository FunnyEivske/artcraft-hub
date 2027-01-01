use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AndroidAppMeta {
    pub package_name: String,
    #[serde(default)]
    pub stylus_optimized: bool,
    #[serde(default)]
    pub apk_channel: String, // "official" | "openart-android" | "wasm-only"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CatalogEntry {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub alternative_to: String,
    pub category: String,
    #[serde(default)]
    pub suites: Vec<String>,
    pub description_no: String,
    pub description_en: String,
    #[serde(default)]
    pub file_types: Vec<String>,
    pub color_accent: String,
    pub icon_name: String,
    pub repo: String,
    #[serde(default)]
    pub homepage: String,
    #[serde(default)]
    pub supports_web_wasm: bool,
    #[serde(default)]
    pub android: Option<AndroidAppMeta>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppMetadata {
    pub id: String,
    pub name: String,
    pub alternative_to: String,
    pub category: String,
    pub description: String,
    pub file_types: Vec<String>,
    pub color_accent: String,
    pub icon_name: String,
}

impl From<&CatalogEntry> for AppMetadata {
    fn from(entry: &CatalogEntry) -> Self {
        Self {
            id: entry.id.clone(),
            name: entry.name.clone(),
            alternative_to: entry.alternative_to.clone(),
            category: entry.category.clone(),
            description: entry.description_no.clone(),
            file_types: entry.file_types.clone(),
            color_accent: entry.color_accent.clone(),
            icon_name: entry.icon_name.clone(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AndroidCatalogFile {
    pub schema_version: u32,
    pub updated_at: String,
    #[serde(default)]
    pub curated_by: Option<String>,
    #[serde(default)]
    pub release_policy: Option<String>,
    pub apps: Vec<AndroidCatalogEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AndroidCatalogEntry {
    pub app_id: String,
    pub name: String,
    pub package_name: String,
    pub version_name: String,
    pub version_code: u64,
    #[serde(default)]
    pub upstream_repo: String,
    #[serde(default)]
    pub upstream_ref: String,
    #[serde(default)]
    pub upstream_commit: Option<String>,
    #[serde(default)]
    pub apk_url: Option<String>,
    #[serde(default)]
    pub sha256: Option<String>,
    #[serde(default)]
    pub stylus_ready: bool,
    #[serde(default)]
    pub lenovo_pen_plus: bool,
    #[serde(default)]
    pub wasm_fallback: bool,
    #[serde(default)]
    pub release_notes: String,
    #[serde(default)]
    pub published_at: String,
    #[serde(default = "default_not_installed")]
    pub status: String,
    #[serde(default)]
    pub installed_version_code: Option<u64>,
}

fn default_not_installed() -> String {
    "NotInstalled".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemInfo {
    pub os: String,
    pub arch: String,
    pub hub_home: String,
    pub apps_dir: String,
    pub webapps_dir: String,
    pub projects_dir: String,
    pub assets_dir: String,
    #[serde(default)]
    pub hub_version: String,
    #[serde(default)]
    pub is_mobile: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstalledAppInfo {
    pub version: String,
    pub target_type: String,
    pub installed_at: String,
    pub executable_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadProgressPayload {
    pub app_id: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: f32,
    pub status: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppReleaseInfo {
    pub app_id: String,
    pub app_name: String,
    pub alternative_to: String,
    pub description: String,
    pub category: String,
    pub color_accent: String,
    pub icon_name: String,
    pub file_types: Vec<String>,
    pub latest_version: String,
    pub release_name: String,
    pub release_notes: String,
    pub published_at: String,
    pub native_download_url: Option<String>,
    pub native_asset_name: Option<String>,
    pub web_download_url: Option<String>,
    pub web_asset_name: Option<String>,
    pub status: String,
    pub installed_version: Option<String>,
    pub installed_type: Option<String>,
    pub has_web_app: bool,
    #[serde(default)]
    pub android_apk_url: Option<String>,
    #[serde(default)]
    pub android_package_name: Option<String>,
    #[serde(default)]
    pub android_sha256: Option<String>,
    #[serde(default)]
    pub android_version_code: Option<u64>,
    #[serde(default)]
    pub upstream_commit: Option<String>,
    #[serde(default)]
    pub stylus_ready: bool,
    #[serde(default)]
    pub suites: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProjectFileInfo {
    pub name: String,
    pub relative_path: String,
    pub absolute_path: String,
    pub extension: String,
    pub size_bytes: u64,
    pub folder: String,
    pub compatible_apps: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SmartProject {
    pub id: String,
    pub name: String,
    pub project_type: String,
    pub description: String,
    pub created_at: String,
    pub updated_at: String,
    pub folder_path: String,
    pub files: Vec<ProjectFileInfo>,
    pub recommended_apps: Vec<String>,
    #[serde(default)]
    pub structure: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ColorSwatch {
    pub hex: String,
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ColorPalette {
    pub id: String,
    pub name: String,
    pub description: String,
    pub colors: Vec<ColorSwatch>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecentProjectFile {
    pub file_path: String,
    pub file_name: String,
    pub extension: String,
    pub folder: String,
    pub size_bytes: u64,
    pub last_modified: u64,
    pub last_modified_str: String,
    pub source_app: String,
    pub recommended_app: String,
    pub compatible_apps: Vec<String>,
    pub has_thumbnail: bool,
}

pub fn get_hub_home() -> PathBuf {
    #[cfg(target_os = "android")]
    {
        if let Ok(files_dir) = std::env::var("OPENART_HUB_FILES_DIR") {
            let trimmed = files_dir.trim();
            if !trimmed.is_empty() {
                return PathBuf::from(trimmed).join("ArtCraftHub");
            }
        }
        if let Some(data) = dirs::data_local_dir() {
            return data.join("ArtCraftHub");
        }
        return PathBuf::from("/data/user/0/com.openart.hub/files/ArtCraftHub");
    }
    #[cfg(not(target_os = "android"))]
    {
        dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("ArtCraftHub")
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreativeFolderConfig {
    pub enabled: bool,
    pub name: String,
    pub folder_name: String,
    pub description: String,
}

pub fn default_workspace_folders() -> Vec<CreativeFolderConfig> {
    vec![
        CreativeFolderConfig {
            enabled: true,
            name: "Smart-Prosjekter".to_string(),
            folder_name: "Projects".to_string(),
            description: "Dine aktive prosjektmapper og manifestfiler".to_string(),
        },
        CreativeFolderConfig {
            enabled: true,
            name: "Blender (Prosjekter & Assets)".to_string(),
            folder_name: "Blender".to_string(),
            description: "Hovedmappe for Blender med undermapper for prosjekter, 3D-assets, teksturer og renders".to_string(),
        },
        CreativeFolderConfig {
            enabled: true,
            name: "Teksturer & PBR".to_string(),
            folder_name: "Textures".to_string(),
            description: "PBR-teksturer, HDRIs, overflater og normal-maps".to_string(),
        },
        CreativeFolderConfig {
            enabled: true,
            name: "Børster & Pensler".to_string(),
            folder_name: "Brushes".to_string(),
            description: "Krita-børster (.bundle) og PhotoCraft-pensler (.abr)".to_string(),
        },
        CreativeFolderConfig {
            enabled: true,
            name: "Referanser & Moodboards".to_string(),
            folder_name: "References".to_string(),
            description: "Bilde- og konseptreferanser, inspirasjon og skisser".to_string(),
        },
        CreativeFolderConfig {
            enabled: true,
            name: "Lyd & Musikk (SFX)".to_string(),
            folder_name: "Audio_and_SFX".to_string(),
            description: "Lydeffekter, musikk og lydopptak".to_string(),
        },
        CreativeFolderConfig {
            enabled: true,
            name: "Vektor & Fonter".to_string(),
            folder_name: "Fonts_and_Vectors".to_string(),
            description: "SVG-ikoner, logoer, mønstre og fonter".to_string(),
        },
    ]
}

pub fn get_default_workspace_dir() -> PathBuf {
    #[cfg(target_os = "android")]
    {
        return get_hub_home().join("OpenArt");
    }
    #[cfg(not(target_os = "android"))]
    {
        dirs::document_dir()
            .unwrap_or_else(|| dirs::home_dir().unwrap_or_else(|| PathBuf::from(".")))
            .join("OpenArt")
    }
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannerSettings {
    pub scan_blender: bool,
    pub scan_krita: bool,
    pub scan_artcraft_projects: bool,
    pub scan_pictures: bool,
    pub scan_documents: bool,
    pub scan_desktop: bool,
    pub scan_downloads: bool,
    pub custom_folders: Vec<String>,
    pub filter_noise: bool,
    #[serde(default = "default_true")]
    pub ignore_screenshots: bool,
    #[serde(default)]
    pub custom_blender_path: Option<String>,
    #[serde(default)]
    pub custom_krita_path: Option<String>,
    #[serde(default)]
    pub custom_projects_path: Option<String>,
    #[serde(default)]
    pub onboarding_completed: bool,
    #[serde(default)]
    pub openart_workspace_path: Option<String>,
    #[serde(default = "default_workspace_folders")]
    pub workspace_folders: Vec<CreativeFolderConfig>,
}

impl Default for ScannerSettings {
    fn default() -> Self {
        Self {
            scan_blender: true,
            scan_krita: true,
            scan_artcraft_projects: true,
            scan_pictures: true,
            scan_documents: true,
            scan_desktop: false,
            scan_downloads: false,
            custom_folders: Vec::new(),
            filter_noise: true,
            ignore_screenshots: true,
            custom_blender_path: None,
            custom_krita_path: None,
            custom_projects_path: None,
            onboarding_completed: false,
            openart_workspace_path: None,
            workspace_folders: default_workspace_folders(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HubUpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_name: String,
    pub release_notes: String,
    pub published_at: String,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticLogEntry {
    pub id: String,
    pub timestamp_ms: u64,
    pub timestamp_str: String,
    pub level: String,
    pub source: String,
    pub message: String,
    pub details: Option<String>,
}
