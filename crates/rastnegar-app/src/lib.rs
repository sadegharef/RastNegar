use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::Duration;

use rastnegar_core::document::{
    check_external_modification, read_document_from_path, write_document_to_path, LineEnding,
};
use rastnegar_core::editor::{find_matches, insert_markdown_snippet, replace_all};
use rastnegar_core::markdown::{
    count_lines, count_words, parse_markdown, to_persian_digits, BlockKind, MarkdownBlock,
};
use rastnegar_core::prefs::{load_prefs, save_prefs, Prefs};
use slint::{
    CloseRequestResponse, ComponentHandle, Model, ModelRc, SharedString, StyledText, Timer,
    TimerMode, VecModel,
};

slint::include_modules!();

const FNV_OFFSET_BASIS: u64 = 0xcbf29ce484222325;
const FNV_PRIME: u64 = 0x100000001b3;

#[inline]
fn fnv1a_update(mut hash: u64, bytes: &[u8]) -> u64 {
    for &b in bytes {
        hash ^= b as u64;
        hash = hash.wrapping_mul(FNV_PRIME);
    }
    hash
}

#[inline]
fn content_fingerprint(text: &str) -> (u64, usize) {
    (fnv1a_update(FNV_OFFSET_BASIS, text.as_bytes()), text.len())
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct BlockKey {
    kind: BlockKind,
    hash: u64,
    raw_len: usize,
    cells_len: usize,
}

impl BlockKey {
    fn from_block(block: &MarkdownBlock) -> Self {
        let mut h = FNV_OFFSET_BASIS;
        h = fnv1a_update(h, block.kind.as_str().as_bytes());
        h = fnv1a_update(h, &[0xff]);
        h = fnv1a_update(h, block.raw_markdown.as_bytes());
        h = fnv1a_update(h, &[0xff]);
        h = fnv1a_update(h, block.meta.as_bytes());
        h = fnv1a_update(h, &[0xff]);
        for cell in &block.cells {
            h = fnv1a_update(h, &(cell.len() as u32).to_le_bytes());
            h = fnv1a_update(h, cell.as_bytes());
        }
        Self {
            kind: block.kind.clone(),
            hash: h,
            raw_len: block.raw_markdown.len(),
            cells_len: block.cells.len(),
        }
    }
}

fn build_styled_text(block: &MarkdownBlock) -> StyledText {
    match block.kind {
        BlockKind::Rule | BlockKind::CodeBlock | BlockKind::TableHeader | BlockKind::TableRow => {
            StyledText::default()
        }
        _ => {
            let has_inline_md = block.raw_markdown != block.text
                || block
                    .raw_markdown
                    .contains(['*', '`', '~', '[', '\\', '_']);
            if !has_inline_md {
                StyledText::from_plain_text(&block.text)
            } else {
                StyledText::from_markdown(&block.raw_markdown)
                    .unwrap_or_else(|_| StyledText::from_plain_text(&block.text))
            }
        }
    }
}

fn to_md_block(block: MarkdownBlock) -> MdBlock {
    let styled = build_styled_text(&block);
    let cells: Vec<SharedString> = block.cells.into_iter().map(SharedString::from).collect();
    MdBlock {
        kind: SharedString::from(block.kind.as_str()),
        text: SharedString::from(block.text),
        styled,
        meta: SharedString::from(block.meta),
        cells: ModelRc::new(VecModel::from(cells)),
    }
}

pub trait PlatformFileHost: 'static {
    fn pick_open_file(&self) -> Option<PathBuf>;
    fn pick_save_file(&self, suggested_name: &str) -> Option<PathBuf>;
    fn prefs_file_path(&self) -> Option<PathBuf>;
    fn confirm_discard(&self, file_name: &str) -> bool;
}

struct AppModel {
    host: Box<dyn PlatformFileHost>,
    current_path: Option<PathBuf>,
    display_name: String,
    content: String,
    saved_hash: u64,
    saved_len: usize,
    line_ending: LineEnding,
    last_modified_ms: Option<u64>,
    dirty: bool,
    prefs: Prefs,
    blocks_model: Rc<VecModel<MdBlock>>,
    block_keys: Vec<BlockKey>,
    preview_stale: bool,
    last_title: Option<String>,
    last_word_count: usize,
    last_line_count: usize,
    parse_timer: Timer,
    save_timer: Timer,
}

