use std::collections::HashMap;

use pulldown_cmark::{CodeBlockKind, Event, HeadingLevel, Options, Parser, Tag, TagEnd};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BlockKind {
    H1,
    H2,
    H3,
    H4,
    Paragraph,
    Quote,
    CodeBlock,
    ListItem,
    TaskChecked,
    TaskUnchecked,
    Rule,
    TableHeader,
    TableRow,
    Footnote,
}

impl BlockKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            BlockKind::H1 => "h1",
            BlockKind::H2 => "h2",
            BlockKind::H3 => "h3",
            BlockKind::H4 => "h4",
            BlockKind::Paragraph => "p",
            BlockKind::Quote => "quote",
            BlockKind::CodeBlock => "code",
            BlockKind::ListItem => "list",
            BlockKind::TaskChecked => "task_checked",
            BlockKind::TaskUnchecked => "task_unchecked",
            BlockKind::Rule => "rule",
            BlockKind::TableHeader => "table_header",
            BlockKind::TableRow => "table_row",
            BlockKind::Footnote => "footnote",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MarkdownBlock {
    pub kind: BlockKind,
    pub text: String,
    /// Preserves inline Markdown (`**bold**`, `*italic*`, `` `code` ``, `~~strike~~`, `[links](url)`)
    /// so Slint's `StyledText::from_markdown` can render rich text natively.
    pub raw_markdown: String,
    pub meta: String,
    /// Individual column contents for `TableHeader` / `TableRow`.
    pub cells: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ParsedDocument {
    pub title: Option<String>,
    pub blocks: Vec<MarkdownBlock>,
    pub word_count: usize,
    pub line_count: usize,
    pub reading_minutes: usize,
}

pub fn to_persian_digits(n: usize) -> String {
    let digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    let mut out = String::new();
    for ch in n.to_string().chars() {
        if let Some(d) = ch.to_digit(10) {
            out.push(digits[d as usize]);
        } else {
            out.push(ch);
        }
    }
    out
}

pub fn count_lines(source: &str) -> usize {
    if source.is_empty() {
        return 1;
    }
    let bytes = source.as_bytes();
    let mut count = 1usize;
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'\r' => {
                count += 1;
                if i + 1 < bytes.len() && bytes[i + 1] == b'\n' {
                    i += 1;
                }
            }
            b'\n' => count += 1,
            _ => {}
        }
        i += 1;
    }
    count
}

/// Count Unicode words, keeping Persian ZWNJ (U+200C) inside a word.
pub fn count_words(source: &str) -> usize {
    let mut count = 0usize;
    let mut in_word = false;
    for ch in source.chars() {
        let is_word_char = ch.is_alphanumeric() || (in_word && ch == '\u{200c}');
        if is_word_char {
            if !in_word {
                count += 1;
                in_word = true;
            }
        } else {
            in_word = false;
        }
    }
    count
}

fn push_block(
    blocks: &mut Vec<MarkdownBlock>,
    kind: BlockKind,
    text: String,
    raw_markdown: String,
    meta: String,
    cells: Vec<String>,
) {
    let trimmed = if kind == BlockKind::CodeBlock {
        text.trim_end_matches('\n').to_string()
    } else {
        text.trim().to_string()
    };
    let trimmed_md = if kind == BlockKind::CodeBlock {
        trimmed.clone()
    } else {
        raw_markdown.trim().to_string()
    };
    if kind != BlockKind::Rule
        && !matches!(kind, BlockKind::TableHeader | BlockKind::TableRow)
        && trimmed.is_empty()
    {
        return;
    }
    if matches!(kind, BlockKind::TableHeader | BlockKind::TableRow) && cells.is_empty() {
        return;
    }
    blocks.push(MarkdownBlock {
        kind,
        text: trimmed,
        raw_markdown: trimmed_md,
        meta,
        cells,
    });
}

