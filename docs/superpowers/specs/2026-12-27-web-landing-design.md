# RastNegar — Product Design Spec: Marketing Landing Page & Installable Web App (PWA)

- **Date:** 2026-12-27
- **Status:** Approved by user — ready for implementation in a fresh session
- **Repo:** `sadegharef/RastNegar` (`main` branch, GitHub Pages target: `https://sadegharef.github.io/RastNegar/`)
- **Core Rule:** Keep the existing Pure Native Rust workspace (`crates/`, `Cargo.toml`, `packaging/`) **100% untouched, zero Node/npm, zero `node_modules`, zero bundler**.

---

## 1. Intent & Why

RastNegar now ships as a 100% Pure Native Rust + Slint 1.19 Markdown notepad across 5 platforms (Windows, Linux, macOS, Android, iOS). The user wants two tightly aligned web surfaces hosted together on GitHub Pages:

1. **Product-Design Marketing Landing Page (`/`)**: Promote RastNegar with strong digital marketing, conversion hierarchy, and natural Persian UX writing — 100% faithful to RastNegar's warm Persian editorial identity — guiding desktop/Android users to download the native installers and guiding iOS users (and curious desktop visitors) straight into the live web app.
2. **Full-UI Lightweight Web App (`/app/`)**:
   - **Priority 1 — Mobile & iOS Safari (PWA)**: Because the iOS native build is unsigned, iPhone/iPad users need a genuinely usable, offline-capable Home Screen web app (`Add to Home Screen`) with native Persian keyboard, smooth scrolling, safe-area layout, and iOS Share Sheet `.md` export.
   - **Priority 2 — Full Desktop Experience**: Desktop visitors arriving from the landing page to evaluate RastNegar must experience **all UI/UX capabilities** (Split View with Reading on RIGHT / Editor on LEFT, Floating Bottom Dock with tooltips + pin/collapse, 3 themes × 7 palettes, 5 bundled Persian fonts, Find & Replace with Persian normalization, sticky formatting toolbar, RTL/LTR toggle, live stats).
   - **Clear Native vs Web Boundary**: Only genuinely OS-native capabilities stay exclusive to the installed native apps (silent real-time in-place disk save/auto-save without re-downloading, OS Default App registration with distinct `.md` file icon, external file modification watcher, and sub-10 MB private RAM without a browser).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **100% visual fidelity** to `crates/rastnegar-app/ui/theme.slint`, `dock.slint`, `settings.slint`, and `app.slint`.
- **Zero duplicate binary assets in git**: Never copy `assets/fonts/*.ttf`, `assets/icons/*.svg`, or `assets/branding/*.png` into `web/`. Instead, assemble `_site/` (gitignored) from `web/` + `assets/{fonts,icons,branding}` in both local preview scripts and `.github/workflows/pages.yml`.
- **Zero Node/npm/build toolchain**: Pure HTML5, modern CSS (custom properties), and Vanilla ES Modules (`type="module"`).
- **Zero file history / Zero Notion library**: Strict Notepad philosophy. `localStorage` stores ONLY visual preferences (`rastnegar_prefs_v1`), NEVER opened document history or file libraries.
- **Zero external CDNs or trackers**: All 5 Persian fonts (`Vazirmatn`, `Shabnam`, `Sahel`, `Samim`, `Parastoo`) and all 17 SVG icons load locally from `./assets/...` for instant offline PWA use and privacy.
- **Strict XSS safety**: Custom pure-JS Markdown parser escapes all raw HTML and permits only safe link schemes (`https:`, `http:`, `mailto:`, `#`).

### Non-Goals
- No cloud sync, accounts, backend API, or analytics scripts.
- No File System Access API silent auto-save in the web app (keep the native-app boundary honest and consistent across Safari/Chrome/Firefox).
- No Canvas/Slint-WASM rendering (breaks iOS Safari Persian keyboard, native text selection, copy/paste, and accessibility).