impl AppModel {
    fn new(host: Box<dyn PlatformFileHost>) -> Self {
        let prefs = host
            .prefs_file_path()
            .map(|p| load_prefs(&p))
            .unwrap_or_default();
        let (saved_hash, saved_len) = content_fingerprint("");
        Self {
            host,
            current_path: None,
            display_name: "بدون نام.md".to_string(),
            content: String::new(),
            saved_hash,
            saved_len,
            line_ending: LineEnding::Lf,
            last_modified_ms: None,
            dirty: false,
            prefs,
            blocks_model: Rc::new(VecModel::default()),
            block_keys: Vec::new(),
            preview_stale: false,
            last_title: None,
            last_word_count: usize::MAX,
            last_line_count: usize::MAX,
            parse_timer: Timer::default(),
            save_timer: Timer::default(),
        }
    }

    #[inline]
    fn mark_saved_fingerprint(&mut self) {
        let (hash, len) = content_fingerprint(&self.content);
        self.saved_hash = hash;
        self.saved_len = len;
        self.dirty = false;
    }

    #[inline]
    fn recompute_dirty(&mut self) {
        let (hash, len) = content_fingerprint(&self.content);
        self.dirty = len != self.saved_len || hash != self.saved_hash;
    }

    fn persist_prefs(&self) {
        if let Some(path) = self.host.prefs_file_path() {
            let _ = save_prefs(&path, &self.prefs);
        }
    }

    fn update_prefs(&mut self, ui: &MainWindow, mutate: impl FnOnce(&mut Prefs)) {
        mutate(&mut self.prefs);
        self.prefs = self.prefs.clone().sanitized();
        self.apply_prefs_to_ui(ui);
        self.persist_prefs();
    }

    fn sync_header(&self, ui: &MainWindow) {
        let dot = if self.dirty { "● " } else { "" };
        ui.set_file_name(SharedString::from(self.display_name.as_str()));
        ui.set_window_title(SharedString::from(format!(
            "{dot}{} — راست‌نگار",
            self.display_name
        )));
        ui.set_is_dirty(self.dirty);
        ui.set_encoding_label(SharedString::from(match self.line_ending {
            LineEnding::Lf => "UTF-8 · LF",
            LineEnding::CrLf => "UTF-8 · CRLF",
        }));
        if self.dirty {
            ui.set_save_status(SharedString::from("ذخیره نشده"));
            ui.set_save_status_kind(SharedString::from("dirty"));
        } else if self.current_path.is_some() {
            ui.set_save_status(SharedString::from("ذخیره شده"));
            ui.set_save_status_kind(SharedString::from("saved"));
        } else {
            ui.set_save_status(SharedString::from("سند جدید"));
            ui.set_save_status_kind(SharedString::from("idle"));
        }
    }

    fn apply_prefs_to_ui(&self, ui: &MainWindow) {
        ui.set_theme_name(SharedString::from(self.prefs.theme.as_str()));
        ui.set_palette_name(SharedString::from(self.prefs.palette.as_str()));
        ui.set_read_font(SharedString::from(self.prefs.font.as_str()));
        ui.set_font_size_px(self.prefs.font_size as i32);
        ui.set_wide_reading(self.prefs.wide_reading);
        ui.set_sync_scroll(self.prefs.sync_scroll);
        ui.set_auto_save(self.prefs.auto_save);
        ui.set_rtl_align(self.prefs.rtl_align);
        ui.set_dock_pinned(self.prefs.dock_pinned);
        ui.set_default_mode(SharedString::from(self.prefs.default_mode.as_str()));
    }

    fn set_stats(&mut self, ui: &MainWindow, word_count: usize, line_count: usize) {
        if word_count != self.last_word_count {
            self.last_word_count = word_count;
            let reading_minutes = word_count.div_ceil(180).max(1);
            ui.set_stats_words(SharedString::from(format!(
                "{} واژه",
                to_persian_digits(word_count)
            )));
            ui.set_stats_reading(SharedString::from(format!(
                "{} دقیقه مطالعه",
                to_persian_digits(reading_minutes)
            )));
        }
        if line_count != self.last_line_count {
            self.last_line_count = line_count;
            ui.set_stats_lines(SharedString::from(format!(
                "{} خط",
                to_persian_digits(line_count)
            )));
        }
    }

    fn clear_blocks(&mut self) {
        while self.blocks_model.row_count() > 0 {
            self.blocks_model.remove(self.blocks_model.row_count() - 1);
        }
        self.block_keys.clear();
    }

