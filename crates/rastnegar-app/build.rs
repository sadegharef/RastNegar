use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn main() {
    slint_build::compile("ui/app.slint").expect("Failed to compile Slint UI");

    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if target_os == "windows" {
        embed_windows_resources();
    }
}

fn embed_windows_resources() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let ico_path = manifest_dir
        .join("..")
        .join("..")
        .join("assets")
        .join("branding")
        .join("rastnegar.ico");

    println!("cargo:rerun-if-changed={}", ico_path.display());

    let ico_path = fs::canonicalize(&ico_path)
        .unwrap_or_else(|e| panic!("Missing app icon {}: {e}", ico_path.display()));
    // Strip Windows extended-length prefix (\\?\) which windres/rc reject.
    let ico_clean = strip_verbatim_prefix(&ico_path)
        .to_string_lossy()
        .replace('\\', "/");

    let version = env::var("CARGO_PKG_VERSION").unwrap_or_else(|_| "1.0.0".into());
    let mut parts = version
        .split(['.', '-', '+'])
        .filter_map(|p| p.parse::<u16>().ok());
    let major = parts.next().unwrap_or(1);
    let minor = parts.next().unwrap_or(0);
    let patch = parts.next().unwrap_or(0);
    let build = parts.next().unwrap_or(0);

    let product_name = "راست‌نگار";
    let file_description = "راست‌نگار — دفترچهٔ مارک‌داون";
    let internal_name = "rastnegar";
    let original_filename = "rastnegar.exe";

    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let rc_path = out_dir.join("rastnegar.rc");
    let target_env = env::var("CARGO_CFG_TARGET_ENV").unwrap_or_default();

    let rc_content = format!(
        r#"1 ICON "{ico_clean}"

1 VERSIONINFO
FILEVERSION {major},{minor},{patch},{build}
PRODUCTVERSION {major},{minor},{patch},{build}
FILEFLAGSMASK 0x3fL
FILEFLAGS 0x0L
FILEOS 0x40004L
FILETYPE 0x1L
FILESUBTYPE 0x0L
BEGIN
    BLOCK "StringFileInfo"
    BEGIN
        BLOCK "040904B0"
        BEGIN
            VALUE "CompanyName", "{product_name}"
            VALUE "FileDescription", "{file_description}"
            VALUE "FileVersion", "{version}"
            VALUE "InternalName", "{internal_name}"
            VALUE "OriginalFilename", "{original_filename}"
            VALUE "ProductName", "{product_name}"
            VALUE "ProductVersion", "{version}"
        END
    END
    BLOCK "VarFileInfo"
    BEGIN
        VALUE "Translation", 0x0409, 1200
    END
END
"#
    );

    if target_env == "msvc" {
        // rc.exe reads UTF-16LE with BOM cleanly regardless of system codepage.
        write_utf16le_bom(&rc_path, &rc_content);
        let res_path = out_dir.join("rastnegar.res");
        let rc_exe = find_rc_exe().expect("Could not locate rc.exe in PATH or Windows Kits");
        let status = Command::new(rc_exe)
            .args(["/nologo", "/fo"])
            .arg(&res_path)
            .arg(&rc_path)
            .status()
            .expect("Failed to execute rc.exe");
        assert!(status.success(), "rc.exe failed with status {status}");
        println!("cargo:rustc-link-arg-bin=rastnegar={}", res_path.display());
    } else {
        // GNU toolchain (windres.exe): pass UTF-8 codepage 65001 and emit COFF object.
        fs::write(&rc_path, rc_content.as_bytes()).expect("Failed to write rastnegar.rc");
        let obj_path = out_dir.join("rastnegar.res.o");
        let windres = find_windres();
        let target_arch = env::var("CARGO_CFG_TARGET_ARCH").unwrap_or_default();
        let windres_target = match target_arch.as_str() {
            "x86_64" => "pe-x86-64",
            "x86" => "pe-i386",
            "aarch64" => "pe-aarch64-little",
            _ => "pe-x86-64",
        };
        let status = Command::new(&windres)
            .args([
                "-c",
                "65001",
                "-O",
                "coff",
                "-F",
                windres_target,
                "-i",
            ])
            .arg(&rc_path)
            .arg("-o")
            .arg(&obj_path)
            .status()
            .unwrap_or_else(|e| panic!("Failed to execute {windres}: {e}"));
        assert!(status.success(), "{windres} failed with status {status}");
        println!("cargo:rustc-link-arg-bin=rastnegar={}", obj_path.display());
    }
}

fn strip_verbatim_prefix(path: &Path) -> PathBuf {
    let s = path.to_string_lossy();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        PathBuf::from(stripped)
    } else {
        path.to_path_buf()
    }
}

fn write_utf16le_bom(path: &Path, content: &str) {
    let mut bytes = Vec::with_capacity(2 + content.len() * 2);
    bytes.extend_from_slice(&[0xFF, 0xFE]);
    for unit in content.encode_utf16() {
        bytes.extend_from_slice(&unit.to_le_bytes());
    }
    fs::write(path, bytes).expect("Failed to write UTF-16LE resource script");
}

fn find_windres() -> String {
    let target = env::var("TARGET").unwrap_or_default();
    for candidate in [
        format!("{target}-windres"),
        "x86_64-w64-mingw32-windres".to_string(),
        "windres".to_string(),
    ] {
        if Command::new(&candidate)
            .arg("--version")
            .output()
            .is_ok()
        {
            return candidate;
        }
    }
    "windres".to_string()
}

fn find_rc_exe() -> Option<PathBuf> {
    if Command::new("rc.exe").arg("/?").output().is_ok() {
        return Some(PathBuf::from("rc.exe"));
    }
    let arch = match env::var("CARGO_CFG_TARGET_ARCH").as_deref() {
        Ok("x86") => "x86",
        Ok("aarch64") => "arm64",
        _ => "x64",
    };
    let kits_bin = Path::new(r"C:\Program Files (x86)\Windows Kits\10\bin");
    let mut versions: Vec<PathBuf> = fs::read_dir(kits_bin)
        .ok()?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.join(arch).join("rc.exe").is_file())
        .collect();
    versions.sort();
    versions.pop().map(|v| v.join(arch).join("rc.exe"))
}