### Anti-Goals (Failure Conditions)
- Generic SaaS landing page clichés: NO 50/50 split hero template, NO eyebrow/kicker micro-labels above headings, NO decorative non-interactive pills/badges/chips of any shape, NO bottom hero 3–4 KPI strip, NO `01`/`02` decorative numbers or fake `"LIVE"` dots, NO nested card-in-card boxes, NO em-dashes (`—`) or spaced en-dashes in generated Persian marketing copy, NO `transition: all`.
- Horizontal overflow, cramped Split View, or iOS Safari input auto-zoom (`font-size < 16px` on inputs) on `390×844` mobile viewports.

---

## 3. Architectural Approach (Approved)

### Considered Approaches
1. **Approach 1 — Pure Static HTML/CSS + Vanilla ES Modules (`web/`) [SELECTED]**:
   - Fastest mobile/iOS load (< 50 KB JS/CSS + lazy font loading), 100% native browser text/keyboard/Share Sheet on iOS Safari, zero Node/npm, instant GitHub Pages deployment.
   - Trade-off: Pure-JS Markdown parser and Persian normalizer maintained separately from `crates/rastnegar-core` (mirroring its exact rules).
2. **Approach 2 — `rastnegar-core` compiled to WASM + HTML/CSS UI [Rejected]**:
   - Single parser source of truth, but adds `crates/rastnegar-wasm`, `wasm-pack` CI dependency, and ~200 KB extra mobile download.
3. **Approach 3 — Full Slint UI compiled to WASM Canvas [Rejected]**:
   - Heavy multi-MB WASM bundle and poor Persian keyboard/selection/scrolling UX on iOS Safari.

---

## 4. Shared Design Tokens & Existing Assets (Source of Truth)

Mirror `crates/rastnegar-app/ui/theme.slint` verbatim in `web/shared/tokens.css`:

### Base Themes (`data-theme="warm" | "white" | "dark"`)
| Token | `warm` (default) | `white` | `dark` |
| --- | --- | --- | --- |
| `--c-bg` | `#faf9f5` | `#ffffff` | `#303033` |
| `--c-surface` | `#fffefa` | `#ffffff` | `#353538` |
| `--c-rail` | `#f1f0e9` | `#f4f5f3` | `#2a2a2d` |
| `--c-ink` | `#303c34` | `#222624` | `#d9d5cf` |
| `--c-dim` | `#697168` | `#606864` | `#b3aea8` |
| `--c-line` | `#dedfd5` | `#e2e4df` | `#4a494d` |
| `--c-dock-border` | `#d4d4c8` | `#d5d8d2` | `#57565c` |
| `--c-green` | `#54705b` | `#54705b` | `#b9c8b3` |
| `--c-quote` | `#eef1e8` | `#f1f4ee` | `#393b39` |
| `--c-danger` | `#b43c32` | `#b43c32` | `#e47c73` |
| `--c-tooltip-bg` | `#253029` | `#253029` | `#1c1c20` |
| `--c-tooltip-fg` | `#faf9f5` | `#faf9f5` | `#f4f1eb` |
| `--c-tooltip-border` | `#3c4c42` | `#3c4c42` | `#55545c` |

### 7 Accent Palettes (`data-palette="default" | "forest" | "sunset" | "blue" | "dunes" | "sea" | "city"`)
| Palette | Persian Name | Light Accent (`--c-accent-light` & `--c-mark-bg`) | Dark Accent | Light Tint (`--c-tint`) | Dark Tint | Light Desk (`--c-desk`) | Dark Desk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `default` | آجری راست‌نگار | `#a75539` | `#dda88b` | `#eee0d4` | `#433934` | `var(--c-rail)` | `var(--c-rail)` |
| `forest` | سبز جنگلی | `#4c7059` | `#9fc6aa` | `#e1ece4` | `#35423a` | `#e7ece7` | `#2d3330` |
| `sunset` | سرخ غروب | `#a34f46` | `#eab1a3` | `#f2e1de` | `#483635` | `#f1e8e4` | `#342d2d` |
| `blue` | آبی آرام | `#416780` | `#aac9df` | `#e0eaf0` | `#313d46` | `#e6ecef` | `#2c3136` |
| `dunes` | خاکی کویر | `#8b602d` | `#e0bf8e` | `#efe5d5` | `#423a2f` | `#efe9de` | `#33302b` |
| `sea` | فیروزه‌ای دریا | `#286f77` | `#91cdd0` | `#dcebec` | `#2e4042` | `#e3edec` | `#2a3334` |
| `city` | بنفش شهری | `#695681` | `#c8b5df` | `#e8e3ee` | `#3d3846` | `#ebe8ee` | `#312e35` |

