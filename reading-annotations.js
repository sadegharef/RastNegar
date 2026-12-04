const readingHighlightColors = { yellow:'زرد', green:'سبز', blue:'آبی', pink:'صورتی' };
const readingTargetName = 'reading-target';
const readingTapName = 'reading-tap-selection';
const readingTapStartName = 'reading-tap-start';
let readingTapEnabled = false;
let readingTapStart = null;
let annotationSelection = null;
let readingTargetTimer;
let annotationMessageTimer;
let readingAnnotationView;
let readingAnnotationResize;
let annotationPopupAnchor;
let annotationPopupFrame;

function annotationLabel(item) {
  return item.kind === 'highlight' ? 'هایلایت' : 'نشانک';
}

function annotationColor(item) {
  return Object.hasOwn(readingHighlightColors, item.color) ? item.color : 'yellow';
}

function readingAnnotationControls() {
  return '<div class="reading-annotations" role="group" aria-label="نشانه‌گذاری مطالعه">'+
    '<button type="button" data-act="reading-bookmark" title="نشانک‌گذاری در محل مطالعه">'+icon('bookmark')+'نشانک</button>'+
    '<button type="button" data-act="reading-highlight" title="هایلایت متن انتخاب‌شده">'+icon('highlighter')+'هایلایت</button>'+
    '<button type="button" class="reading-tap-toggle" aria-pressed="false">انتخاب با لمس</button>'+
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
  setReadingTapMode(false);
  closeAnnotationPopup();
  $('.reading-annotation-message').textContent = '';
  clearTimeout(readingTargetTimer);
  CSS.highlights?.delete(readingTargetName);
  readingAnnotationResize.disconnect();
  const paper = mode === 'read' ? $('.reader .paper') : null;
  readingAnnotationView = null;
  if (paper) {
    const markers = document.createElement('div');
    markers.className = 'reading-bookmarks';
    paper.append(markers);
    readingAnnotationView = {paper, markers, index:readingIndex(paper), entries:[]};
    readingAnnotationResize.observe(paper);
  }
  updateReadingAnnotations();
}