    fn refresh_preview(&mut self, ui: &MainWindow) {
        if ui.get_view_mode() == "edit" {
            self.preview_stale = true;
            let wc = count_words(&self.content);
            let lc = count_lines(&self.content);
            self.set_stats(ui, wc, lc);
            return;
        }

        self.preview_stale = false;
        let parsed = parse_markdown(&self.content);

        if parsed.title != self.last_title {
            self.last_title = parsed.title.clone();
            ui.set_paper_title(SharedString::from(parsed.title.unwrap_or_default()));
        }

        let new_len = parsed.blocks.len();
        let old_len = self.block_keys.len();

        for (i, block) in parsed.blocks.into_iter().enumerate() {
            let key = BlockKey::from_block(&block);
            if i < old_len && self.block_keys[i] == key {
                continue;
            }
            let md_block = to_md_block(block);
            if i < old_len {
                self.blocks_model.set_row_data(i, md_block);
                self.block_keys[i] = key;
            } else {
                self.blocks_model.push(md_block);
                self.block_keys.push(key);
            }
        }

        while self.block_keys.len() > new_len {
            let last = self.block_keys.len() - 1;
            self.blocks_model.remove(last);
            self.block_keys.pop();
        }

        self.set_stats(ui, parsed.word_count, parsed.line_count);
    }

    fn update_find_count(&self, ui: &MainWindow, query: &str) {
        if query.is_empty() {
            ui.set_find_count(SharedString::from(""));
            return;
        }
        let hits = find_matches(&self.content, query);
        if hits.is_empty() {
            ui.set_find_count(SharedString::from("پیدا نشد"));
        } else {
            ui.set_find_count(SharedString::from(format!(
                "{} مورد",
                to_persian_digits(hits.len())
            )));
        }
    }

    fn load_path(&mut self, ui: &MainWindow, path: &Path) {
        match read_document_from_path(path) {
            Ok(doc) => {
                self.current_path = Some(path.to_path_buf());
                self.display_name = path
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "سند.md".to_string());
                self.content = doc.content;
                self.mark_saved_fingerprint();
                self.line_ending = doc.line_ending;
                self.last_modified_ms = doc.modified_ms;
                ui.set_editor_text(SharedString::from(self.content.as_str()));
                ui.set_banner_text(SharedString::from(""));
                ui.set_banner_is_error(false);
                ui.invoke_reset_scroll_positions();
                if ui.get_view_mode() == "edit" {
                    // Release old document's rendered block tree immediately.
                    self.clear_blocks();
                }
                self.sync_header(ui);
                self.refresh_preview(ui);
            }
            Err(err) => {
                ui.set_banner_text(SharedString::from(err.to_string()));
                ui.set_banner_is_error(true);
            }
        }
    }

    fn save_to_path(&mut self, ui: &MainWindow, path: &Path) -> bool {
        match write_document_to_path(path, &self.content, self.line_ending) {
            Ok(new_ms) => {
                self.current_path = Some(path.to_path_buf());
                if let Some(name) = path.file_name().map(|n| n.to_string_lossy().to_string()) {
                    if !name.is_empty() {
                        self.display_name = name;
                    }
                }
                self.mark_saved_fingerprint();
                self.last_modified_ms = Some(new_ms);
                ui.set_banner_text(SharedString::from(""));
                ui.set_banner_is_error(false);
                self.sync_header(ui);
                true
            }
            Err(err) => {
                ui.set_save_status(SharedString::from("خطا در ذخیره"));
                ui.set_save_status_kind(SharedString::from("error"));
                ui.set_banner_text(SharedString::from(err.to_string()));
                ui.set_banner_is_error(true);
                false
            }
        }
    }

    fn save_in_place_or_prompt(&mut self, ui: &MainWindow, prompt_if_untitled: bool) -> bool {
        if let Some(path) = self.current_path.clone() {
            return self.save_to_path(ui, &path);
        }
        if prompt_if_untitled {
            if let Some(path) = self.host.pick_save_file(&self.display_name) {
                return self.save_to_path(ui, &path);
            }
        }
        false
    }

    fn can_discard_or_flush(&mut self, ui: &MainWindow) -> bool {
        if !self.dirty {
            return true;
        }
        if self.prefs.auto_save && self.current_path.is_some() && self.save_in_place_or_prompt(ui, false) {
            return true;
        }
        self.host.confirm_discard(&self.display_name)
    }

    fn reset_new(&mut self, ui: &MainWindow) {
        self.current_path = None;
        self.display_name = "بدون نام.md".to_string();
        self.content.clear();
        self.mark_saved_fingerprint();
        self.line_ending = LineEnding::Lf;
        self.last_modified_ms = None;
        ui.set_editor_text(SharedString::from(""));
        ui.set_banner_text(SharedString::from(""));
        ui.set_banner_is_error(false);
        ui.set_view_mode(SharedString::from(self.prefs.default_mode.as_str()));
        ui.invoke_reset_scroll_positions();
        self.clear_blocks();
        self.sync_header(ui);
        self.refresh_preview(ui);
    }
}

