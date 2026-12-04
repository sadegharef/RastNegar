const readingHighlightName = 'reading-highlight';
const readingTargetName = 'reading-target';
let annotationSelection = null;
let readingTargetTimer;
let annotationMessageTimer;

function readingAnnotationControls() {
  return '<div class="reading-annotations" role="group" aria-label="نشانه‌گذاری مطالعه">'+
    '<button type="button" data-act="reading-bookmark" title="نشانک‌گذاری در محل مطالعه">'+icon('bookmark')+'نشانک</button>'+
    '<button type="button" data-act="reading-highlight" title="هایلایت متن انتخاب‌شده">'+icon('highlighter')+'هایلایت</button>'+
    '<button type="button" class="reading-annotation-list" aria-haspopup="dialog">'+
    'نشان‌های مطالعه<span class="reading-annotation-count" hidden></span></button></div>'+
    '<span class="reading-annotation-message" role="status"></span>';
}

function readingIndex(paper) {
  const nodes = [];
  let text = '';
  for (const root of paper.querySelectorAll(':scope > h1, :scope > .prose')) {
    if (text) text += '\n';
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, node =>
      node.length && !node.parentElement.closest('[hidden], [data-footnote-backref]')
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      nodes.push({node, start:text.length, end:text.length + node.length});
      text += node.data;
    }
  }
  return {nodes, text};
}

function readingSelectionOffsets(index, range) {
  if (!range) return null;
  let start;
  let end;
  for (const entry of index.nodes) {
    if (!range.intersectsNode(entry.node)) continue;
    const from = range.startContainer === entry.node ? range.startOffset : 0;
    const to = range.endContainer === entry.node ? range.endOffset : entry.node.length;
    if (from >= to) continue;
    start ??= entry.start + from;
    end = entry.start + to;
  }
  if (start === undefined || !index.text.slice(start, end).trim()) return null;
  while (/\s/.test(index.text[start])) start++;
  while (/\s/.test(index.text[end - 1])) end--;
  return {start, end};
}

function visibleReadingOffset(index, reader) {
  const top = reader.getBoundingClientRect().top;
  const range = document.createRange();
  let lastOffset;
  for (const {node, start} of index.nodes) {
    if (!node.data.trim()) continue;
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (!rect.height) continue;
    lastOffset = start + node.data.trimEnd().length - 1;
    if (rect.bottom <= top) continue;
    // Find the first character on a line still visible after scrolling.
    let left = 0;
    let right = node.length - 1;
    while (left < right) {
      const middle = Math.floor((left + right) / 2);
      range.setEnd(node, middle + 1);
      if (range.getBoundingClientRect().bottom > top) right = middle;
      else left = middle + 1;
    }
    return start + left;
  }
  return lastOffset;
}

function readingAnchor(text, start, end) {
  return {start, quote:text.slice(start, end), prefix:text.slice(Math.max(0, start - 48), start),
    suffix:text.slice(end, end + 48)};
}

function resolveReadingAnchor(text, anchor) {
  const {quote, prefix, suffix, start} = anchor;
  if (!quote) return null;
  const matches = position => text.slice(Math.max(0, position - prefix.length), position) === prefix &&
    text.slice(position + quote.length, position + quote.length + suffix.length) === suffix;
  if (text.startsWith(quote, start) && matches(start)) return start;
  let best = null;
  let bestScore = -1;
  for (let position = text.indexOf(quote); position !== -1; position = text.indexOf(quote, position + 1)) {
    let before = 0;
    let after = 0;
    while (before < prefix.length && text[position - 1 - before] === prefix[prefix.length - 1 - before]) before++;
    while (after < suffix.length && text[position + quote.length + after] === suffix[after]) after++;
    const score = before + after;
    if (score === bestScore) best = null;
    if (score <= bestScore) continue;
    best = position;
    bestScore = score;
  }
  return best;
}

function readingAnnotationRanges(index, start, end) {
  const ranges = [];
  for (const entry of index.nodes) {
    if (entry.end <= start) continue;
    if (entry.start >= end) break;
    const range = document.createRange();
    range.setStart(entry.node, Math.max(0, start - entry.start));
    range.setEnd(entry.node, Math.min(entry.node.length, end - entry.start));
    ranges.push(range);
  }
  return ranges;
}

function renderReadingAnnotations() {
  annotationSelection = null;
  $('.reading-annotation-message').textContent = '';
  clearTimeout(readingTargetTimer);
  CSS.highlights?.delete(readingTargetName);
  updateReadingAnnotations();
}

function updateReadingAnnotations() {
  const paper = mode === 'read' ? $('.reader .paper') : null;
  const controls = $('.reading-annotations');
  controls.hidden = !paper;
  const items = active?.readingAnnotations || [];
  const count = controls.querySelector('.reading-annotation-count');
  count.hidden = !items.length;
  count.textContent = fa(items.length);
  CSS.highlights?.delete(readingHighlightName);
  if (!paper || !CSS.highlights || !items.some(item => item.kind === 'highlight')) return;
  const index = readingIndex(paper);
  const highlights = new Highlight();
  for (const item of items) {
    if (item.kind !== 'highlight') continue;
    const start = resolveReadingAnchor(index.text, item.anchor);
    if (start === null) continue;
    for (const range of readingAnnotationRanges(index, start, start + item.anchor.quote.length)) {
      highlights.add(range);
    }
  }
  CSS.highlights.set(readingHighlightName, highlights);
}

