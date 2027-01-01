use crate::models::{AndroidCatalogEntry, AndroidCatalogFile, AppMetadata, CatalogEntry};

const CATALOG_JSON: &str = include_str!("../catalog.json");
const ANDROID_CATALOG_JSON: &str = include_str!("../android-catalog.json");

pub fn load_catalog_entries() -> Vec<CatalogEntry> {
    serde_json::from_str::<Vec<CatalogEntry>>(CATALOG_JSON).unwrap_or_default()
}

pub fn get_app_catalog() -> Vec<AppMetadata> {
    load_catalog_entries()
        .iter()
        .map(AppMetadata::from)
        .collect()
}

pub fn find_catalog_entry(app_id: &str) -> Option<CatalogEntry> {
    load_catalog_entries()
        .into_iter()
        .find(|entry| entry.id == app_id)
}

pub fn load_embedded_android_catalog_file() -> Option<AndroidCatalogFile> {
    serde_json::from_str::<AndroidCatalogFile>(ANDROID_CATALOG_JSON).ok()
}

pub fn load_embedded_android_catalog() -> Vec<AndroidCatalogEntry> {
    load_embedded_android_catalog_file()
        .map(|f| f.apps)
        .unwrap_or_default()
}
