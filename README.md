# راست‌نگار (RastNegar) — Pure Native Rust

یک نوت‌پد مارک‌داون **۱۰۰٪ بومی و خالص Rust** بر پایهٔ **Slint 1.19** با رندرر نرم‌افزاری سبک (`renderer-software`) برای **Windows، Linux، macOS، Android و iOS**.

*A 100% pure native Rust Markdown notepad powered by **Slint 1.19** (`renderer-software`) for **Windows, Linux, macOS, Android, and iOS** — zero WebView, zero Node/JS/HTML/CSS, zero local server.*

- **کاملاً آفلاین و فوق‌العاده سبک**: بدون WebView، بدون Node/JS و بدون هیچ DLL غیرسیستمی روی ویندوز.
- **مدل واقعی Notepad**: باز کردن فایل محلی، ویرایش و پیش‌نمایش هم‌زمان (مطالعه در سمت راست، ویرایشگر در سمت چپ)، ذخیرهٔ مستقیم روی همان فایل (`Ctrl+S` یا ذخیرهٔ خودکار)، بدون تاریخچه و بدون کتابخانه.
- **ظاهر و تایپوگرافی فارسی**: ۵ قلم فارسی تعبیه‌شده (Vazirmatn، Shabnam، Sahel، Samim، Parastoo)، ۳ پوسته (کاغذی / روشن / تیره)، ۷ پالت رنگ، داک شناور پایین با قابلیت پین و راهنمای hover، جست‌وجو و جایگزینی فارسی (`ي`/`ك` نرمال‌سازی‌شده)، و تشخیص تغییر خارجی فایل روی دیسک.
- **آیکون اختصاصی برنامه و فایل `.md`**: آیکون برنامه (`assets/branding/app-icon-512.png` / `rastnegar.ico`) و آیکون متمایز فایل مارک‌داون (`assets/branding/markdown-file-256.png` / `markdown-file.ico`) برای همهٔ پلتفرم‌ها.

---

## میانبرهای صفحه‌کلید (Keyboard Shortcuts)

| میانبر | عملکرد / Action |
| --- | --- |
| `Ctrl+N` | سند جدید / New document |
| `Ctrl+O` | باز کردن فایل محلی / Open local file |
| `Ctrl+S` | ذخیرهٔ مستقیم روی فایل / Save |
| `Ctrl+Shift+S` | ذخیره با نام جدید / Save As |
| `Ctrl+F` | جست‌وجو و جایگزینی / Find & Replace |
| `Ctrl+1` / `Ctrl+2` / `Ctrl+3` | مطالعه / ویرایش / دوگانه (Read / Edit / Split) |
| `Ctrl+,` | تنظیمات / Settings |
| `Esc` | بستن جست‌وجو یا تنظیمات / Close overlay |

---

## بسته‌های نصبی و تنظیم برنامهٔ پیش‌فرض (Installers & Default App)

هر تگ `v*` در GitHub Actions به‌صورت خودکار بسته‌های آمادهٔ نصب هر ۵ پلتفرم را می‌سازد و در GitHub Release منتشر می‌کند:

| پلتفرم | خروجی CI | برنامهٔ پیش‌فرض و آیکون فایل `.md` |
| --- | --- | --- |
| **Windows** | `RastNegar-Setup.exe` + `rastnegar.exe` | نصب بدون نیاز به ادمین در `%LOCALAPPDATA%\Programs\RastNegar`، ثبت `RastNegar.Markdown` با آیکون اختصاصی `markdown-file.ico`، ثبت `.md`/`.markdown`/`.mkd`/`.mdown`/`.txt` در **Settings → Default Apps** و بروزرسانی فوری Explorer (`SHChangeNotify`). |
| **Linux** | `rastnegar_*.deb` + `rastnegar-linux-amd64.tar.gz` | ثبت `.desktop`، فایل `shared-mime-info` (`rastnegar-markdown.xml`)، آیکون‌های برنامه (`hicolor/512,256,128`) و آیکون‌های MIME برای `.md` (`text-markdown` / `rastnegar-markdown`). |
| **macOS** | `RastNegar-macOS.dmg` | بستهٔ `RastNegar.app` (ad-hoc signed) با `AppIcon.icns`، `MarkdownFile.icns` و اعلان `CFBundleDocumentTypes` / `UTImportedTypeDeclarations` برای `net.daringfireball.markdown` در Finder. |
| **Android** | `RastNegar-Android.apk` | آیکون‌های لانچر (`mdpi` تا `xxxhdpi`)، `ic_markdown_file.png` و فیلترهای `ACTION_VIEW` / `ACTION_EDIT` برای `text/markdown`، `text/x-markdown`، `text/plain` و پسوندهای `.md`/`.markdown`/`.mkd`/`.txt`. |
| **iOS** | `RastNegar-iOS.zip` | شامل `RastNegar.app` بدون امضا (آمادهٔ امضا/سایدلود) و پروژهٔ XcodeGen (`xcode-project/`) با `AppIcon` و پشتیبانی باز کردن مستقیم فایل‌های `.md`/`.txt` (`LSSupportsOpeningDocumentsInPlace`). |

برای **نسخهٔ پرتابل ویندوز** (بدون نصب، بدون نیاز به ادمین):

```powershell
.\packaging\windows\register-default.ps1 -ExePath .\target\release\rastnegar.exe
# حذف ثبت برنامهٔ پیش‌فرض:
.\packaging\windows\register-default.ps1 -Unregister
```

برای **نصب بدون root روی لینوکس**:

```bash
sh packaging/linux/install-user.sh
# حذف:
sh packaging/linux/install-user.sh --uninstall
```

---

## ساخت از سورس (Local Build Commands)

### تست و بررسی کیفیت (All Platforms)
```bash
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

### Windows (EXE + NSIS Installer)
```powershell
cargo build --release --bin rastnegar
# نیازمند NSIS 3+ در PATH:
New-Item -ItemType Directory -Force -Path dist-pkg | Out-Null
makensis /DVERSION=3.0.0 packaging\windows\rastnegar.nsi
# خروجی: dist-pkg\RastNegar-Setup.exe
```

### Linux (Binary + `.deb`)
```bash
# نیازمند libxcb-shape0-dev libxcb-xfixes0-dev libxkbcommon-dev libfontconfig1-dev libgtk-3-dev dpkg-dev python3-pil
cargo build --release --bin rastnegar
sh packaging/linux/build-deb.sh
# خروجی: dist-pkg/rastnegar_3.0.0_amd64.deb
```

### macOS (Binary + `.dmg`)
```bash
cargo build --release --bin rastnegar
sh packaging/macos/build-dmg.sh
# خروجی: dist-pkg/RastNegar-macOS.dmg
```

### Android (`.apk`)
```bash
# نیازمند Android NDK، cargo-apk و تارگت‌های aarch64-linux-android / armv7-linux-androideabi
cargo apk build --manifest-path crates/rastnegar-android/Cargo.toml --release
# خروجی: crates/rastnegar-android/target/release/apk/RastNegar-Android.apk
```

### iOS (Unsigned `.app` + Xcode Project)
```bash
# نیازمند macOS، Xcode، xcodegen و تارگت‌های aarch64-apple-ios / aarch64-apple-ios-sim
brew install xcodegen
bash packaging/ios/build-ios.sh
# خروجی: dist-pkg/RastNegar-iOS.zip
```
