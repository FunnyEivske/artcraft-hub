use std::fs;
use crate::models::{get_hub_home, ColorPalette, ColorSwatch};

pub fn get_default_palettes() -> Vec<ColorPalette> {
    vec![
        ColorPalette {
            id: "palette-artcraft".to_string(),
            name: "ArtCraft Signature".to_string(),
            description: "Hovedfargene for OpenArt Hub og de kreative studioene.".to_string(),
            colors: vec![
                ColorSwatch { hex: "#6366f1".to_string(), name: "Indigo Core".to_string() },
                ColorSwatch { hex: "#38bdf8".to_string(), name: "Sky Cyan".to_string() },
                ColorSwatch { hex: "#ec4899".to_string(), name: "Neon Rose".to_string() },
                ColorSwatch { hex: "#10b981".to_string(), name: "Emerald Pro".to_string() },
                ColorSwatch { hex: "#f59e0b".to_string(), name: "Amber Glow".to_string() },
                ColorSwatch { hex: "#ea580c".to_string(), name: "Blender Orange".to_string() },
                ColorSwatch { hex: "#0284c7".to_string(), name: "Krita Blue".to_string() },
            ],
        },
        ColorPalette {
            id: "palette-cyberpunk".to_string(),
            name: "Cyberpunk Glow".to_string(),
            description: "Høykontrast neon-palett for VFX, motion design og UI-effekter.".to_string(),
            colors: vec![
                ColorSwatch { hex: "#06b6d4".to_string(), name: "Electric Cyan".to_string() },
                ColorSwatch { hex: "#8b5cf6".to_string(), name: "Violet Ray".to_string() },
                ColorSwatch { hex: "#f43f5e".to_string(), name: "Hot Crimson".to_string() },
                ColorSwatch { hex: "#eab308".to_string(), name: "Warning Yellow".to_string() },
                ColorSwatch { hex: "#0d0f17".to_string(), name: "Void Black".to_string() },
            ],
        },
        ColorPalette {
            id: "palette-nordic".to_string(),
            name: "Nordic Minimalist".to_string(),
            description: "Dempede, rolige skandinaviske farger for bøker, typografi og ren layout.".to_string(),
            colors: vec![
                ColorSwatch { hex: "#0f172a".to_string(), name: "Nordic Slate".to_string() },
                ColorSwatch { hex: "#334155".to_string(), name: "Fjord Grey".to_string() },
                ColorSwatch { hex: "#64748b".to_string(), name: "Granite Mist".to_string() },
                ColorSwatch { hex: "#cbd5e1".to_string(), name: "Birch White".to_string() },
                ColorSwatch { hex: "#0284c7".to_string(), name: "Arctic Ice".to_string() },
            ],
        },
        ColorPalette {
            id: "palette-warm".to_string(),
            name: "Warm Sunset Editorial".to_string(),
            description: "Varme organiske toner for fotografi, matstyling og merkevarebygging.".to_string(),
            colors: vec![
                ColorSwatch { hex: "#451a03".to_string(), name: "Dark Roast".to_string() },
                ColorSwatch { hex: "#b45309".to_string(), name: "Terracotta".to_string() },
                ColorSwatch { hex: "#ea580c".to_string(), name: "Burnt Orange".to_string() },
                ColorSwatch { hex: "#f59e0b".to_string(), name: "Golden Hour".to_string() },
                ColorSwatch { hex: "#fef3c7".to_string(), name: "Warm Cream".to_string() },
            ],
        },
    ]
}

#[tauri::command]
pub fn load_palettes() -> Result<Vec<ColorPalette>, String> {
    let assets_dir = get_hub_home().join("Assets");
    fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;
    let file_path = assets_dir.join("palettes.json");

    if !file_path.exists() {
        let defaults = get_default_palettes();
        if let Ok(json) = serde_json::to_string_pretty(&defaults) {
            let _ = fs::write(&file_path, json);
        }
        return Ok(defaults);
    }

    let content = fs::read_to_string(&file_path).map_err(|e| e.to_string())?;
    let palettes: Vec<ColorPalette> =
        serde_json::from_str(&content).unwrap_or_else(|_| get_default_palettes());
    Ok(palettes)
}

#[tauri::command]
pub fn save_palettes(palettes_json: String) -> Result<bool, String> {
    let assets_dir = get_hub_home().join("Assets");
    fs::create_dir_all(&assets_dir).map_err(|e| e.to_string())?;
    let file_path = assets_dir.join("palettes.json");

    let _parsed: Vec<ColorPalette> = serde_json::from_str(&palettes_json)
        .map_err(|e| format!("Ugyldig palett-format: {}", e))?;

    fs::write(&file_path, palettes_json).map_err(|e| e.to_string())?;
    Ok(true)
}