### Existing Repository Assets (Copied into `_site/assets/` at build time)
- **Fonts (`assets/fonts/`):** `Vazirmatn-Regular.ttf` (400), `Vazirmatn-Bold.ttf` (700), `Shabnam.ttf`, `Sahel.ttf`, `Samim.ttf`, `Parastoo.ttf` (`font-display: swap`).
- **Icons (`assets/icons/`):** `alert.svg`, `arrow-up.svg`, `check.svg`, `clock.svg`, `close.svg`, `eye.svg`, `file-plus.svg`, `folder.svg`, `pen.svg`, `pin.svg`, `save-as.svg`, `save.svg`, `search.svg`, `settings.svg`, `split.svg`, `text-dir.svg`, `wide.svg`. (Render via CSS `mask-image` with `background-color: currentColor` so icons inherit theme colors cleanly without inline bloat, or inline SVG helper.)
- **Branding (`assets/branding/`):** `app-icon-512.png`, `markdown-file-256.png`, `rastnegar.ico`, `markdown-file.ico`.

---

## 5. Surface 1: Landing Page (`web/index.html`) — Persuade Mode

**Language & Direction:** `<html lang="fa" dir="rtl">`
**Typography Discipline:** `Vazirmatn` throughout (with `font-variant-numeric: tabular-nums` for metrics; Persian digits in prose). Hero `<h1>` and navbar wordmark carry bold scale; body below the fold locked to 3 consistent size steps (`--text-heading`, `--text-body`, `--text-sm`), zero `< 13px` text above the fold, body prose `max-width: 65ch`.

### Page Sections (Top to Bottom)

1. **Single-Line Sticky Navigation Bar (`y = 0`, borderless until scrolled):**
   - Right (RTL start): Terracotta pen mark (`32×32`, `border-radius: 9px`, `--c-mark-bg`) + bold wordmark **«راست‌نگار»** (`19px`–`21px`, `font-weight: 700`).
   - Center: 3 concise links: `امکانات` (`#features`), `وب یا نصبی؟` (`#compare`), `دانلود` (`#download`).
   - Left (RTL end): Subtle icon-only theme switcher (کاغذی / تیره) + single compact primary CTA button **«اجرا در مرورگر»** (`./app/`).
   - Mobile (`< 720px`): Wordmark on right, compact theme toggle + `اجرا در مرورگر` on left (links accessible smoothly or via clean single row without wrapping overflow).

2. **Monumental Centered Editorial Hero + Interactive Live Showcase Stage (Above the Fold):**
   - Centered bold `<h1>` (`clamp(2.25rem, 5.2vw, 4rem)`, `line-height: 1.18`, whole headline without italic `<br><em>` splits):
     > **دفترچهٔ مارک‌داون فارسی، سبک‌تر از نوت‌پد**
   - Supporting copy (1–2 short lines, ≤ 22 words):
     > فایل محلی را باز کنید، هم‌زمان بخوانید و بنویسید و همان لحظه روی فایل ذخیره کنید؛ بدون فضای ابری و بدون تاریخچه.
   - **OS-Aware Primary CTA + Quiet Text Link:**
     - JS detects visitor OS (`Windows`, `macOS`, `Linux`, `Android`, `iOS`):
       - On **iOS**: Primary CTA = `باز کردن نسخهٔ وب (مناسب آیفون)` → `./app/`; quiet link = `راهنمای افزودن به صفحهٔ اصلی ←` (`#ios-guide`).
       - On **Windows / macOS / Linux / Android**: Primary CTA = `دریافت برای <OS>` → `#download` (or direct latest release link); quiet text link beside it = `یا امتحان زنده در مرورگر ←` (`./app/`).
   - **Wide Interactive Product Preview Stage (`width: min(1080px, 94vw)`):**
     - Styled as an authentic RastNegar desktop window (soft rim shadow, 1px hairline border, centered mode tabs `دوگانه | ویرایش | مطالعه`, RTL split layout with Editorial Reading Paper on RIGHT and editable live Markdown textarea on LEFT, and authentic Floating Bottom Dock visual).
     - Includes real **non-button connected segmented controls** to switch `کاغذی | روشن | تیره` AND the **7 palette color swatches** live! Visitors can actually type in the mini-editor or toggle themes/palettes right inside the hero and watch the preview update in real time — plus a quiet action inside the window header (`باز کردن تمام‌صفحه ←` → `./app/`).
     - On mobile (`< 768px`), the preview stage cleanly switches to a single-pane interactive preview (defaulting to Reading with a `مطالعه | ویرایش` toggle) so it never looks squished.