function saveReadingAnnotations(items) {
  const previous = active.readingAnnotations;
  active.readingAnnotations = items;
  persist();
  if (!stored) {
    active.readingAnnotations = previous;
    return false;
  }
  updateReadingAnnotations();
  return true;
}

function readingAnnotationMessage(text) {
  const message = $('.reading-annotation-message');
  clearTimeout(annotationMessageTimer);
  message.textContent = text;
  annotationMessageTimer = setTimeout(() => { message.textContent = ''; }, 3800);
}

function addReadingAnnotation(kind) {
  const reader = $('.reader');
  const paper = reader?.querySelector('.paper');
  if (mode !== 'read' || !paper) return;
  const index = readingIndex(paper);
  const range = selectedReadingRange() || annotationSelection;
  const selection = range && paper.contains(range.commonAncestorContainer)
    ? readingSelectionOffsets(index, range) : null;
  annotationSelection = null;
  if (kind === 'highlight' && !selection) {
    readingAnnotationMessage('برای هایلایت، بخشی از متن را انتخاب کنید.');
    return;
  }
  const start = selection?.start ?? visibleReadingOffset(index, reader);
  if (start === undefined) return;
  const end = kind === 'highlight' ? selection.end : start + 48;
  const anchor = readingAnchor(index.text, start, end);
  const items = active.readingAnnotations || [];
  const label = kind === 'highlight' ? 'هایلایت' : 'نشانک';
  if (items.some(item => item.kind === kind && item.anchor.quote === anchor.quote &&
      resolveReadingAnchor(index.text, item.anchor) === start)) {
    readingAnnotationMessage('این '+label+' پیش‌تر ذخیره شده است.');
    return;
  }
  if (saveReadingAnnotations([...items, {kind, anchor}])) {
    window.getSelection().removeAllRanges();
    readingAnnotationMessage(label+' ذخیره شد.');
  } else {
    readingAnnotationMessage('ذخیرهٔ '+label+' ممکن نشد.');
  }
}

function jumpToReadingAnnotation(reader, ranges) {
  const rect = ranges[0].getBoundingClientRect();
  reader.focus({preventScroll:true});
  reader.scrollTop += rect.top - reader.getBoundingClientRect().top - 24;
  if (!CSS.highlights) return;
  const target = new Highlight(...ranges);
  target.priority = 1;
  CSS.highlights.set(readingTargetName, target);
  clearTimeout(readingTargetTimer);
  readingTargetTimer = setTimeout(() => CSS.highlights.delete(readingTargetName), 1800);
}

function showReadingAnnotations() {
  const reader = $('.reader');
  const index = readingIndex(reader.querySelector('.paper'));
  const dialog = $('dialog');
  dialog.setAttribute('aria-label', 'نشان‌های مطالعه');
  dialog.innerHTML = '<header>نشان‌های مطالعه'+btn('close','close','بستن')+'</header>'+
    '<ul class="annotation-items"></ul><p class="annotation-empty"></p><small role="alert"></small>';
  const list = dialog.querySelector('ul');
  const close = dialog.querySelector('[data-act=close]');
  function render() {
    list.replaceChildren();
    const items = active.readingAnnotations || [];
    dialog.querySelector('.annotation-empty').textContent = items.length ? '' :
      'در این نوشته هنوز نشانک یا هایلایتی ذخیره نشده است.';
    for (const item of items) {
      const label = item.kind === 'highlight' ? 'هایلایت' : 'نشانک';
      const start = resolveReadingAnchor(index.text, item.anchor);
      const excerpt = item.anchor.quote.trim();
      const row = document.createElement('li');
      row.innerHTML = '<button type="button" class="annotation-jump"><small>'+label+'</small><span dir="auto"></span></button>'+
        btn('reading-remove', 'close', 'حذف '+label);
      const jump = row.firstElementChild;
      jump.lastElementChild.textContent = excerpt.length > 120 ? excerpt.slice(0, 120)+'…' : excerpt;
      jump.disabled = start === null;
      if (jump.disabled) jump.firstElementChild.textContent += ' · محل متن پیدا نشد';
      jump.onclick = () => {
        dialog.close();
        jumpToReadingAnnotation(reader, readingAnnotationRanges(index, start, start + item.anchor.quote.length));
      };
      row.lastElementChild.onclick = () => {
        if (saveReadingAnnotations(items.filter(saved => saved !== item))) {
          render();
          close.focus();
        } else {
          dialog.querySelector('[role=alert]').textContent = 'حذف '+label+' ممکن نشد.';
        }
      };
      list.append(row);
    }
  }
  render();
  dialog.showModal();
}

function connectReadingAnnotations() {
  const controls = $('.reading-annotations');
  const bookmark = controls.querySelector('[data-act=reading-bookmark]');
  const highlight = controls.querySelector('[data-act=reading-highlight]');
  highlight.hidden = !CSS.highlights;
  document.addEventListener('pointerdown', event => {
    annotationSelection = controls.contains(event.target) ? selectedReadingRange() || annotationSelection : null;
    $('.reading-annotation-message').textContent = '';
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') annotationSelection = selectedReadingRange() || annotationSelection;
    else if (!controls.contains(event.target)) annotationSelection = null;
  });
  bookmark.onclick = () => addReadingAnnotation('bookmark');
  highlight.onclick = () => addReadingAnnotation('highlight');
  controls.querySelector('.reading-annotation-list').onclick = showReadingAnnotations;
}