function updateReadingAnnotations() {
  const controls = $('.reading-annotations');
  controls.hidden = !readingAnnotationView;
  const items = active?.readingAnnotations || [];
  const count = controls.querySelector('.reading-annotation-count');
  count.hidden = !items.length;
  count.textContent = fa(items.length);
  const names = Object.keys(readingHighlightColors);
  for (const color of names) CSS.highlights?.delete('reading-highlight-' + color);
  if (!readingAnnotationView) return;
  const {index} = readingAnnotationView;
  readingAnnotationView.entries = items.flatMap(item => {
    const start = resolveReadingAnchor(index.text, item.anchor);
    if (start === null) return [];
    const ranges = readingAnnotationRanges(index, start, start + item.anchor.quote.length);
    return ranges.length ? [{item, ranges}] : [];
  });
  if (CSS.highlights) {
    const groups = new Map();
    for (const {item, ranges} of readingAnnotationView.entries) {
      if (item.kind !== 'highlight') continue;
      const color = annotationColor(item);
      if (!groups.has(color)) groups.set(color, new Highlight());
      for (const range of ranges) groups.get(color).add(range);
    }
    for (const [color, highlight] of groups) CSS.highlights.set('reading-highlight-' + color, highlight);
  }
  layoutReadingBookmarks();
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

function addReadingAnnotation(kind, range = selectedReadingRange() || annotationSelection) {
  const reader = $('.reader');
  if (!readingAnnotationView) return;
  const {paper, index} = readingAnnotationView;
  const selection = range && paper.contains(range.commonAncestorContainer)
    ? readingSelectionOffsets(index, range) : null;
  annotationSelection = null;
  if (kind === 'highlight' && !selection) {
    readingAnnotationMessage('برای هایلایت، بخشی از متن را انتخاب کنید.');
    return;
  }
  const start = selection?.start ?? visibleReadingOffset(index, reader);
  if (start === undefined) return;
  const end = selection?.end ?? start + 48;
  const anchor = readingAnchor(index.text, start, end);
  const items = active.readingAnnotations || [];
  const label = annotationLabel({kind});
  if (items.some(item => item.kind === kind && item.anchor.quote === anchor.quote &&
      resolveReadingAnchor(index.text, item.anchor) === start)) {
    readingAnnotationMessage('این '+label+' پیش‌تر ذخیره شده است.');
    return;
  }
  if (saveReadingAnnotations([...items, {kind, anchor}])) {
    window.getSelection().removeAllRanges();
    closeAnnotationPopup();
    setReadingTapMode(false);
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
  target.priority = 2;
  CSS.highlights.set(readingTargetName, target);
  clearTimeout(readingTargetTimer);
  readingTargetTimer = setTimeout(() => CSS.highlights.delete(readingTargetName), 1800);
}

function showReadingAnnotations() {
  const reader = $('.reader');
  const {index} = readingAnnotationView;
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
      const label = annotationLabel(item);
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
        const ranges = readingAnnotationRanges(index, start, start + item.anchor.quote.length);
        jumpToReadingAnnotation(reader, ranges);
        showSavedAnnotationPopup(ranges[0], [item]);
        $('.annotation-popup button')?.focus({preventScroll:true});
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

function layoutReadingBookmarks() {
  if (!readingAnnotationView) return;
  const {paper, markers, entries} = readingAnnotationView;
  const paperTop = paper.getBoundingClientRect().top;
  const bookmarks = entries.filter(({item}) => item.kind === 'bookmark').flatMap(({item, ranges}) => {
    const rect = ranges[0].getClientRects()[0];
    return rect?.height ? [{item, top:rect.top + rect.height / 2 - paperTop}] : [];
  }).sort((first, second) => first.top - second.top);
  const groups = [];
  for (const {item, top} of bookmarks) {
    const last = groups.at(-1);
    if (last && top - last.top < 22) last.items.push(item);
    else groups.push({top, items:[item]});
  }
  markers.replaceChildren(...groups.map(({top, items}) => {
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'reading-bookmark-marker';
    marker.style.top = top + 'px';
    marker.innerHTML = icon('bookmark');
    marker.title = items.length > 1 ? fa(items.length) + ' نشانک' : 'نشانک مطالعه';
    marker.setAttribute('aria-label', marker.title);
    marker.onclick = () => showSavedAnnotationPopup(marker, items);
    return marker;
  }));
}

function closeAnnotationPopup() {
  const popup = $('.annotation-popup');
  popup.hidden = true;
  annotationPopupAnchor = null;
  CSS.highlights?.delete(readingTapName);
  cancelAnimationFrame(annotationPopupFrame);
  annotationPopupFrame = null;
}

function setReadingTapMode(enabled) {
  readingTapEnabled = enabled;
  readingTapStart = null;
  CSS.highlights?.delete(readingTapStartName);
  $('.reading-tap-toggle').setAttribute('aria-pressed', String(enabled));
  readingAnnotationView?.paper.classList.toggle('reading-tap-mode', enabled);
}

function readingTextAtPoint(x, y) {
  const caret = document.caretPositionFromPoint
    ? document.caretPositionFromPoint(x, y) : document.caretRangeFromPoint?.(x, y);
  const node = caret?.offsetNode ?? caret?.startContainer;
  const offset = caret?.offset ?? caret?.startOffset;
  const block = node?.parentElement?.closest(readingBlockSelector);
  if (!block) return null;
  const {index} = readingAnnotationView;
  const entry = index.nodes.find(part => part.node === node);
  if (!entry) return null;
  const parts = index.nodes.filter(part => block.contains(part.node));
  const start = parts[0].start;
  return {start, text:index.text.slice(start, parts.at(-1).end), point:entry.start - start + offset};
}

function readingSegmentAtPoint({start, text, point}, granularity, x, y) {
  const {index} = readingAnnotationView;
  const segmenter = new Intl.Segmenter(document.documentElement.lang, {granularity});
  // At the end of a line the caret can sit just after the tapped character.
  const segments = segmenter.segment(text);
  for (const position of [point, point - 1]) {
    const part = segments.containing(position);
    if (!part?.segment.trim()) continue;
    const from = start + part.index + part.segment.length - part.segment.trimStart().length;
    const to = start + part.index + part.segment.trimEnd().length;
    const ranges = readingAnnotationRanges(index, from, to);
    if (!ranges.some(range => [...range.getClientRects()].some(rect =>
      x >= rect.left - 3 && x <= rect.right + 3 && y >= rect.top && y <= rect.bottom))) continue;
    return {from, to, ranges};
  }
  return null;
}

function showTapAnnotationPreview(ranges, startWord, anchor) {
  const selection = ranges[0].cloneRange();
  const last = ranges.at(-1);
  selection.setEnd(last.endContainer, last.endOffset);
  closeAnnotationPopup();
  if (CSS.highlights) CSS.highlights.set(readingTapName, new Highlight(...ranges));
  showSelectionAnnotationPopup(selection, startWord, anchor);
}

function positionAnnotationPopup() {
  const popup = $('.annotation-popup');
  if (!annotationPopupAnchor || !readingAnnotationView) return;
  const reader = $('.reader').getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = (viewport?.offsetLeft ?? 0) + 8;
  const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 16;
  const top = (viewport?.offsetTop ?? 0) + 8;
  const bottom = top + (viewport?.height ?? window.innerHeight) - 16;
  const rect = [...annotationPopupAnchor.getClientRects()].find(rect => rect.height &&
    rect.bottom > Math.max(reader.top, top) && rect.top < Math.min(reader.bottom, bottom) &&
    rect.right >= left && rect.left <= right);
  if (!rect) { closeAnnotationPopup(); return; }
  popup.style.maxWidth = (right - left) + 'px';
  popup.style.maxHeight = (bottom - top) + 'px';
  const width = popup.offsetWidth;
  const height = popup.offsetHeight;
  const above = rect.top - height - 8;
  const below = rect.bottom + 8;
  const preferBelow = matchMedia('(pointer: coarse)').matches;
  const y = (preferBelow && below + height <= bottom) || above < top ? below : above;
  popup.style.left = Math.min(Math.max(left, (rect.left + rect.right - width) / 2), right - width) + 'px';
  popup.style.top = Math.max(top, Math.min(y, bottom - height)) + 'px';
}

function scheduleAnnotationPopupPosition() {
  if (!annotationPopupAnchor || annotationPopupFrame) return;
  annotationPopupFrame = requestAnimationFrame(() => {
    annotationPopupFrame = null;
    positionAnnotationPopup();
  });
}

function openAnnotationPopup(anchor, label, contents) {
  const popup = $('.annotation-popup');
  annotationPopupAnchor = anchor;
  popup.setAttribute('aria-label', label);
  popup.replaceChildren(contents);
  popup.hidden = false;
  positionAnnotationPopup();
}

function showSelectionAnnotationPopup(range, startWord, anchor = range) {
  const actions = document.createElement('div');
  actions.className = 'annotation-popup-actions';
  if (CSS.highlights) {
    actions.innerHTML = '<button type="button" data-annotation-add="highlight">'+icon('highlighter')+'هایلایت</button>';
  }
  actions.insertAdjacentHTML('beforeend', '<button type="button" data-annotation-add="bookmark">'+icon('bookmark')+'نشانک</button>');
  if (startWord) {
    const custom = document.createElement('button');
    custom.type = 'button';
    custom.className = 'annotation-custom-range';
    custom.textContent = 'انتخاب بازه';
    custom.onclick = () => {
      readingTapStart = startWord;
      closeAnnotationPopup();
      if (CSS.highlights) CSS.highlights.set(readingTapStartName, new Highlight(...startWord.ranges));
      readingAnnotationMessage('حالا انتهای بازه را لمس کنید.');
    };
    actions.append(custom);
  }
  actions.onclick = event => {
    const action = event.target.closest('[data-annotation-add]');
    if (!action) return;
    const focusInPopup = $('.annotation-popup').contains(document.activeElement);
    addReadingAnnotation(action.dataset.annotationAdd, range);
    if (focusInPopup && $('.annotation-popup').hidden) $('.reader').focus({preventScroll:true});
  };
  openAnnotationPopup(anchor, 'نشانه‌گذاری متن انتخاب‌شده', actions);
}

function showSavedAnnotationPopup(anchor, items) {
  const actions = document.createElement('div');
  actions.className = 'annotation-popup-saved';
  for (const item of items) {
    const label = annotationLabel(item);
    const row = document.createElement('div');
    row.className = 'annotation-popup-actions';
    if (items.length > 1) {
      const excerpt = document.createElement('bdi');
      excerpt.textContent = item.anchor.quote.trim().slice(0, 44);
      row.append(excerpt);
    }
    if (item.kind === 'highlight' && CSS.highlights) {
      const colors = document.createElement('div');
      colors.className = 'annotation-colors';
      colors.setAttribute('role', 'group');
      colors.setAttribute('aria-label', 'رنگ هایلایت');
      const pressedColor = annotationColor(item);
      for (const [color, name] of Object.entries(readingHighlightColors)) {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.dataset.annotationColor = color;
        swatch.title = name;
        swatch.setAttribute('aria-label', 'رنگ '+name);
        swatch.setAttribute('aria-pressed', color === pressedColor);
        swatch.onclick = () => {
          if (color === annotationColor(item)) return;
          const updated = {...item, color};
          const saved = (active.readingAnnotations || []).map(previous => previous === item ? updated : previous);
          if (!saveReadingAnnotations(saved)) {
            readingAnnotationMessage('تغییر رنگ هایلایت ممکن نشد.');
            return;
          }
          const updatedItems = items.map(previous => previous === item ? updated : previous);
          showSavedAnnotationPopup(anchor, updatedItems);
          const updatedRow = $('.annotation-popup-saved').children[items.indexOf(item)];
          updatedRow.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
        };
        colors.append(swatch);
      }
      row.append(colors);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'annotation-popup-remove';
    remove.innerHTML = icon('close')+'حذف '+label;
    remove.onclick = () => {
      if (!saveReadingAnnotations((active.readingAnnotations || []).filter(saved => saved !== item))) {
        readingAnnotationMessage('حذف '+label+' ممکن نشد.');
        return;
      }
      closeAnnotationPopup();
      CSS.highlights?.delete(readingTargetName);
      $('.reader').focus({preventScroll:true});
      readingAnnotationMessage(label+' حذف شد.');
    };
    row.append(remove);
    actions.append(row);
  }
  openAnnotationPopup(anchor, 'ویرایش نشان مطالعه', actions);
}

function connectReadingAnnotations() {
  const controls = $('.reading-annotations');
  const popup = $('.annotation-popup');
  const bookmark = controls.querySelector('[data-act=reading-bookmark]');
  const highlight = controls.querySelector('[data-act=reading-highlight]');
  const tap = controls.querySelector('.reading-tap-toggle');
  tap.hidden = typeof Intl.Segmenter !== 'function' || !(document.caretPositionFromPoint || document.caretRangeFromPoint);
  let selecting = false;
  let selectionTimer;
  readingAnnotationResize = new ResizeObserver(() => {
    if (annotationPopupAnchor instanceof HTMLElement && annotationPopupAnchor.matches('.reading-bookmark-marker')) {
      closeAnnotationPopup();
    }
    layoutReadingBookmarks();
    scheduleAnnotationPopupPosition();
  });
  const showSelection = () => {
    if (!readingAnnotationView || readingTapEnabled || selecting || $('dialog').open || popup.contains(document.activeElement)) return;
    const range = selectedReadingRange();
    if (range && readingSelectionOffsets(readingAnnotationView.index, range)) {
      showSelectionAnnotationPopup(range);
    } else if (popup.querySelector('[data-annotation-add]')) {
      closeAnnotationPopup();
    }
  };
  const scheduleSelection = () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(showSelection, 100);
  };
  highlight.hidden = !CSS.highlights;
  document.addEventListener('pointerdown', event => {
    if (popup.contains(event.target)) {
      clearTimeout(selectionTimer);
      return;
    }
    annotationSelection = controls.contains(event.target) ? selectedReadingRange() || annotationSelection : null;
    selecting = Boolean(event.target.closest('.reader'));
    closeAnnotationPopup();
    $('.reading-annotation-message').textContent = '';
  });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => {
    if (!selecting) return;
    selecting = false;
    scheduleSelection();
  });
  document.addEventListener('selectionchange', scheduleSelection);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && readingTapEnabled) setReadingTapMode(false);
    if (event.key === 'Escape' && !popup.hidden) {
      clearTimeout(selectionTimer);
      const restoreFocus = popup.contains(document.activeElement);
      const anchor = annotationPopupAnchor;
      closeAnnotationPopup();
      if (restoreFocus) (anchor instanceof HTMLElement ? anchor : $('.reader')).focus({preventScroll:true});
      return;
    }
    if (event.key === 'Tab' && !event.shiftKey && !popup.hidden && event.target.closest('.reader')) {
      event.preventDefault();
      popup.querySelector('button').focus({preventScroll:true});
      return;
    }
    if (event.key === 'Tab') annotationSelection = selectedReadingRange() || annotationSelection;
    else if (!controls.contains(event.target)) annotationSelection = null;
  });
  $('.work').addEventListener('click', event => {
    if (!readingAnnotationView || event.target.closest('button') || !readingAnnotationView.paper.contains(event.target) ||
        selectedReadingRange() || !event.detail) return;
    if (readingTapEnabled) {
      const {clientX:x, clientY:y} = event;
      const point = readingTextAtPoint(x, y);
      if (!point) return;
      const word = readingSegmentAtPoint(point, 'word', x, y);
      if (!word) return;
      event.preventDefault();
      if (readingTapStart) {
        const from = Math.min(readingTapStart.from, word.from);
        const to = Math.max(readingTapStart.to, word.to);
        const ranges = readingAnnotationRanges(readingAnnotationView.index, from, to);
        readingTapStart = null;
        CSS.highlights?.delete(readingTapStartName);
        showTapAnnotationPreview(ranges, null, word.ranges[0]);
      } else {
        const sentence = readingSegmentAtPoint(point, 'sentence', x, y);
        showTapAnnotationPreview(sentence?.ranges || word.ranges, word);
      }
      return;
    }
    const items = [];
    let anchor;
    for (const {item, ranges} of readingAnnotationView.entries) {
      for (const range of ranges) {
        const rects = [...range.getClientRects()];
        const hit = rects.findIndex(rect => event.clientX >= rect.left && event.clientX <= rect.right &&
          event.clientY >= rect.top && event.clientY <= rect.bottom);
        if (hit === -1) continue;
        items.push(item);
        anchor ??= {getClientRects:() => [...range.getClientRects()].slice(hit, hit + 1)};
        break;
      }
    }
    if (!items.length) return;
    event.preventDefault();
    showSavedAnnotationPopup(anchor, items);
  });
  document.addEventListener('scroll', scheduleAnnotationPopupPosition, {capture:true, passive:true});
  window.visualViewport?.addEventListener('resize', scheduleAnnotationPopupPosition);
  window.visualViewport?.addEventListener('scroll', scheduleAnnotationPopupPosition);
  document.fonts?.addEventListener('loadingdone', layoutReadingBookmarks);
  bookmark.onclick = () => addReadingAnnotation('bookmark');
  highlight.onclick = () => addReadingAnnotation('highlight');
  tap.onclick = () => {
    closeAnnotationPopup();
    setReadingTapMode(!readingTapEnabled);
    if (readingTapEnabled) {
      window.getSelection().removeAllRanges();
      readingAnnotationMessage('روی جمله‌ای که می‌خواهید نشانه بزنید، بزنید.');
    }
  };
  controls.querySelector('.reading-annotation-list').onclick = showReadingAnnotations;
}
