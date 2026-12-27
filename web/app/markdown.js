/**
 * RastNegar — Pure-JS Safe Persian Markdown Parser & Editor Utilities
 * Mirrors crates/rastnegar-core/src/markdown.rs and editor.rs
 * Zero dependencies, strict XSS escaping, safe URL schemes only.
 */

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function toPersianDigits(n) {
  return String(n).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function countLines(source) {
  if (!source) return 1;
  let count = 1;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "\r") {
      count += 1;
      if (i + 1 < source.length && source[i + 1] === "\n") {
        i += 1;
      }
    } else if (ch === "\n") {
      count += 1;
    }
  }
  return count;
}

const WORD_CHAR_RE = /[\p{L}\p{N}]/u;

export function countWords(source) {
  if (!source) return 0;
  let count = 0;
  let inWord = false;
  for (const ch of source) {
    const isWordChar = WORD_CHAR_RE.test(ch) || (inWord && ch === "\u200c");
    if (isWordChar) {
      if (!inWord) {
        count += 1;
        inWord = true;
      }
    } else {
      inWord = false;
    }
  }
  return count;
}

export function computeStats(source) {
  const wordCount = countWords(source);
  const lineCount = countLines(source);
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 200));
  return {
    wordCount,
    lineCount,
    readingMinutes,
    wordsLabel: `${toPersianDigits(wordCount)} واژه`,
    linesLabel: `${toPersianDigits(lineCount)} خط`,
    readingLabel: `${toPersianDigits(readingMinutes)} دقیقه مطالعه`,
  };
}

const DIACRITIC_RE = /[\u064b-\u065f\u0670]/u;

export function normalizePersian(input) {
  if (!input) return "";
  let out = "";
  for (const ch of input) {
    if (ch === "ي" || ch === "ى") {
      out += "ی";
    } else if (ch === "ك") {
      out += "ک";
    } else if (DIACRITIC_RE.test(ch)) {
      // Strip Arabic diacritics
    } else {
      out += ch.toLowerCase();
    }
  }
  return out;
}

/**
 * Find UTF-16 ranges in `haystack` matching `query` with Persian normalization.
 */
export function findMatches(haystack, query) {
  const needle = normalizePersian(query);
  if (!needle || !haystack) return [];

  let norm = "";
  const unitStarts = [];
  const unitEnds = [];

  let offset = 0;
  for (const ch of haystack) {
    const end = offset + ch.length;
    if (ch === "ي" || ch === "ى") {
      norm += "ی";
      unitStarts.push(offset);
      unitEnds.push(end);
    } else if (ch === "ك") {
      norm += "ک";
      unitStarts.push(offset);
      unitEnds.push(end);
    } else if (DIACRITIC_RE.test(ch)) {
      // Skip diacritics
    } else {
      const lowered = ch.toLowerCase();
      for (let k = 0; k < lowered.length; k += 1) {
        norm += lowered[k];
        unitStarts.push(offset);
        unitEnds.push(end);
      }
    }
    offset = end;
  }

  const matches = [];
  let searchFrom = 0;
  while (searchFrom <= norm.length - needle.length) {
    const idx = norm.indexOf(needle, searchFrom);
    if (idx === -1) break;
    const endIdx = idx + needle.length - 1;
    if (idx < unitStarts.length && endIdx < unitEnds.length) {
      matches.push({ start: unitStarts[idx], end: unitEnds[endIdx] });
    }
    searchFrom = idx + needle.length;
  }
  return matches;
}

export function replaceAllPersian(haystack, query, replacement) {
  const matches = findMatches(haystack, query);
  if (matches.length === 0) {
    return { text: haystack, count: 0 };
  }
  let out = "";
  let last = 0;
  for (const m of matches) {
    out += haystack.slice(last, m.start) + replacement;
    last = m.end;
  }
  out += haystack.slice(last);
  return { text: out, count: matches.length };
}

/**
 * Smart Markdown snippet insertion at cursor or wrapping selection.
 */