3. **Editorial Product Pillars (`#features` — Asymmetric Rhythm, NOT 3 Generic Equal Cards):**
   - Section `<h2>`: **چرا نوت‌پد، نه نوشن؟**
   - 3 focused editorial blocks separated by generous whitespace and `1px` hairlines (`--c-line`), each leading with a user benefit:
     1. **فایل فقط روی دستگاه شما می‌ماند**: نه حساب کاربری، نه تاریخچهٔ فایل‌های بازشده، نه کپی پنهان در مرورگر. هر فایل را مستقیم از پوشهٔ خودتان باز می‌کنید و روی همان فایل ذخیره می‌شود.
     2. **مطالعه و نوشتن کنار هم، بدون پرش نگاه**: در نمای دوگانه کاغذ مطالعه در سمت راست و متن مارک‌داون در سمت چپ قرار دارد. نوار ابزار قالب‌بندی و داک شناور در هر جای سند در دسترس شما هستند.
     3. **ساخته‌شده برای تایپوگرافی فارسی**: پنج قلم فارسی استاندارد (وزیر، شبنم، ساحل، صمیم، پرستو)، سه پوسته و هفت پالت رنگ، جست‌وجو با یکسان‌سازی `ی/ي` و `ک/ك`، جدول، چک‌لیست و پاورقی.

4. **Measured Performance Proof (Clean Typographic Comparison Bars — Real Verified Benchmarks):**
   - Section `<h2>`: **نوشته‌شده با Rust خالص، بدون موتور مرورگر**
   - Short plain explanation: برخلاف ویرایشگرهای مبتنی بر Electron و WebView، راست‌نگار هیچ مرورگری را در پس‌زمینه اجرا نمی‌کند.
   - Clean horizontal metric comparison rows (using real measured values from our Windows verification):
     - **مصرف حافظهٔ خصوصی (Private RAM):** راست‌نگار `۸.۹ مگابایت` vs ویرایشگرهای WebView/Electron `۱۸۰ تا ۴۰۰ مگابایت`
     - **حجم فایل اجرایی ویندوز:** `۱۰.۲ مگابایت` با `۰` فایل DLL اضافه
     - **آیکون اختصاصی فایل‌های `.md`:** نمایش visual pair of `app-icon-512.png` (آیکون برنامه) next to `markdown-file-256.png` (آیکون فایل `.md` هنگام تنظیم به‌عنوان برنامهٔ پیش‌فرض)

5. **Honest Native vs Web Comparison (`#compare`):**
   - Section `<h2>`: **نسخهٔ وب در برابر نسخهٔ نصبی**
   - Clean 2-column semantic comparison table (`1px` dividers, crisp checkmarks in `--c-green` and honest dashes for native-only rows):
     - **در هر دو نسخه (وب و نصبی):** نمای مطالعه، ویرایش و دوگانه | ۳ پوسته و ۷ پالت رنگ | ۵ قلم فارسی تعبیه‌شده | داک شناور و نوار قالب‌بندی | جست‌وجو و جایگزینی فارسی (`ي`/`ك`) | باز کردن و خروجی فایل `.md` | کارکرد کاملاً آفلاین (PWA در وب)
     - **اختصاصی نسخهٔ نصبی (بومی Rust):** ذخیرهٔ آنی و خودکار مستقیم روی همان فایل | ثبت به‌عنوان برنامهٔ پیش‌فرض با آیکون اختصاصی `.md` | تشخیص تغییر خارجی فایل روی دیسک | اجرای مستقل بدون مرورگر (زیر ۱۰ مگابایت رم)

