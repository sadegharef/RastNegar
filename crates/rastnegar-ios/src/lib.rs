use std::ffi::{c_char, CStr};
use std::fs;
use std::path::{Path, PathBuf};

use rastnegar_app::{run_app, PlatformFileHost};

/// Pure Native Rust iOS host using the iOS app sandbox directories:
/// - Documents (`$HOME/Documents`): visible in the Apple Files app when
///   `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` are enabled.
/// - Preferences (`$HOME/Library/Application Support/RastNegar/prefs.json`).
pub struct IosHost {
    documents_dir: Option<PathBuf>,
    prefs_dir: Option<PathBuf>,
}

impl IosHost {
    pub fn from_sandbox_home(home: Option<PathBuf>) -> Self {
        let documents_dir = home.as_ref().map(|h| h.join("Documents"));
        let prefs_dir = home
            .as_ref()
            .map(|h| h.join("Library").join("Application Support").join("RastNegar"));
        if let Some(dir) = &documents_dir {
            let _ = fs::create_dir_all(dir);
        }
        if let Some(dir) = &prefs_dir {
            let _ = fs::create_dir_all(dir);
        }
        Self {
            documents_dir,
            prefs_dir,
        }
    }

    pub fn from_env() -> Self {
        let home = std::env::var_os("HOME").map(PathBuf::from);
        Self::from_sandbox_home(home)
    }
}

fn is_supported_doc(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| matches!(ext.to_ascii_lowercase().as_str(), "md" | "markdown" | "mkd" | "mdown" | "txt"))
        .unwrap_or(false)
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

impl PlatformFileHost for IosHost {
    fn pick_open_file(&self) -> Option<PathBuf> {
        let dir = self.documents_dir.as_ref()?;
        let entries = fs::read_dir(dir).ok()?;
        let mut candidates: Vec<(std::time::SystemTime, PathBuf)> = entries
            .filter_map(Result::ok)
            .map(|e| e.path())
            .filter(|p| p.is_file() && is_supported_doc(p))
            .map(|p| {
                let mtime = fs::metadata(&p)
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
                (mtime, p)
            })
            .collect();
        candidates.sort_by_key(|(mtime, _)| std::cmp::Reverse(*mtime));
        candidates.into_iter().next().map(|(_, p)| p)
    }

    fn pick_save_file(&self, suggested_name: &str) -> Option<PathBuf> {
        let dir = self.documents_dir.as_ref()?;
        let _ = fs::create_dir_all(dir);
        Some(dir.join(sanitize_file_name(suggested_name)))
    }

    fn prefs_file_path(&self) -> Option<PathBuf> {
        let dir = self.prefs_dir.as_ref()?;
        let _ = fs::create_dir_all(dir);
        Some(dir.join("prefs.json"))
    }

    fn confirm_discard(&self, _file_name: &str) -> bool {
        true
    }
}

fn resolve_initial_file_from_env() -> Option<PathBuf> {
    std::env::var_os("RASTNEGAR_INITIAL_FILE")
        .map(PathBuf::from)
        .filter(|p| p.is_file())
}

/// Primary C ABI entry point invoked by the minimal iOS Swift launcher (`RastNegarApp.swift`).
///
/// Must be called on the iOS main thread; initializes Slint's UIKit/winit event loop
/// (which coordinates with `SlintWindowSceneDelegate` declared in `Info.plist`).
#[unsafe(no_mangle)]
pub extern "C" fn rastnegar_ios_start() {
    let host = IosHost::from_env();
    run_app(Box::new(host), resolve_initial_file_from_env());
}

/// Optional C ABI entry point that launches RastNegar with a specific UTF-8 file path
/// (e.g., passed from iOS Files / Open-In-Place).
///
/// # Safety
/// If `path_utf8` is non-null, it must point to a valid NUL-terminated UTF-8 C string
/// readable for the duration of this call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rastnegar_ios_start_with_path(path_utf8: *const c_char) {
    let initial = if path_utf8.is_null() {
        resolve_initial_file_from_env()
    } else {
        unsafe { CStr::from_ptr(path_utf8) }
            .to_str()
            .ok()
            .map(PathBuf::from)
            .filter(|p| p.is_file())
            .or_else(resolve_initial_file_from_env)
    };
    let host = IosHost::from_env();
    run_app(Box::new(host), initial);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_suggested_filenames() {
        assert_eq!(sanitize_file_name("../secret.md"), "secret.md");
        assert_eq!(sanitize_file_name("   "), "note.md");
        assert_eq!(sanitize_file_name("یادداشت.md"), "یادداشت.md");
    }

    #[test]
    fn sandbox_paths_use_documents_and_library() {
        let base = std::env::temp_dir().join("rastnegar-ios-unit-test");
        let _ = fs::remove_dir_all(&base);
        let host = IosHost::from_sandbox_home(Some(base.clone()));
        assert_eq!(
            host.pick_save_file("demo.md"),
            Some(base.join("Documents").join("demo.md"))
        );
        assert_eq!(
            host.prefs_file_path(),
            Some(
                base.join("Library")
                    .join("Application Support")
                    .join("RastNegar")
                    .join("prefs.json")
            )
        );
        let _ = fs::remove_dir_all(&base);
    }
}