export function applySnippet(text, selStart, selEnd, kind) {
  const start = Math.max(0, Math.min(selStart ?? text.length, text.length));
  const end = Math.max(start, Math.min(selEnd ?? start, text.length));
  const before = text.slice(0, start);
  const selected = text.slice(start, end);
  const after = text.slice(end);

  const inlineWrap = (prefix, suffix, placeholder) => {
    const inner = selected || placeholder;
    const insert = `${prefix}${inner}${suffix}`;
    const nextText = before + insert + after;
    const innerStart = start + prefix.length;
    return {
      text: nextText,
      selStart: innerStart,
      selEnd: innerStart + inner.length,
    };
  };

  if (kind === "bold") return inlineWrap("**", "**", "متن ضخیم");
  if (kind === "italic") return inlineWrap("*", "*", "متن مورب");
  if (kind === "code") {
    if (selected.includes("\n")) {
      const prefix = "```\n";
      const suffix = "\n```";
      const sepBefore = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
      const sepAfter = !after || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
      const insert = `${sepBefore}${prefix}${selected}${suffix}${sepAfter}`;
      const cursor = before.length + sepBefore.length + prefix.length;
      return { text: before + insert + after, selStart: cursor, selEnd: cursor + selected.length };
    }
    if (selected) {
      return inlineWrap("`", "`", "کد");
    }
    const sepBefore = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    const sepAfter = !after || after.startsWith("\n") ? "" : "\n";
    const placeholder = "کد";
    const insert = `${sepBefore}\`\`\`\n${placeholder}\n\`\`\`${sepAfter}`;
    const cursor = before.length + sepBefore.length + 4;
    return { text: before + insert + after, selStart: cursor, selEnd: cursor + placeholder.length };
  }

  const sepBlock =
    !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail = after && !after.startsWith("\n") ? "\n\n" : "";

  const blocks = {
    h1: { content: `# ${selected || "عنوان"}`, selectOffset: 2, selectLen: (selected || "عنوان").length },
    h2: { content: `## ${selected || "زیرعنوان"}`, selectOffset: 3, selectLen: (selected || "زیرعنوان").length },
    quote: { content: `> ${selected || "نقل‌قول"}`, selectOffset: 2, selectLen: (selected || "نقل‌قول").length },
    list: { content: selected ? `- ${selected}` : "- مورد اول\n- مورد دوم", selectOffset: 2, selectLen: selected ? selected.length : 8 },
    task: { content: selected ? `- [ ] ${selected}` : "- [ ] کار اول\n- [ ] کار دوم", selectOffset: 6, selectLen: selected ? selected.length : 7 },
    table: {
      content: "| ستون ۱ | ستون ۲ |\n| --- | --- |\n| داده | داده |",
      selectOffset: 2,
      selectLen: 6,
    },
    rule: { content: "---\n", selectOffset: 4, selectLen: 0 },
  };

  const spec = blocks[kind];
  if (!spec) {
    return { text, selStart: start, selEnd: end };
  }

  const nextText = before + sepBlock + spec.content + trail + after;
  const basePos = before.length + sepBlock.length;
  return {
    text: nextText,
    selStart: basePos + spec.selectOffset,
    selEnd: basePos + spec.selectOffset + spec.selectLen,
  };
}

/**
 * Toggle a Markdown task checkbox on a 0-based line index.
 */
export function toggleTaskLine(source, lineIndex) {
  const lines = source.split(/\r\n|\r|\n/);
  if (lineIndex < 0 || lineIndex >= lines.length) return source;
  const line = lines[lineIndex];
  const match = line.match(/^(\s*[-*+]\s+\[)([ xX])(\].*)$/);
  if (!match) return source;
  const nextMark = match[2] === " " ? "x" : " ";
  lines[lineIndex] = `${match[1]}${nextMark}${match[3]}`;
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  return lines.join(eol);
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return null;
  if (url.startsWith("#")) return url;
  // Block control chars / whitespace tricks
  const compact = url.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (
    compact.startsWith("https://") ||
    compact.startsWith("http://") ||
    compact.startsWith("mailto:")
  ) {
    return url;
  }
  return null;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let buf = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      buf += "|";
      i += 1;
    } else if (trimmed[i] === "|") {
      cells.push(buf.trim());
      buf = "";
    } else {
      buf += trimmed[i];
    }
  }
  cells.push(buf.trim());
  return cells;
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function isRuleLine(line) {
  return /^\s*(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line);
}

/**
 * Parse inline Markdown with strict HTML escaping, safe links, and footnotes.
 */