6. **5-Platform Download Hub (`#download`):**
   - Section `<h2>`: **دریافت راست‌نگار برای دستگاه شما**
   - Clean structured platform list (grouped by hairline dividers, highlighting visitor's detected OS subtly with `--c-tint` surface tint — zero decorative badges):
     - **Windows**: نصاب بدون نیاز به دسترسی ادمین (`RastNegar-Setup.exe`) و نسخهٔ پرتابل (`rastnegar.exe`)، ثبت پیش‌فرض فایل‌های `.md` → `https://github.com/sadegharef/RastNegar/releases/latest`
     - **Linux**: بستهٔ آمادهٔ `.deb` (Debian/Ubuntu) و آرشیو پرتابل با ثبت MIME و آیکون `.md` → `https://github.com/sadegharef/RastNegar/releases/latest`
     - **macOS**: فایل نصبی `RastNegar-macOS.dmg` با آیکون بومی در Finder → `https://github.com/sadegharef/RastNegar/releases/latest`
     - **Android**: فایل نصب مستقیم `RastNegar-Android.apk` با باز کردن فایل‌های `.md` و `.txt` → `https://github.com/sadegharef/RastNegar/releases/latest`
     - **iOS (آیفون و آیپد)** (`id="ios-guide"`):
       - Primary path: **استفاده از نسخهٔ وب نصب‌پذیر (پیشنهاد رسمی برای آیفون)** → `./app/`
       - Simple 3-step inline instruction for Safari: «۱. نسخهٔ وب را در Safari باز کنید  ۲. دکمهٔ اشتراک‌گذاری (Share) را بزنید  ۳. گزینهٔ Add to Home Screen را انتخاب کنید تا مثل یک اپ مستقل و آفلاین روی گوشی بماند.»
       - Quiet secondary link for developers: دریافت پروژهٔ Xcode بدون امضا از GitHub Releases.

7. **Calm Closing CTA & Minimal Footer:**
   - Centered closing line (`<h2>`): **یک برگ کاغذ آرام برای نوشته‌های فارسی شما**
   - Single primary button: **«باز کردن نسخهٔ وب»** (`./app/`)
   - Minimal footer (`1px` top border): `راست‌نگار` · لینک `مخزن GitHub` (`https://github.com/sadegharef/RastNegar`) · `انتشارها (Releases)` · `نسخهٔ وب` · توضیح کوتاه متن‌باز بودن.

---

## 6. Surface 2: Full-UI Web App (`web/app/index.html`) — Operate Mode

Opens **directly into the live workspace** (`height: 100dvh`, zero marketing hero).

### Layout & Responsive Breakpoints
- **Desktop (`>= 820px`):**
  - Header (`56px`):
    - RTL Right: Terracotta pen mark (link to `../` Landing Page, tooltip `صفحهٔ معرفی راست‌نگار`) + `راست‌نگار` + vertical hairline + active filename (`بدون نام.md` or opened filename) + dirty accent dot.
    - Exact Geometric Center (`position: absolute; left: 50%; transform: translateX(-50%)`): Connected pill segmented switcher (`دوگانه | ویرایش | مطالعه`) with icons (`split.svg`, `pen.svg`, `eye.svg`) and shortcuts (`Ctrl+3`, `Ctrl+2`, `Ctrl+1`).
    - RTL Left: Live status text + icon (`سند نمونه` / `تغییریافته` / `دانلود شد` / `آماده`).
  - Workspace (`flex: 1`, `min-height: 0`):
    - **Split View (default on desktop):** **RIGHT pane (50%) = Editorial Paper Reader**, `1px` center divider, **LEFT pane (50%) = Borderless Paper Editor** with sticky formatting strip.
    - **Read View:** Centered editorial paper sheet (`max-width: 860px`, `--c-bg`, `border-radius: 15px`, `1px` border, soft shadow) on `--c-desk`; expands to full width when `تمام‌عرض` is toggled.
    - **Edit View:** Full-width editor with sticky formatting strip.
- **Mobile & iOS Priority (`< 820px`, tested at `390×844`):**
  - Compact 2-row header with `padding-top: env(safe-area-inset-top)`:
    - Row 1: Brand mark (`../`) + `راست‌نگار` + elided filename + dirty dot (right); compact status icon/text (left).
    - Row 2: Centered 2-tab switcher (`ویرایش | مطالعه`) — hides `دوگانه` on `< 768px` so mobile never cramps. Defaults to `مطالعه` on initial open so iOS users immediately see the rendered welcome document, or restores their preference (`edit`/`read`).
  - Editor `<textarea>` uses `font-size: max(16px, var(--editor-font-size))` on touch devices to **prevent Safari iOS auto-zoom**.
  - Sticky formatting strip scrolls smoothly horizontally (`overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none`) with comfortable touch chips (`min-height: 34px`).
  - Floating Bottom Dock respects `bottom: calc(14px + env(safe-area-inset-bottom))`, fits cleanly inside `calc(100vw - 24px)`, hides desktop-only `pin` & `wide` buttons on `< 640px`, keeping every touch button `>= 40×40px`.

### Exact Feature Parity Details
1. **Sticky Editor Formatting Strip (10 chips, RTL order matching `app.slint`):**
   `تیتر ۱` (`h1`), `تیتر ۲` (`h2`), `ضخیم` (`bold`), `مورب` (`italic`), `نقل‌قول` (`quote`), `کد` (`code`), `فهرست` (`list`), `چک‌لیست` (`task`), `جدول` (`table`), `خط` (`rule`).
   - Smart insertion: wraps selected text for inline formats (`bold`, `italic`, `code`) or inserts clean Persian Markdown snippet at cursor position and restores focus + selection cleanly.
2. **Floating Bottom Dock (`dock.slint` parity):**
   - Elevated pill (`border-radius: 20px`, `--c-surface`, `1px solid var(--c-dock-border)`, offset rim shadow + drop shadow).
   - Hover tooltips on pointer devices (high-contrast `--c-tooltip-bg`/`--c-tooltip-fg`, positioned above dock buttons, clipped within viewport).
   - Buttons (RTL Right → Left):
     - Group 1 (Document): `سند جدید` (`file-plus.svg`, `Ctrl+N`) | `باز کردن فایل` (`folder.svg`, `Ctrl+O`, accepts `.md,.markdown,.mkd,.mdown,.txt`) | `ذخیره / دانلود فایل` (`save.svg`, `Ctrl+S`, accent badge when dirty) | `اشتراک‌گذاری یا ذخیره با نام` (`save-as.svg`, `Ctrl+Shift+S` — on iOS/mobile calls `navigator.share({ files: [new File(...)] })` when supported, else prompts filename download / copies Markdown).
     - Divider
     - Group 2 (View & Search): `جست‌وجو` (`search.svg`, `Ctrl+F`) | `تمام‌عرض` (`wide.svg`, desktop) | `تغییر جهت متن` (`text-dir.svg`, toggles RTL/LTR alignment).
     - Divider
     - Group 3 (App): `تنظیمات` (`settings.svg`, `Ctrl+,`) | `ثابت نگه‌داشتن داک` (`pin.svg`, desktop; when unpinned in Read mode, collapses to the sleek `76×18px` bottom handle pill that reveals on hover/tap!).
3. **Find & Replace Bar (`Ctrl+F`):**
   - Port exact Persian normalization from `crates/rastnegar-core/src/editor.rs`:
     - Map `ي` / `ى` → `ی`, `ك` → `ک`, strip Arabic diacritics (`\u064b`–`\u065f`, `\u0670`), case-insensitive match, preserve original index ranges for `جایگزینی همه` (Replace All).
   - Live Persian-digit match count (`۳ مورد` / `موردی یافت نشد`).
4. **Settings Modal (`Ctrl+,`, exact parity with `settings.slint`):**
   - `رنگ صفحه`: `کاغذی | روشن | تیره`
   - `رنگ برنامه`: 7 swatches with tooltips and active ring (`آجری راست‌نگار` ... `بنفش شهری`)
   - `قلم نوشته`: `وزیر | شبنم | ساحل | صمیم | پرستو`
   - `اندازهٔ قلم`: `−` / `۱۷ px` / `+` (`13`–`28px`)
   - Live Persian Typography Preview Card: `چشم‌ها را باید شست، جور دیگر باید دید.\nیک صفحه، ۱۲۳ واژه و کمی آرامش.`
   - `نمای پیش‌فرض هنگام باز کردن`: `مطالعه | ویرایش | دوگانه`
   - Transparent native-only row (non-intrusive):
     `ذخیرهٔ خودکار درجا روی فایل و آیکون پیش‌فرض .md` — subtle note `مخصوص نسخهٔ نصبی بومی` + quiet link `دریافت ←` (`../#download`).
   - Persists ONLY these UI preferences in `localStorage` key `rastnegar_prefs_v1` (zero file history!).
5. **Pure-JS Safe Markdown Renderer (`web/app/markdown.js`):**
   - Mirrors `crates/rastnegar-core/src/markdown.rs` output:
     - Extracts leading `# H1` into dedicated editorial paper header (`<h1>` with bottom hairline), not duplicated in body.
     - Supports `##`–`######`, paragraphs, `**bold**`, `*italic*`, `~~strike~~`, `` `inline code` ``, `[links](url)` (safe schemes only, `target="_blank" rel="noopener noreferrer"`), `> blockquotes` (`--c-quote` background + `--c-accent` right border in RTL / left border in LTR), fenced code blocks (` ```lang ... ``` `, always `dir="ltr"`), bullet & ordered lists, **interactive task checkboxes** (`- [x]` / `- [ ]` — clicking toggles the corresponding line in the editor text!), GFM tables (responsive horizontal scroll wrapper + wrapped cells so long rows never clip!), horizontal rules (`---`), and footnotes (`[^id]` inline superscript `[۱]` + bottom footnotes list).
   - Live stats helper: word count, line count, reading time (`Math.max(1, Math.ceil(words / 200))`), formatted with Persian digits (`۰-۹`).
6. **Drag & Drop + Unsaved Warning + Keyboard Shortcuts:**
   - Dragging any `.md`/`.txt` file onto the window opens it directly (with subtle visual drop overlay).
   - Keyboard shortcuts: `Ctrl/Cmd+N`, `Ctrl/Cmd+O`, `Ctrl/Cmd+S`, `Ctrl/Cmd+Shift+S`, `Ctrl/Cmd+F`, `Ctrl/Cmd+1/2/3`, `Ctrl/Cmd+,`, `Esc`.
   - Default Welcome Document on fresh visit: concise, warm Persian Markdown showcase demonstrating headings, bold/italic, quote, checklist, code block, table, and footnote so visitors see RastNegar alive immediately.
7. **Calm Bottom Status Bar:**
   - RTL Right: `... واژه · ... خط · ... دقیقه مطالعه`
   - RTL Left: `UTF-8` + quiet link `نسخهٔ نصبی` (`../#download`, or on iOS Safari non-standalone: subtle `راهنمای نصب روی آیفون` sheet trigger explaining Share → Add to Home Screen).
8. **iOS PWA & Offline Support:**
   - `web/app/manifest.webmanifest`: `name: "راست‌نگار"`, `short_name: "راست‌نگار"`, `start_url: "./"`, `scope: "../"`, `display: "standalone"`, `dir: "rtl"`, `lang: "fa"`, `theme_color: "#faf9f5"`, `background_color: "#faf9f5"`, icons pointing to `../assets/branding/app-icon-512.png`.
   - Apple meta tags in `web/app/index.html`: `apple-mobile-web-app-capable="yes"`, `apple-mobile-web-app-status-bar-style="default"`, `apple-mobile-web-app-title="راست‌نگار"`, `apple-touch-icon` (`../assets/branding/app-icon-512.png`), plus dynamic `<meta name="theme-color">` updated when user changes theme (`warm` `#faf9f5` / `white` `#ffffff` / `dark` `#303033`).
   - `web/sw.js`: Cache-first for fonts/icons/images, stale-while-revalidate for HTML/CSS/JS, versioned cache name (`rastnegar-web-v1`), cleans old caches on activate.

---

## 7. File Tree & GitHub Pages Deployment Architecture

```text
web/
├── index.html                  # Landing Page (/)
├── landing.css                 # Landing Page styles
├── landing.js                  # OS detection, live hero mini-editor, theme/palette controls
├── sw.js                       # Offline PWA Service Worker
├── assemble.ps1                # Local Windows builder: web/ + assets/{fonts,icons,branding} -> _site/
├── assemble.sh                 # POSIX / CI builder: web/ + assets/{fonts,icons,branding} -> _site/
├── shared/
│   └── tokens.css              # Exact theme.slint tokens (3 themes x 7 palettes) + 5 Persian @font-face
└── app/
    ├── index.html              # Full-UI Web App (/app/)
    ├── app.css                 # Desktop + Mobile/iOS responsive workspace, dock, modal, paper styles
    ├── markdown.js             # Zero-dep safe Persian Markdown parser, normalizer, stats, snippets
    ├── app.js                  # Workspace controller, file open/download/share, prefs, shortcuts
    └── manifest.webmanifest    # iOS/Android PWA manifest

.github/workflows/pages.yml     # Automated GitHub Pages deploy on push to main (web/**, assets/**) + manual dispatch
.gitignore                      # Add `_site/`
```

### GitHub Pages Workflow (`.github/workflows/pages.yml`)
- Triggers: `push` on `branches: [main]` with `paths: ['web/**', 'assets/**', '.github/workflows/pages.yml']`, plus `workflow_dispatch`.
- Permissions: `contents: read`, `pages: write`, `id-token: write`.
- Concurrency group: `"pages"` (`cancel-in-progress: false`).
- Steps:
  1. `actions/checkout@v4`
  2. `actions/configure-pages@v5`
  3. `sh web/assemble.sh` (creates `_site/` with `web/*` + `assets/{fonts,icons,branding}` + `.nojekyll`)
  4. `actions/upload-pages-artifact@v3` (`path: _site`)
  5. `actions/deploy-pages@v4`

---

## 8. Verification Plan (For the Implementation Session)

1. Run `web/assemble.ps1` and verify `_site/` contains `index.html`, `app/index.html`, `sw.js`, `.nojekyll`, and `assets/{fonts,icons,branding}` with zero broken relative paths.
2. Serve `_site/` via a local HTTP server (e.g., `python -m http.server`) and run automated + visual browser verification across:
   - **Landing Page (`/`):**
     - Desktop (`1440×900`): opening viewport (hero + interactive stage above the fold, single-line header, zero `< 13px` text) AND scrolled full-page sections (pillars, benchmarks, native vs web table, 5-platform downloads, footer).
     - Mobile (`390×844`): zero horizontal overflow, legible RTL layout, clean iOS guidance.
     - Verify live hero theme (`warm`/`white`/`dark`) + 7 palette switching and live mini-editor preview.
   - **Web App (`/app/`):**
     - Desktop (`1440×900`): Split View (Reading RIGHT, Editor LEFT), centered mode tabs, Floating Bottom Dock hover tooltips + pin/unpin collapse, sticky formatting strip, Find & Replace with `ي`/`ك` normalization, Settings Modal (3 themes × 7 palettes × 5 fonts + live preview), checkbox toggle, file open/download, zero console errors.
     - Mobile (`390×844`, simulating iOS Safari viewport): clean `مطالعه | ویرایش` toggle, comfortable touch targets, no horizontal overflow, dock fits cleanly, `manifest.webmanifest` and `sw.js` valid.
3. Verify `cargo clippy --workspace --all-targets -- -D warnings` and `cargo test --workspace` still pass completely untouched.
4. Check `git status` confirms `_site/` is gitignored and zero duplicate font/icon binaries were committed inside `web/`.