/// Parse Markdown into structured native blocks with inline rich-text Markdown preserved.
pub fn parse_markdown(source: &str) -> ParsedDocument {
    let options = Options::ENABLE_TABLES
        | Options::ENABLE_FOOTNOTES
        | Options::ENABLE_STRIKETHROUGH
        | Options::ENABLE_TASKLISTS;

    let mut blocks: Vec<MarkdownBlock> = Vec::new();
    let mut title: Option<String> = None;
    let mut saw_first_block = false;

    let mut active_kind: Option<BlockKind> = None;
    let mut active_text = String::new();
    let mut active_md = String::new();
    let mut active_meta = String::new();
    let mut active_is_first_block = false;
    let mut link_urls: Vec<String> = Vec::new();

    let mut list_stack: Vec<Option<u64>> = Vec::new();
    let mut quote_depth: usize = 0;

    let mut in_table_head = false;
    let mut table_cells: Vec<String> = Vec::new();
    let mut current_cell = String::new();
    let mut in_cell = false;

    let mut footnote_order: Vec<String> = Vec::new();
    let mut footnote_numbers: HashMap<String, usize> = HashMap::new();
    let mut footnote_defs: HashMap<String, (String, String)> = HashMap::new();
    let mut current_footnote_label: Option<String> = None;
    let mut current_footnote_text = String::new();
    let mut current_footnote_md = String::new();
    let mut fn_link_urls: Vec<String> = Vec::new();

    let mut in_code_block = false;

    let flush_active =
        |blocks: &mut Vec<MarkdownBlock>,
         title: &mut Option<String>,
         active_kind: &mut Option<BlockKind>,
         active_text: &mut String,
         active_md: &mut String,
         active_meta: &mut String,
         active_is_first_block: &mut bool| {
            if let Some(kind) = active_kind.take() {
                if kind == BlockKind::H1 && title.is_none() {
                    let t = active_text.trim().to_string();
                    if !t.is_empty() {
                        *title = Some(t);
                    }
                    // Omit the leading H1 from body blocks because the paper header displays it.
                    if *active_is_first_block {
                        active_text.clear();
                        active_md.clear();
                        active_meta.clear();
                        *active_is_first_block = false;
                        return;
                    }
                }
                push_block(
                    blocks,
                    kind,
                    std::mem::take(active_text),
                    std::mem::take(active_md),
                    std::mem::take(active_meta),
                    Vec::new(),
                );
                *active_is_first_block = false;
            } else {
                active_text.clear();
                active_md.clear();
                active_meta.clear();
                *active_is_first_block = false;
            }
        };

    for event in Parser::new_ext(source, options) {
        if let Some(label) = current_footnote_label.as_ref() {
            match event {
                Event::End(TagEnd::FootnoteDefinition) => {
                    footnote_defs.insert(
                        label.clone(),
                        (
                            std::mem::take(&mut current_footnote_text)
                                .trim()
                                .to_string(),
                            std::mem::take(&mut current_footnote_md).trim().to_string(),
                        ),
                    );
                    current_footnote_label = None;
                    fn_link_urls.clear();
                }
                Event::Start(Tag::Strong) => current_footnote_md.push_str("**"),
                Event::End(TagEnd::Strong) => current_footnote_md.push_str("**"),
                Event::Start(Tag::Emphasis) => current_footnote_md.push('*'),
                Event::End(TagEnd::Emphasis) => current_footnote_md.push('*'),
                Event::Start(Tag::Strikethrough) => current_footnote_md.push_str("~~"),
                Event::End(TagEnd::Strikethrough) => current_footnote_md.push_str("~~"),
                Event::Start(Tag::Link { dest_url, .. }) => {
                    current_footnote_md.push('[');
                    fn_link_urls.push(dest_url.into_string());
                }
                Event::End(TagEnd::Link) => {
                    if let Some(url) = fn_link_urls.pop() {
                        current_footnote_md.push_str("](");
                        current_footnote_md.push_str(&url);
                        current_footnote_md.push(')');
                    }
                }
                Event::Text(t) => {
                    current_footnote_text.push_str(&t);
                    current_footnote_md.push_str(&t);
                }
                Event::Code(t) => {
                    current_footnote_text.push_str(&t);
                    current_footnote_md.push('`');
                    current_footnote_md.push_str(&t);
                    current_footnote_md.push('`');
                }
                Event::SoftBreak | Event::HardBreak => {
                    current_footnote_text.push(' ');
                    current_footnote_md.push(' ');
                }
                _ => {}
            }
            continue;
        }

        if in_cell {
            match event {
                Event::End(TagEnd::TableCell) => {
                    table_cells.push(std::mem::take(&mut current_cell).trim().to_string());
                    in_cell = false;
                }
                Event::Text(t) | Event::Code(t) => current_cell.push_str(&t),
                Event::SoftBreak | Event::HardBreak => current_cell.push(' '),
                Event::FootnoteReference(label) => {
                    let num = if let Some(&n) = footnote_numbers.get(label.as_ref()) {
                        n
                    } else {
                        let n = footnote_order.len() + 1;
                        footnote_order.push(label.to_string());
                        footnote_numbers.insert(label.to_string(), n);
                        n
                    };
                    current_cell.push('[');
                    current_cell.push_str(&to_persian_digits(num));
                    current_cell.push(']');
                }
                _ => {}
            }
            continue;
        }

        match event {
            Event::Start(Tag::FootnoteDefinition(label)) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                current_footnote_label = Some(label.into_string());
                current_footnote_text.clear();
                current_footnote_md.clear();
            }
            Event::Start(Tag::Heading { level, .. }) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                active_is_first_block = !saw_first_block;
                saw_first_block = true;
                active_kind = Some(match level {
                    HeadingLevel::H1 => BlockKind::H1,
                    HeadingLevel::H2 => BlockKind::H2,
                    HeadingLevel::H3 => BlockKind::H3,
                    HeadingLevel::H4 | HeadingLevel::H5 | HeadingLevel::H6 => BlockKind::H4,
                });
            }
            Event::End(TagEnd::Heading(_)) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
            }
            Event::Start(Tag::BlockQuote(_)) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                saw_first_block = true;
                quote_depth += 1;
                active_kind = Some(BlockKind::Quote);
            }
            Event::End(TagEnd::BlockQuote(_)) => {
                quote_depth = quote_depth.saturating_sub(1);
                if quote_depth == 0 {
                    flush_active(
                        &mut blocks,
                        &mut title,
                        &mut active_kind,
                        &mut active_text,
                        &mut active_md,
                        &mut active_meta,
                        &mut active_is_first_block,
                    );
                }
            }
            Event::Start(Tag::CodeBlock(kind)) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                saw_first_block = true;
                in_code_block = true;
                active_kind = Some(BlockKind::CodeBlock);
                if let CodeBlockKind::Fenced(lang) = kind {
                    active_meta = lang.split_whitespace().next().unwrap_or("").to_string();
                }
            }
            Event::End(TagEnd::CodeBlock) => {
                in_code_block = false;
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
            }
            Event::Start(Tag::List(start)) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                saw_first_block = true;
                list_stack.push(start);
            }
            Event::End(TagEnd::List(_)) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                list_stack.pop();
            }
            Event::Start(Tag::Item) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                let marker = match list_stack.last_mut() {
                    Some(Some(num)) => {
                        let m = format!("{}.", to_persian_digits(*num as usize));
                        *num += 1;
                        m
                    }
                    _ => "•".to_string(),
                };
                active_kind = Some(BlockKind::ListItem);
                active_meta = marker;
            }
            Event::End(TagEnd::Item) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
            }
            Event::TaskListMarker(checked) => {
                active_kind = Some(if checked {
                    BlockKind::TaskChecked
                } else {
                    BlockKind::TaskUnchecked
                });
                active_meta = if checked {
                    "☑".to_string()
                } else {
                    "☐".to_string()
                };
            }
            Event::Start(Tag::Paragraph) => {
                if active_kind.is_none() {
                    saw_first_block = true;
                    active_kind = Some(if quote_depth > 0 {
                        BlockKind::Quote
                    } else {
                        BlockKind::Paragraph
                    });
                } else if !active_text.is_empty() && quote_depth > 0 {
                    active_text.push('\n');
                    active_md.push('\n');
                }
            }
            Event::End(TagEnd::Paragraph) => {
                if matches!(active_kind, Some(BlockKind::Paragraph)) && quote_depth == 0 {
                    flush_active(
                        &mut blocks,
                        &mut title,
                        &mut active_kind,
                        &mut active_text,
                        &mut active_md,
                        &mut active_meta,
                        &mut active_is_first_block,
                    );
                }
            }
            Event::Start(Tag::Table(_)) => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                saw_first_block = true;
            }
            Event::Start(Tag::TableHead) => {
                in_table_head = true;
                table_cells.clear();
            }
            Event::End(TagEnd::TableHead) => {
                if !table_cells.is_empty() {
                    let cells = std::mem::take(&mut table_cells);
                    let joined = cells.join("  │  ");
                    push_block(
                        &mut blocks,
                        BlockKind::TableHeader,
                        joined.clone(),
                        joined,
                        String::new(),
                        cells,
                    );
                }
                in_table_head = false;
            }
            Event::Start(Tag::TableRow) => {
                table_cells.clear();
            }
            Event::End(TagEnd::TableRow) => {
                if !table_cells.is_empty() && !in_table_head {
                    let cells = std::mem::take(&mut table_cells);
                    let joined = cells.join("  │  ");
                    push_block(
                        &mut blocks,
                        BlockKind::TableRow,
                        joined.clone(),
                        joined,
                        String::new(),
                        cells,
                    );
                }
            }
            Event::Start(Tag::TableCell) => {
                in_cell = true;
                current_cell.clear();
            }
            Event::Start(Tag::Strong) => {
                if !in_code_block {
                    active_md.push_str("**");
                }
            }
            Event::End(TagEnd::Strong) => {
                if !in_code_block {
                    active_md.push_str("**");
                }
            }
            Event::Start(Tag::Emphasis) => {
                if !in_code_block {
                    active_md.push('*');
                }
            }
            Event::End(TagEnd::Emphasis) => {
                if !in_code_block {
                    active_md.push('*');
                }
            }
            Event::Start(Tag::Strikethrough) => {
                if !in_code_block {
                    active_md.push_str("~~");
                }
            }
            Event::End(TagEnd::Strikethrough) => {
                if !in_code_block {
                    active_md.push_str("~~");
                }
            }
            Event::Start(Tag::Link { dest_url, .. }) => {
                if !in_code_block {
                    active_md.push('[');
                    link_urls.push(dest_url.into_string());
                }
            }
            Event::End(TagEnd::Link) => {
                if !in_code_block {
                    if let Some(url) = link_urls.pop() {
                        active_md.push_str("](");
                        active_md.push_str(&url);
                        active_md.push(')');
                    }
                }
            }
            Event::Rule => {
                flush_active(
                    &mut blocks,
                    &mut title,
                    &mut active_kind,
                    &mut active_text,
                    &mut active_md,
                    &mut active_meta,
                    &mut active_is_first_block,
                );
                saw_first_block = true;
                blocks.push(MarkdownBlock {
                    kind: BlockKind::Rule,
                    text: String::new(),
                    raw_markdown: String::new(),
                    meta: String::new(),
                    cells: Vec::new(),
                });
            }
            Event::Text(text) => {
                if active_kind.is_none() {
                    saw_first_block = true;
                    active_kind = Some(BlockKind::Paragraph);
                }
                active_text.push_str(&text);
                active_md.push_str(&text);
            }
            Event::Code(code) => {
                if active_kind.is_none() {
                    saw_first_block = true;
                    active_kind = Some(BlockKind::Paragraph);
                }
                active_text.push_str(&code);
                active_md.push('`');
                active_md.push_str(&code);
                active_md.push('`');
            }
            Event::SoftBreak => {
                if in_code_block {
                    active_text.push('\n');
                    active_md.push('\n');
                } else {
                    active_text.push(' ');
                    active_md.push(' ');
                }
            }
            Event::HardBreak => {
                active_text.push('\n');
                active_md.push('\n');
            }
            Event::FootnoteReference(label) => {
                let num = if let Some(&n) = footnote_numbers.get(label.as_ref()) {
                    n
                } else {
                    let n = footnote_order.len() + 1;
                    footnote_order.push(label.to_string());
                    footnote_numbers.insert(label.to_string(), n);
                    n
                };
                if active_kind.is_none() {
                    saw_first_block = true;
                    active_kind = Some(BlockKind::Paragraph);
                }
                let marker = format!("[{}]", to_persian_digits(num));
                active_text.push_str(&marker);
                active_md.push_str(&marker);
            }
            _ => {}
        }
    }

    flush_active(
        &mut blocks,
        &mut title,
        &mut active_kind,
        &mut active_text,
        &mut active_md,
        &mut active_meta,
        &mut active_is_first_block,
    );

    if !footnote_order.is_empty() {
        blocks.push(MarkdownBlock {
            kind: BlockKind::Rule,
            text: String::new(),
            raw_markdown: String::new(),
            meta: String::new(),
            cells: Vec::new(),
        });
        for label in footnote_order {
            if let Some((plain, md)) = footnote_defs.remove(&label) {
                if let Some(num) = footnote_numbers.get(&label) {
                    push_block(
                        &mut blocks,
                        BlockKind::Footnote,
                        plain,
                        md,
                        to_persian_digits(*num),
                        Vec::new(),
                    );
                }
            }
        }
    }

    let word_count = count_words(source);
    let line_count = count_lines(source);
    let reading_minutes = word_count.div_ceil(180).max(1);

    ParsedDocument {
        title,
        blocks,
        word_count,
        line_count,
        reading_minutes,
    }
}