function renderInline(raw, fnCtx) {
  const codeTokens = [];
  const linkTokens = [];

  const stashCode = (code) => {
    const id = `\u0000C${codeTokens.length}\u0000`;
    codeTokens.push(`<code class="md-inline-code" dir="auto">${escapeHtml(code)}</code>`);
    return id;
  };

  // Extract inline code first so asterisks/brackets inside code stay literal
  let s = String(raw).replace(/`([^`\n]+)`/g, (_, code) => stashCode(code));

  // Escape all remaining HTML
  s = escapeHtml(s);

  // Extract Markdown links [label](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g, (_, label, destRaw) => {
    const urlPart = destRaw.replace(/\s+"[^"]*"$/, "").replace(/&amp;/g, "&");
    const safe = sanitizeUrl(urlPart);
    const id = `\u0000L${linkTokens.length}\u0000`;
    const styledLabel = label
      .replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
    if (!safe) {
      linkTokens.push(styledLabel);
    } else {
      const escapedHref = escapeHtml(safe);
      const isHash = safe.startsWith("#");
      const targetAttr = isHash ? "" : ' target="_blank" rel="noopener noreferrer"';
      linkTokens.push(`<a class="md-link" href="${escapedHref}"${targetAttr}>${styledLabel}</a>`);
    }
    return id;
  });

  // Footnote references [^id]
  s = s.replace(/\[\^([^\]]+)\]/g, (_, rawLabel) => {
    const label = rawLabel.replace(/&amp;/g, "&").trim();
    if (!label) return `[^${rawLabel}]`;
    let num = fnCtx.numbers.get(label);
    if (!num) {
      num = fnCtx.order.length + 1;
      fnCtx.order.push(label);
      fnCtx.numbers.set(label, num);
    }
    const pNum = toPersianDigits(num);
    return `<sup class="md-fn-ref"><a href="#fn-${num}" id="fnref-${num}">[${pNum}]</a></sup>`;
  });

  // Bold, italic, strikethrough
  s = s.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__([^_]+?)__/g, "<strong>$1</strong>");
  s = s.replace(/~~([^~]+?)~~/g, "<del>$1</del>");
  s = s.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/(^|[^_\w])_([^_\n]+?)_(?!_)/g, "$1<em>$2</em>");

  // Restore links (and run emphasis inside link labels safely)
  s = s.replace(/\u0000L(\d+)\u0000/g, (_, idx) => linkTokens[Number(idx)] || "");

  // Restore inline code
  s = s.replace(/\u0000C(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || "");

  return s;
}

/**
 * Full safe Persian Markdown parser returning { title, bodyHtml, isEmpty, stats }.
 */
export function parseAndRenderMarkdown(source) {
  const rawSource = typeof source === "string" ? source : "";
  const stats = computeStats(rawSource);

  if (!rawSource.trim()) {
    return { title: "", bodyHtml: "", isEmpty: true, stats };
  }

  const allLines = rawSource.split(/\r\n|\r|\n/);

  // Pass 1: Collect footnote definitions (outside fenced code blocks)
  const fnDefs = new Map();
  const contentLines = [];
  let fenceScan = null;
  let activeFn = null;

  for (let i = 0; i < allLines.length; i += 1) {
    const line = allLines[i];
    const fenceMatch = line.match(/^\s*(```|~~~)/);
    if (fenceMatch) {
      if (!fenceScan) {
        fenceScan = fenceMatch[1];
      } else if (line.trim().startsWith(fenceScan)) {
        fenceScan = null;
      }
      activeFn = null;
      contentLines.push({ text: line, lineIndex: i });
      continue;
    }

    if (!fenceScan) {
      const defMatch = line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
      if (defMatch) {
        activeFn = defMatch[1].trim();
        fnDefs.set(activeFn, defMatch[2]);
        continue;
      }
      if (activeFn && /^(?: {2,}|\t)/.test(line)) {
        fnDefs.set(activeFn, `${fnDefs.get(activeFn)} ${line.trim()}`.trim());
        continue;
      }
      if (activeFn && !line.trim()) {
        activeFn = null;
        continue;
      }
      activeFn = null;
    }

    contentLines.push({ text: line, lineIndex: i });
  }

  const fnCtx = {
    order: [],
    numbers: new Map(),
    defs: fnDefs,
  };

  let title = "";
  let sawFirstBlock = false;
  const html = [];

  let i = 0;
  while (i < contentLines.length) {
    const { text: line, lineIndex } = contentLines[i];

    // Skip empty lines
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceStart = line.match(/^\s*(```|~~~)\s*([^\s`~]*)/);
    if (fenceStart) {
      sawFirstBlock = true;
      const marker = fenceStart[1];
      const lang = fenceStart[2] || "";
      const codeLines = [];
      i += 1;
      while (i < contentLines.length && !contentLines[i].text.trim().startsWith(marker)) {
        codeLines.push(contentLines[i].text);
        i += 1;
      }
      if (i < contentLines.length) i += 1;
      const langHtml = lang ? `<div class="md-code-lang" dir="ltr">${escapeHtml(lang)}</div>` : "";
      html.push(
        `<div class="md-code-block" dir="ltr">${langHtml}<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre></div>`
      );
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const isFirst = !sawFirstBlock;
      sawFirstBlock = true;
      i += 1;
      if (level === 1 && !title) {
        title = text;
        if (isFirst) continue;
      }
      const tag = `h${Math.min(level, 4)}`;
      html.push(`<${tag} class="md-${tag}">${renderInline(text, fnCtx)}</${tag}>`);
      continue;
    }

    // Horizontal rule
    if (isRuleLine(line)) {
      sawFirstBlock = true;
      html.push('<hr class="md-rule">');
      i += 1;
      continue;
    }

    // GFM Table
    if (
      line.includes("|") &&
      i + 1 < contentLines.length &&
      isTableSeparator(contentLines[i + 1].text)
    ) {
      sawFirstBlock = true;
      const headerCells = splitTableRow(line);
      i += 2;
      const bodyRows = [];
      while (i < contentLines.length && contentLines[i].text.trim() && contentLines[i].text.includes("|")) {
        bodyRows.push(splitTableRow(contentLines[i].text));
        i += 1;
      }
      const thHtml = headerCells.map((c) => `<th>${renderInline(c, fnCtx)}</th>`).join("");
      const trHtml = bodyRows
        .map((row) => {
          const tds = headerCells
            .map((_, ci) => `<td>${renderInline(row[ci] || "", fnCtx)}</td>`)
            .join("");
          return `<tr>${tds}</tr>`;
        })
        .join("");
      html.push(
        `<div class="md-table-wrap"><table class="md-table"><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table></div>`
      );
      continue;
    }

    // Blockquote
    if (/^\s*>/.test(line)) {
      sawFirstBlock = true;
      const quoteLines = [];
      while (i < contentLines.length && /^\s*>/.test(contentLines[i].text)) {
        quoteLines.push(contentLines[i].text.replace(/^\s*>\s?/, ""));
        i += 1;
      }
      const paragraphs = quoteLines
        .join("\n")
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => {
          const inner = p
            .split("\n")
            .map((ql) => renderInline(ql, fnCtx))
            .join("<br>");
          return `<p>${inner}</p>`;
        })
        .join("");
      html.push(`<blockquote class="md-quote">${paragraphs || ""}</blockquote>`);
      continue;
    }

    // Unordered / Task list
    if (/^\s*[-*+]\s+/.test(line)) {
      sawFirstBlock = true;
      const items = [];
      while (i < contentLines.length && /^\s*[-*+]\s+/.test(contentLines[i].text)) {
        const itemLine = contentLines[i].text;
        const itemIdx = contentLines[i].lineIndex;
        const taskMatch = itemLine.match(/^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/);
        if (taskMatch) {
          const checked = taskMatch[1].toLowerCase() === "x";
          const body = renderInline(taskMatch[2], fnCtx);
          items.push(
            `<li class="md-task${checked ? " is-checked" : ""}">` +
              `<label class="md-task-label">` +
              `<input type="checkbox" class="md-task-cb" data-line="${itemIdx}"${checked ? " checked" : ""}>` +
              `<span class="md-task-box" aria-hidden="true"><span class="rn-icon rn-icon--check"></span></span>` +
              `<span class="md-task-text">${body}</span>` +
              `</label></li>`
          );
        } else {
          const rawBody = itemLine.replace(/^\s*[-*+]\s+/, "");
          items.push(`<li class="md-li"><span class="md-bullet" aria-hidden="true">•</span><span>${renderInline(rawBody, fnCtx)}</span></li>`);
        }
        i += 1;
      }
      html.push(`<ul class="md-list">${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    const olMatch = line.match(/^\s*(\d+)[.)]\s+/);
    if (olMatch) {
      sawFirstBlock = true;
      let counter = Number(olMatch[1]) || 1;
      const items = [];
      while (i < contentLines.length && /^\s*\d+[.)]\s+/.test(contentLines[i].text)) {
        const rawBody = contentLines[i].text.replace(/^\s*\d+[.)]\s+/, "");
        items.push(
          `<li class="md-li"><span class="md-ol-num" aria-hidden="true">${toPersianDigits(counter)}.</span><span>${renderInline(rawBody, fnCtx)}</span></li>`
        );
        counter += 1;
        i += 1;
      }
      html.push(`<ol class="md-list md-ol">${items.join("")}</ol>`);
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    sawFirstBlock = true;
    const pLines = [];
    while (i < contentLines.length) {
      const cur = contentLines[i].text;
      if (
        !cur.trim() ||
        /^\s*(```|~~~)/.test(cur) ||
        /^#{1,6}\s+/.test(cur) ||
        isRuleLine(cur) ||
        /^\s*>/.test(cur) ||
        /^\s*[-*+]\s+/.test(cur) ||
        /^\s*\d+[.)]\s+/.test(cur) ||
        (cur.includes("|") && i + 1 < contentLines.length && isTableSeparator(contentLines[i + 1].text))
      ) {
        break;
      }
      pLines.push(cur);
      i += 1;
    }
    if (pLines.length > 0) {
      const joined = pLines.map((l) => l.trim()).join(" ");
      html.push(`<p class="md-p">${renderInline(joined, fnCtx)}</p>`);
    } else {
      html.push(`<p class="md-p">${renderInline(line, fnCtx)}</p>`);
      i += 1;
    }
  }

  // Footnotes section
  if (fnCtx.order.length > 0) {
    const fnItems = fnCtx.order
      .map((label) => {
        const num = fnCtx.numbers.get(label);
        const def = fnCtx.defs.get(label) || "";
        return (
          `<div class="md-footnote" id="fn-${num}">` +
          `<span class="md-fn-num">[${toPersianDigits(num)}]</span>` +
          `<span class="md-fn-text">${renderInline(def, fnCtx)}</span>` +
          `</div>`
        );
      })
      .join("");
    html.push(`<hr class="md-rule"><section class="md-footnotes" aria-label="پاورقی‌ها">${fnItems}</section>`);
  }

  return {
    title,
    bodyHtml: html.join("\n"),
    isEmpty: !title && html.length === 0,
    stats,
  };
}

