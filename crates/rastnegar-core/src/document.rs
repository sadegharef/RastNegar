use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum CoreError {
    #[error("خطا در دسترسی به فایل: {0}")]
    Io(#[from] std::io::Error),
    #[error("فایل با رمزگذاری معتبر UTF-8 نیست")]
    InvalidUtf8,
    #[error("خطا در پردازش تنظیمات: {0}")]
    Serialization(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LineEnding {
    #[default]
    Lf,
    CrLf,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DiskDocument {
    pub content: String,
    pub line_ending: LineEnding,
    pub modified_ms: Option<u64>,
}

pub fn detect_line_ending(raw: &str) -> LineEnding {
    let mut crlf = 0usize;
    let mut lf = 0usize;
    let bytes = raw.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'\r' && i + 1 < bytes.len() && bytes[i + 1] == b'\n' {
            crlf += 1;
            i += 2;
            continue;
        }
        if bytes[i] == b'\n' {
            lf += 1;
        }
        i += 1;
    }
    if crlf > lf {
        LineEnding::CrLf
    } else {
        LineEnding::Lf
    }
}

pub fn normalize_line_endings(text: &str, ending: LineEnding) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len() + if ending == LineEnding::CrLf { text.len() / 32 } else { 0 });
    let mut start = 0usize;
    let mut i = 0usize;

    while i < bytes.len() {
        let b = bytes[i];
        if b == b'\r' || b == b'\n' {
            out.push_str(&text[start..i]);
            match ending {
                LineEnding::Lf => out.push('\n'),
                LineEnding::CrLf => out.push_str("\r\n"),
            }
            if b == b'\r' && i + 1 < bytes.len() && bytes[i + 1] == b'\n' {
                i += 2;
            } else {
                i += 1;
            }
            start = i;
        } else {
            i += 1;
        }
    }
    out.push_str(&text[start..]);
    out
}

pub fn strip_bom(raw: &str) -> &str {
    raw.strip_prefix('\u{feff}').unwrap_or(raw)
}

pub fn file_modified_ms(path: &Path) -> Option<u64> {
    let modified = fs::metadata(path).ok()?.modified().ok()?;
    let duration = modified.duration_since(UNIX_EPOCH).ok()?;
    Some(duration.as_millis() as u64)
}

pub fn read_document_from_path(path: &Path) -> Result<DiskDocument, CoreError> {
    let bytes = fs::read(path)?;
    let raw = String::from_utf8(bytes).map_err(|_| CoreError::InvalidUtf8)?;
    let without_bom = strip_bom(&raw);
    let line_ending = detect_line_ending(without_bom);
    let content = normalize_line_endings(without_bom, LineEnding::Lf);
    let modified_ms = file_modified_ms(path);

    Ok(DiskDocument {
        content,
        line_ending,
        modified_ms,
    })
}

pub fn write_document_to_path(
    path: &Path,
    content: &str,
    line_ending: LineEnding,
) -> Result<u64, CoreError> {
    let output = normalize_line_endings(content, line_ending);
    let bytes = output.as_bytes();

    let is_symlink = fs::symlink_metadata(path)
        .map(|m| m.file_type().is_symlink())
        .unwrap_or(false);

    let mut wrote_atomically = false;
    if !is_symlink {
        if let Some(parent) = path.parent() {
            let parent_dir = if parent.as_os_str().is_empty() {
                Path::new(".")
            } else {
                parent
            };
            let nanos = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let tmp_name = format!(".rastnegar-tmp-{}-{nanos}", std::process::id());
            let tmp_path = parent_dir.join(tmp_name);

            let tmp_result = (|| -> std::io::Result<()> {
                let mut file = OpenOptions::new()
                    .write(true)
                    .create_new(true)
                    .open(&tmp_path)?;
                file.write_all(bytes)?;
                file.sync_all()?;
                drop(file);
                fs::rename(&tmp_path, path)?;
                Ok(())
            })();

            if tmp_result.is_ok() {
                wrote_atomically = true;
            } else {
                let _ = fs::remove_file(&tmp_path);
            }
        }
    }

    if !wrote_atomically {
        let mut file = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .open(path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
    }

    Ok(file_modified_ms(path).unwrap_or(0))
}

pub fn check_external_modification(path: &Path, last_known_ms: Option<u64>) -> bool {
    let Some(known) = last_known_ms else {
        return false;
    };
    let Some(current) = file_modified_ms(path) else {
        return false;
    };
    current > known
}
