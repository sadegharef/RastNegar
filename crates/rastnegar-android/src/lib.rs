use std::fs;
use std::path::{Path, PathBuf};
use std::sync::mpsc;

use rastnegar_app::PlatformFileHost;

/// Android platform host integrating Storage Access Framework (SAF) file picking
/// via `robius-file-picker` and app-sandboxed document/preference storage.
///
/// Notes on Android `ACTION_VIEW` / `ACTION_EDIT` intents:
/// - `Cargo.toml` registers `VIEW` and `EDIT` intent filters for `text/markdown`,
///   `text/x-markdown`, `text/plain`, and `.md`/`.markdown`/`.mkd`/`.txt` paths so
///   Android lists RastNegar as a Default App candidate for Markdown files.
/// - Because `NativeActivity` receives shared documents as scoped `content://` URIs
///   managed by Android's `ContentResolver`, direct filesystem paths are opened via
///   `resolve_initial_file` when provided, and scoped documents can be picked cleanly
///   through the native Android SAF picker (`pick_open_file`).
pub struct AndroidHost {
    internal_dir: Option<PathBuf>,
    external_dir: Option<PathBuf>,
}

impl AndroidHost {
    pub fn new(internal_dir: Option<PathBuf>, external_dir: Option<PathBuf>) -> Self {
        Self {
            internal_dir,
            external_dir,
        }
    }

    fn documents_dir(&self) -> Option<PathBuf> {
        let base = self.external_dir.as_ref().or(self.internal_dir.as_ref())?;
        let docs = base.join("Documents");
        let _ = fs::create_dir_all(&docs);
        Some(docs)
    }
}

fn sanitize_file_name(suggested_name: &str) -> String {
    let base = Path::new(suggested_name)
        .file_name()
        .and_then(|n| n.to_str())
        .map(str::trim)
        .unwrap_or("");
    if base.is_empty() || base == "." || base == ".." {
        "note.md".to_string()
    } else {
        base.to_string()
    }
}

/// Resolves an initial local file path if one was passed via the process environment
/// (e.g., from a launcher wrapper or local file handoff).
pub fn resolve_initial_file() -> Option<PathBuf> {
    std::env::var_os("RASTNEGAR_INITIAL_FILE")
        .map(PathBuf::from)
        .filter(|p| p.is_file())
}

impl PlatformFileHost for AndroidHost {
    fn pick_open_file(&self) -> Option<PathBuf> {
        let (tx, rx) = mpsc::channel();
        if robius_file_picker::FileDialog::new()
            .add_filter("Markdown & Text", &["md", "markdown", "mkd", "txt"])
            .pick_file(move |result| {
                let path = match result {
                    Ok(Some(file)) => file.into_local_file().ok().map(|f| f.path().to_path_buf()),
                    _ => None,
                };
                let _ = tx.send(path);
            })
            .is_err()
        {
            return None;
        }
        rx.recv().ok().flatten()
    }

    fn pick_save_file(&self, suggested_name: &str) -> Option<PathBuf> {
        let docs = self.documents_dir()?;
        Some(docs.join(sanitize_file_name(suggested_name)))
    }

    fn prefs_file_path(&self) -> Option<PathBuf> {
        self.internal_dir.as_ref().map(|d| d.join("prefs.json"))
    }

    fn confirm_discard(&self, _file_name: &str) -> bool {
        true
    }
}

#[cfg(target_os = "android")]
#[unsafe(no_mangle)]
fn android_main(app: slint::android::AndroidApp) {
    let internal_dir = app.internal_data_path();
    let external_dir = app.external_data_path();
    slint::android::init(app).expect("Failed to initialize Slint Android backend");
    let host = AndroidHost::new(internal_dir, external_dir);
    rastnegar_app::run_app(Box::new(host), resolve_initial_file());
}
