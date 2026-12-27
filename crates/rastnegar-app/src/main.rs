#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;

use rastnegar_app::{run_app, PlatformFileHost};
use rfd::{FileDialog, MessageButtons, MessageDialog, MessageDialogResult, MessageLevel};

struct DesktopHost;

impl PlatformFileHost for DesktopHost {
    fn pick_open_file(&self) -> Option<PathBuf> {
        FileDialog::new()
            .add_filter("Markdown & Text", &["md", "markdown", "mkd", "mdown", "txt"])
            .add_filter("All Files", &["*"])
            .pick_file()
    }

    fn pick_save_file(&self, suggested_name: &str) -> Option<PathBuf> {
        FileDialog::new()
            .set_file_name(suggested_name)
            .add_filter("Markdown", &["md", "markdown", "mkd", "mdown"])
            .add_filter("Text", &["txt"])
            .save_file()
    }

    fn prefs_file_path(&self) -> Option<PathBuf> {
        dirs::config_dir().map(|dir| dir.join("RastNegar").join("prefs.json"))
    }

    fn confirm_discard(&self, file_name: &str) -> bool {
        let result = MessageDialog::new()
            .set_level(MessageLevel::Warning)
            .set_title("راست‌نگار")
            .set_description(format!(
                "تغییرات «{file_name}» ذخیره نشده است.\nآیا بدون ذخیره ادامه می‌دهید؟"
            ))
            .set_buttons(MessageButtons::YesNo)
            .show();
        matches!(result, MessageDialogResult::Yes)
    }
}

fn main() {
    let initial_file = std::env::args_os().nth(1).map(PathBuf::from);
    run_app(Box::new(DesktopHost), initial_file);
}