pub fn run_app(host: Box<dyn PlatformFileHost>, initial_file: Option<PathBuf>) {
    let ui = MainWindow::new().expect("Failed to initialize RastNegar window");
    let model = Rc::new(RefCell::new(AppModel::new(host)));

    {
        let mut m = model.borrow_mut();
        ui.set_blocks(ModelRc::from(m.blocks_model.clone()));
        m.apply_prefs_to_ui(&ui);
        ui.set_view_mode(SharedString::from(m.prefs.default_mode.as_str()));
        if let Some(path) = initial_file.filter(|p| p.is_file()) {
            m.load_path(&ui, &path);
        } else {
            m.sync_header(&ui);
            m.refresh_preview(&ui);
        }
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_edited(move |text| {
            let Some(ui) = ui_weak.upgrade() else { return };
            let mut m = model.borrow_mut();
            m.content = text.to_string();
            m.preview_stale = true;
            m.recompute_dirty();
            m.sync_header(&ui);

            let q = ui.get_find_query().to_string();
            if !q.is_empty() {
                m.update_find_count(&ui, &q);
            }

            let m_parse = Rc::clone(&model);
            let ui_parse = ui.as_weak();
            m.parse_timer.start(
                TimerMode::SingleShot,
                Duration::from_millis(60),
                move || {
                    if let Some(ui) = ui_parse.upgrade() {
                        m_parse.borrow_mut().refresh_preview(&ui);
                    }
                },
            );

            if m.prefs.auto_save && m.current_path.is_some() {
                let m_save = Rc::clone(&model);
                let ui_save = ui.as_weak();
                m.save_timer.start(
                    TimerMode::SingleShot,
                    Duration::from_millis(450),
                    move || {
                        if let Some(ui) = ui_save.upgrade() {
                            let mut m = m_save.borrow_mut();
                            if m.dirty && m.prefs.auto_save && m.current_path.is_some() {
                                m.save_in_place_or_prompt(&ui, false);
                            }
                        }
                    },
                );
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_new_doc(move || {
            let Some(ui) = ui_weak.upgrade() else { return };
            let mut m = model.borrow_mut();
            if m.can_discard_or_flush(&ui) {
                m.reset_new(&ui);
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_open_doc(move || {
            let Some(ui) = ui_weak.upgrade() else { return };
            let mut m = model.borrow_mut();
            if !m.can_discard_or_flush(&ui) {
                return;
            }
            if let Some(path) = m.host.pick_open_file() {
                m.load_path(&ui, &path);
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_save_doc(move || {
            let Some(ui) = ui_weak.upgrade() else { return };
            model.borrow_mut().save_in_place_or_prompt(&ui, true);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_save_as_doc(move || {
            let Some(ui) = ui_weak.upgrade() else { return };
            let mut m = model.borrow_mut();
            let suggested = m.display_name.clone();
            if let Some(path) = m.host.pick_save_file(&suggested) {
                m.save_to_path(&ui, &path);
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_reload_doc(move || {
            let Some(ui) = ui_weak.upgrade() else { return };
            let mut m = model.borrow_mut();
            if let Some(path) = m.current_path.clone() {
                m.load_path(&ui, &path);
            }
        });
    }

    {
        let ui_weak = ui.as_weak();
        ui.on_dismiss_banner(move || {
            if let Some(ui) = ui_weak.upgrade() {
                ui.set_banner_text(SharedString::from(""));
                ui.set_banner_is_error(false);
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_mode(move |mode| {
            let Some(ui) = ui_weak.upgrade() else { return };
            let needs_parse = mode != "edit" && model.borrow().preview_stale;
            ui.set_view_mode(mode);
            if needs_parse {
                model.borrow_mut().refresh_preview(&ui);
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_insert_snippet(move |kind| {
            let Some(ui) = ui_weak.upgrade() else { return };
            let mut m = model.borrow_mut();
            let next = insert_markdown_snippet(&m.content, kind.as_str());
            m.content = next;
            m.recompute_dirty();
            ui.set_editor_text(SharedString::from(m.content.as_str()));
            m.sync_header(&ui);
            m.refresh_preview(&ui);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_find_changed(move |query| {
            if let Some(ui) = ui_weak.upgrade() {
                model.borrow().update_find_count(&ui, query.as_str());
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_replace_all_clicked(move |query, replacement| {
            let Some(ui) = ui_weak.upgrade() else { return };
            let mut m = model.borrow_mut();
            let (updated, count) = replace_all(&m.content, query.as_str(), replacement.as_str());
            if count > 0 {
                m.content = updated;
                m.recompute_dirty();
                ui.set_editor_text(SharedString::from(m.content.as_str()));
                ui.set_find_count(SharedString::from(format!(
                    "{} جایگزین شد",
                    to_persian_digits(count)
                )));
                m.sync_header(&ui);
                m.refresh_preview(&ui);
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_theme(move |theme| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.theme = theme.to_string());
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_palette(move |palette| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.palette = palette.to_string());
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_font(move |font| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.font = font.to_string());
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_font_size(move |size| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.font_size = size.clamp(14, 26) as u8);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_wide_reading(move |enabled| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.wide_reading = enabled);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_sync_scroll(move |enabled| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.sync_scroll = enabled);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_auto_save(move |enabled| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.auto_save = enabled);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_rtl_align(move |enabled| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.rtl_align = enabled);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_dock_pinned(move |pinned| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.dock_pinned = pinned);
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.on_set_default_mode(move |mode| {
            let Some(ui) = ui_weak.upgrade() else { return };
            model
                .borrow_mut()
                .update_prefs(&ui, |p| p.default_mode = mode.to_string());
        });
    }

    ui.on_link_clicked(|_url| {
        // Links remain safely inert in offline Notepad mode unless opened intentionally.
    });

    let watch_timer = Timer::default();
    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        watch_timer.start(TimerMode::Repeated, Duration::from_millis(2500), move || {
            let Some(ui) = ui_weak.upgrade() else { return };
            let m = model.borrow();
            if m.dirty {
                return;
            }
            if let Some(path) = m.current_path.as_ref() {
                if check_external_modification(path, m.last_modified_ms) {
                    ui.set_banner_text(SharedString::from(
                        "این فایل بیرون از راست‌نگار تغییر کرده است.",
                    ));
                    ui.set_banner_is_error(false);
                }
            }
        });
    }

    {
        let model = Rc::clone(&model);
        let ui_weak = ui.as_weak();
        ui.window().on_close_requested(move || {
            let Some(ui) = ui_weak.upgrade() else {
                return CloseRequestResponse::HideWindow;
            };
            if model.borrow_mut().can_discard_or_flush(&ui) {
                CloseRequestResponse::HideWindow
            } else {
                CloseRequestResponse::KeepWindowShown
            }
        });
    }

    ui.run().expect("RastNegar event loop failed");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fingerprint_detects_edits_and_reverts() {
        let (h0, l0) = content_fingerprint("سلام دنیا");
        let (h1, l1) = content_fingerprint("سلام دنیا!");
        let (h2, l2) = content_fingerprint("سلام دنیا");
        assert_ne!((h0, l0), (h1, l1));
        assert_eq!((h0, l0), (h2, l2));
    }

    #[test]
    fn block_key_tracks_kind_raw_meta_and_cells() {
        let base = MarkdownBlock {
            kind: BlockKind::TableRow,
            text: "الف │ ب".into(),
            raw_markdown: "الف │ ب".into(),
            meta: String::new(),
            cells: vec!["الف".into(), "ب".into()],
        };
        let mut cell_changed = base.clone();
        cell_changed.cells = vec!["الفب".into(), String::new()];
        let mut meta_changed = base.clone();
        meta_changed.meta = "1".into();
        let mut kind_changed = base.clone();
        kind_changed.kind = BlockKind::TableHeader;

        let k_base = BlockKey::from_block(&base);
        assert_eq!(k_base, BlockKey::from_block(&base));
        assert_ne!(k_base, BlockKey::from_block(&cell_changed));
        assert_ne!(k_base, BlockKey::from_block(&meta_changed));
        assert_ne!(k_base, BlockKey::from_block(&kind_changed));
    }
}
