use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::document::CoreError;

/// Pure appearance/behavior preferences — strictly ZERO file paths, recent files, or history.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Prefs {
    pub theme: String,
    pub palette: String,
    pub font: String,
    pub font_size: u8,
    pub wide_reading: bool,
    pub sync_scroll: bool,
    pub auto_save: bool,
    pub rtl_align: bool,
    pub dock_pinned: bool,
    pub default_mode: String,
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            theme: "warm".to_string(),
            palette: "default".to_string(),
            font: "Vazirmatn".to_string(),
            font_size: 17,
            wide_reading: false,
            sync_scroll: true,
            auto_save: true,
            rtl_align: true,
            dock_pinned: true,
            default_mode: "split".to_string(),
        }
    }
}

impl Prefs {
    pub fn sanitized(mut self) -> Self {
        if !matches!(self.theme.as_str(), "warm" | "white" | "dark") {
            self.theme = "warm".to_string();
        }
        if !matches!(
            self.palette.as_str(),
            "default" | "forest" | "sunset" | "blue" | "dunes" | "sea" | "city"
        ) {
            self.palette = "default".to_string();
        }
        if !matches!(
            self.font.as_str(),
            "Vazirmatn" | "Shabnam" | "Sahel" | "Samim" | "Parastoo"
        ) {
            self.font = "Vazirmatn".to_string();
        }
        self.font_size = self.font_size.clamp(14, 26);
        if !matches!(self.default_mode.as_str(), "read" | "edit" | "split") {
            self.default_mode = "split".to_string();
        }
        self
    }
}

pub fn load_prefs(path: &Path) -> Prefs {
    let Ok(raw) = fs::read_to_string(path) else {
        return Prefs::default();
    };
    serde_json::from_str::<Prefs>(&raw)
        .map(Prefs::sanitized)
        .unwrap_or_default()
}

pub fn save_prefs(path: &Path, prefs: &Prefs) -> Result<(), CoreError> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }
    let clean = prefs.clone().sanitized();
    let json = serde_json::to_string_pretty(&clean)?;
    fs::write(path, json)?;
    Ok(())
}
