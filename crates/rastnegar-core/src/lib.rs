pub mod document;
pub mod editor;
pub mod markdown;
pub mod prefs;

#[cfg(test)]
mod tests {
    use std::thread;
    use std::time::Duration;

    use tempfile::tempdir;

    use crate::document::{
        check_external_modification, detect_line_ending, normalize_line_endings,
        read_document_from_path, write_document_to_path, LineEnding,
    };
    use crate::editor::{find_matches, insert_markdown_snippet, normalize_persian, replace_all};
    use crate::markdown::{count_lines, count_words, parse_markdown, BlockKind};
    use crate::prefs::{load_prefs, save_prefs, Prefs};

    #[test]
    fn parses_persian_markdown_with_inline_styles_and_grid_tables() {
        let src = "\
# هنرِ آهسته نوشتن

یک پاراگراف **ضخیم** و *مورب* با `کد` و [پیوند](https://example.com) و پاورقی[^تست].

> نقل‌قول آرام

```rust
fn main() {}
```

- مورد اول
- [x] انجام‌شده
- [ ] باقی‌مانده

---

| ستون ۱ | ستون ۲ |
| --- | --- |
| الف | ب |

[^تست]: توضیح **پاورقی** فارسی.
";
        let doc = parse_markdown(src);
        assert_eq!(doc.title.as_deref(), Some("هنرِ آهسته نوشتن"));
        // Leading H1 is extracted to paper header title, not duplicated in body blocks.
        assert!(!doc.blocks.iter().any(|b| b.kind == BlockKind::H1));

        let para = doc
            .blocks
            .iter()
            .find(|b| b.kind == BlockKind::Paragraph)
            .unwrap();
        assert!(para.raw_markdown.contains("**ضخیم**"));
        assert!(para.raw_markdown.contains("*مورب*"));
        assert!(para.raw_markdown.contains("`کد`"));
        assert!(para.raw_markdown.contains("[پیوند](https://example.com)"));
        assert!(para.raw_markdown.contains("[۱]"));

        assert!(doc
            .blocks
            .iter()
            .any(|b| b.kind == BlockKind::Quote && b.text.contains("نقل‌قول")));
        assert!(doc
            .blocks
            .iter()
            .any(|b| b.kind == BlockKind::CodeBlock && b.meta == "rust"));
        assert!(doc
            .blocks
            .iter()
            .any(|b| b.kind == BlockKind::TaskChecked));
        assert!(doc
            .blocks
            .iter()
            .any(|b| b.kind == BlockKind::TaskUnchecked));
        assert!(doc.blocks.iter().any(|b| b.kind == BlockKind::Rule));

        let th = doc
            .blocks
            .iter()
            .find(|b| b.kind == BlockKind::TableHeader)
            .unwrap();
        assert_eq!(th.cells, vec!["ستون ۱", "ستون ۲"]);

        let tr = doc
            .blocks
            .iter()
            .find(|b| b.kind == BlockKind::TableRow)
            .unwrap();
        assert_eq!(tr.cells, vec!["الف", "ب"]);

        let fn_block = doc
            .blocks
            .iter()
            .find(|b| b.kind == BlockKind::Footnote)
            .unwrap();
        assert_eq!(fn_block.meta, "۱");
        assert!(fn_block.raw_markdown.contains("**پاورقی**"));
    }

    #[test]
    fn counts_persian_words_with_zwnj_and_lines() {
        let src = "می‌خواهم کتاب‌های جدید را بخوانم.\nخط دوم";
        assert_eq!(count_words(src), 7);
        assert_eq!(count_lines(src), 2);
        assert_eq!(count_lines("یک خط\r\nدو خط\r\n"), 3);
    }

    #[test]
    fn finds_and_replaces_persian_variants() {
        assert_eq!(normalize_persian("كتاب عربي"), normalize_persian("کتاب عربی"));
        let text = "این كتاب اول و کتاب دوم است.";
        let hits = find_matches(text, "کتاب");
        assert_eq!(hits.len(), 2);
        assert_eq!(&text[hits[0].0..hits[0].1], "كتاب");
        assert_eq!(&text[hits[1].0..hits[1].1], "کتاب");

        let (replaced, count) = replace_all(text, "کتاب", "دفتر");
        assert_eq!(count, 2);
        assert_eq!(replaced, "این دفتر اول و دفتر دوم است.");
    }

    #[test]
    fn inserts_markdown_snippets_cleanly() {
        let out = insert_markdown_snippet("سلام", "h2");
        assert_eq!(out, "سلام\n\n## زیرعنوان");
        let inline = insert_markdown_snippet("سلام", "bold");
        assert_eq!(inline, "سلام **متن ضخیم**");
    }

    #[test]
    fn preserves_crlf_and_strips_bom_on_round_trip() {
        let dir = tempdir().unwrap();
        let file_path = dir.path().join("note.md");
        std::fs::write(&file_path, "\u{feff}# سلام\r\nخط دوم\r\n").unwrap();

        let doc = read_document_from_path(&file_path).unwrap();
        assert_eq!(doc.line_ending, LineEnding::CrLf);
        assert_eq!(doc.content, "# سلام\nخط دوم\n");

        let new_ms =
            write_document_to_path(&file_path, "# سلام\nخط سوم\n", doc.line_ending).unwrap();
        assert!(new_ms > 0);
        let raw_after = std::fs::read_to_string(&file_path).unwrap();
        assert_eq!(raw_after, "# سلام\r\nخط سوم\r\n");
    }

    #[test]
    fn detects_line_endings_and_external_modification() {
        assert_eq!(detect_line_ending("a\nb\nc"), LineEnding::Lf);
        assert_eq!(detect_line_ending("a\r\nb\r\nc"), LineEnding::CrLf);
        assert_eq!(normalize_line_endings("a\r\nb\rc", LineEnding::Lf), "a\nb\nc");
        assert_eq!(
            normalize_line_endings("a\nb\r\nc\rd", LineEnding::CrLf),
            "a\r\nb\r\nc\r\nd"
        );
        assert_eq!(normalize_line_endings("", LineEnding::CrLf), "");

        let dir = tempdir().unwrap();
        let file_path = dir.path().join("watch.md");
        std::fs::write(&file_path, "v1").unwrap();
        let doc = read_document_from_path(&file_path).unwrap();
        assert!(!check_external_modification(&file_path, doc.modified_ms));

        thread::sleep(Duration::from_millis(50));
        std::fs::write(&file_path, "v2 changed outside").unwrap();
        assert!(check_external_modification(&file_path, doc.modified_ms));
    }

    #[test]
    fn prefs_round_trip_clamps_and_contains_no_history() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("prefs.json");
        let bad = Prefs {
            theme: "unknown".into(),
            palette: "neon".into(),
            font: "ComicSans".into(),
            font_size: 99,
            wide_reading: true,
            sync_scroll: false,
            auto_save: false,
            rtl_align: false,
            dock_pinned: false,
            default_mode: "bogus".into(),
        };
        save_prefs(&path, &bad).unwrap();
        let loaded = load_prefs(&path);
        assert_eq!(loaded.theme, "warm");
        assert_eq!(loaded.palette, "default");
        assert_eq!(loaded.font, "Vazirmatn");
        assert_eq!(loaded.font_size, 26);
        assert_eq!(loaded.default_mode, "split");
        assert!(loaded.wide_reading);
        assert!(!loaded.sync_scroll);
        assert!(!loaded.auto_save);
        assert!(!loaded.rtl_align);
        assert!(!loaded.dock_pinned);

        let raw = std::fs::read_to_string(&path).unwrap();
        assert!(!raw.contains("history"));
        assert!(!raw.contains("recent"));
        assert!(!raw.contains("docs"));
        assert!(!raw.contains("path"));
    }

    #[test]
    fn prefs_defaults_sync_scroll_when_missing_in_legacy_json() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("prefs.json");
        std::fs::write(&path, r#"{"theme":"warm","font":"Vazirmatn","font_size":17}"#).unwrap();
        let loaded = load_prefs(&path);
        assert!(loaded.sync_scroll);
    }
}