export const HERO_SAMPLE_DOC = `# مستند پروژهٔ README.md فارسی

در راست‌نگار می‌توانید متن فارسی، واژه‌های انگلیسی مثل **TypeScript** و دستور \`git status\` را بدون بهم‌ریختگی جهت و نقطه‌گذاری کنار هم بنویسید.

\`\`\`rust
fn open_markdown(path: &str) -> bool {
    path.ends_with(".md")
}
\`\`\`

- [x] پشتیبانی بومی RTL بدون افزونه و دستکاری CSS
- [x] پنج قلم فارسی استاندارد و هفت پالت رنگ زنده
- [ ] این مورد را همین‌جا تیک بزنید

| معیار | راست‌نگار | VS Code |
| --- | --- | --- |
| جهت فارسی | بومی و پیش‌فرض | نیازمند افزونه |
| مصرف حافظه | ۸.۹ مگابایت | ۱۸۰ تا ۴۰۰ مگابایت |
`;

export const DEFAULT_WELCOME_DOC = `# به راست‌نگار خوش آمدید

راست‌نگار یک دفترچهٔ مارک‌داون فارسی، سبک و آرام است. این نسخهٔ وب بدون نصب و کاملاً آفلاین روی مرورگر و آیفون شما کار می‌کند[^1].

> در نمای دوگانه، کاغذ مطالعه در سمت راست و متن مارک‌داون در سمت چپ قرار دارد تا چشم شما برای بررسی خروجی خسته نشود.

## کارهایی که همین حالا می‌توانید امتحان کنید

- [x] متن این صفحه را مستقیم ویرایش کنید
- [x] روی تیک هر کار بزنید تا وضعیت آن در متن عوض شود
- [ ] از نوار ابزار بالای ویرایشگر، جدول یا نقل‌قول درج کنید
- [ ] با دکمهٔ جست‌وجو، عبارت «كتاب» یا «فارسى» را پیدا کنید

## مقایسهٔ کوتاه دو نسخه

| قابلیت | نسخهٔ وب (PWA) | نسخهٔ نصبی (Rust) |
| --- | --- | --- |
| ظاهر، قلم‌ها و پالت‌ها | کامل | کامل |
| باز کردن و خروجی .md | دانلود و اشتراک‌گذاری | ذخیرهٔ مستقیم روی همان فایل |
| حافظهٔ مصرفی | وابسته به مرورگر | حدود ۸.۹ مگابایت |

## نمونهٔ بلوک کد

\`\`\`rust
fn greet(name: &str) -> String {
    format!("سلام {name}!")
}
\`\`\`

### نکتهٔ مهم دربارهٔ حریم خصوصی

در راست‌نگار هیچ تاریخچه‌ای از فایل‌های شما ذخیره نمی‌شود. تنها *تنظیمات ظاهری* (پوسته، پالت، قلم و اندازه) در مرورگر باقی می‌ماند تا بار بعد همه چیز آماده باشد.

[^1]: روی آیفون، از دکمهٔ اشتراک‌گذاری Safari گزینهٔ Add to Home Screen را انتخاب کنید تا راست‌نگار مثل یک برنامهٔ مستقل اجرا شود.
`;
