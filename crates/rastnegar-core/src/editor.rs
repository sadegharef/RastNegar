/// Normalize Persian/Arabic character variants and strip diacritics for intuitive search.
pub fn normalize_persian(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            'ي' | 'ى' => out.push('ی'),
            'ك' => out.push('ک'),
            '\u{064b}'..='\u{065f}' | '\u{0670}' => {}
            _ => {
                for lower in ch.to_lowercase() {
                    out.push(lower);
                }
            }
        }
    }
    out
}

/// Find byte ranges in `haystack` matching `query` with Persian normalization.
pub fn find_matches(haystack: &str, query: &str) -> Vec<(usize, usize)> {
    let needle = normalize_persian(query);
    if needle.is_empty() {
        return Vec::new();
    }

    // Build normalized string alongside original byte boundaries per normalized char.
    let mut norm = String::with_capacity(haystack.len());
    let mut char_starts: Vec<usize> = Vec::new();
    let mut char_ends: Vec<usize> = Vec::new();

    for (orig_idx, ch) in haystack.char_indices() {
        let orig_end = orig_idx + ch.len_utf8();
        match ch {
            'ي' | 'ى' => {
                norm.push('ی');
                char_starts.push(orig_idx);
                char_ends.push(orig_end);
            }
            'ك' => {
                norm.push('ک');
                char_starts.push(orig_idx);
                char_ends.push(orig_end);
            }
            '\u{064b}'..='\u{065f}' | '\u{0670}' => {}
            _ => {
                for lower in ch.to_lowercase() {
                    norm.push(lower);
                    char_starts.push(orig_idx);
                    char_ends.push(orig_end);
                }
            }
        }
    }

    let mut norm_byte_to_char: Vec<(usize, usize)> = Vec::with_capacity(char_starts.len());
    let mut cursor = 0usize;
    for (ci, nch) in norm.chars().enumerate() {
        norm_byte_to_char.push((cursor, ci));
        cursor += nch.len_utf8();
    }

    let mut matches = Vec::new();
    let mut search_from = 0usize;
    while let Some(rel) = norm[search_from..].find(&needle) {
        let start_b = search_from + rel;
        let end_b = start_b + needle.len();

        let start_ci = norm_byte_to_char
            .binary_search_by_key(&start_b, |&(b, _)| b)
            .ok()
            .map(|i| norm_byte_to_char[i].1);
        let end_ci = if end_b == cursor {
            Some(char_ends.len() - 1)
        } else {
            norm_byte_to_char
                .binary_search_by_key(&end_b, |&(b, _)| b)
                .ok()
                .map(|i| norm_byte_to_char[i].1 - 1)
        };

        if let (Some(sc), Some(ec)) = (start_ci, end_ci) {
            if sc <= ec && ec < char_ends.len() {
                matches.push((char_starts[sc], char_ends[ec]));
            }
        }
        search_from = end_b;
    }

    matches
}

/// Replace all Persian-normalized occurrences of `query` in `haystack`.
pub fn replace_all(haystack: &str, query: &str, replacement: &str) -> (String, usize) {
    let matches = find_matches(haystack, query);
    if matches.is_empty() {
        return (haystack.to_string(), 0);
    }
    let count = matches.len();
    let mut out = String::with_capacity(haystack.len());
    let mut last = 0usize;
    for (start, end) in matches {
        out.push_str(&haystack[last..start]);
        out.push_str(replacement);
        last = end;
    }
    out.push_str(&haystack[last..]);
    (out, count)
}

/// Append a clean Markdown snippet for the compact formatting bar.
pub fn insert_markdown_snippet(content: &str, snippet_kind: &str) -> String {
    let sep_block = if content.is_empty() || content.ends_with("\n\n") {
        ""
    } else if content.ends_with('\n') {
        "\n"
    } else {
        "\n\n"
    };

    let sep_inline = if content.is_empty() || content.ends_with([' ', '\n', '\t']) {
        ""
    } else {
        " "
    };

    match snippet_kind {
        "h1" => format!("{content}{sep_block}# عنوان"),
        "h2" => format!("{content}{sep_block}## زیرعنوان"),
        "bold" => format!("{content}{sep_inline}**متن ضخیم**"),
        "italic" => format!("{content}{sep_inline}*متن مورب*"),
        "quote" => format!("{content}{sep_block}> نقل‌قول"),
        "code" => format!("{content}{sep_block}```\nکد\n```"),
        "list" => format!("{content}{sep_block}- مورد اول\n- مورد دوم"),
        "task" => format!("{content}{sep_block}- [ ] کار اول\n- [ ] کار دوم"),
        "table" => {
            format!("{content}{sep_block}| ستون ۱ | ستون ۲ |\n| --- | --- |\n| داده | داده |")
        }
        "rule" => format!("{content}{sep_block}---\n"),
        _ => content.to_string(),
    }
}
