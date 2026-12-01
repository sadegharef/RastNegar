const readingBlockSelector = 'h1,h2,h3,h4,h5,h6,p,li,td,th,pre,summary,blockquote,div';
const blockKeys = new WeakMap();
let pointerSelection = null;

function readingDirectionButton() {
  return '<button type="button" class="direction-button" aria-haspopup="dialog" title="جهت پاراگراف‌های انتخاب‌شده">'+
    icon('text')+'<span>جهت متن</span></button>';
}

// Index unchanged paragraphs by their text, independently of their position in the document.
function prepareReadingBlocks(paper) {
  const occurrences = new Map();
  const blocks = [paper.querySelector(':scope > h1'), ...paper.querySelectorAll(
    readingBlockSelector.split(',').map(tag => '.prose '+tag).join(',')
  )];
  for (const block of blocks) {
    const content = block.textContent;
    let hash = 2166136261;
    for (let i = 0; i < content.length; i++) hash = Math.imul(hash ^ content.charCodeAt(i), 16777619);
    const base = block.tagName + '-' + content.length + '-' + (hash >>> 0).toString(36);
    const occurrence = occurrences.get(base) || 0;
    occurrences.set(base, occurrence + 1);
    const key = base + '-' + occurrence;
    blockKeys.set(block, key);
    const saved = active.readingDirections?.[key];
    block.dir = saved === 'rtl' || saved === 'ltr' ? saved : 'auto';
  }
}

function selectedReadingRange() {
  const paper = document.querySelector('.reader .paper');
  const selection = window.getSelection();
  if (!paper || !selection.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!paper.contains(range.startContainer) || !paper.contains(range.endContainer)) return null;
  return range.cloneRange();
}

function readingTargets(range) {
  if (!range) return [];
  const root = range.commonAncestorContainer;
  const targets = new Set();
  function include(node) {
    const block = node.parentElement?.closest(readingBlockSelector);
    if (!blockKeys.has(block) || !range.intersectsNode(node)) return;
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.length;
    if (node.data.slice(start,end).trim()) targets.add(block);
  }
  if (root.nodeType === Node.TEXT_NODE) include(root);
  else {
    const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) include(walker.currentNode);
  }
  return [...targets];
}

document.addEventListener('pointerdown', event => {
  pointerSelection = event.target.closest('.direction-button') ? selectedReadingRange() : null;
});

document.addEventListener('click', event => {
  if (!event.target.closest('.direction-button')) return;
  const paper = document.querySelector('.reader .paper');
  if (!paper) return;
  const range = selectedReadingRange() || pointerSelection;
  pointerSelection = null;
  let targets = readingTargets(range);
  const dialog = document.querySelector('dialog');
  dialog.setAttribute('aria-label','جهت متن در مطالعه');
  dialog.innerHTML = '<header>جهت متن در مطالعه'+btn('close','close','بستن')+'</header>'+
    '<p class="direction-scope" aria-live="polite"></p><div class="direction-options"></div>'+
    '<button type="button" class="whole-document">انتخاب همهٔ پاراگراف‌ها</button>';
  const options = dialog.querySelector('.direction-options');
  const scope = dialog.querySelector('.direction-scope');
  const whole = dialog.querySelector('.whole-document');
  const choices = [['rtl','راست‌به‌چپ'],['ltr','چپ‌به‌راست'],['auto','براساس متن هر پاراگراف']];
  function update() {
    scope.textContent = targets.length ? fa(targets.length)+' بخش از نوشته انتخاب شده است.' :
      'بخشی از متن را در نمای مطالعه انتخاب کنید، یا همهٔ پاراگراف‌ها را انتخاب کنید.';
    options.replaceChildren();
    for (const [direction,label] of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.disabled = !targets.length;
      const current = targets.length && targets.every(block =>
        (active.readingDirections?.[blockKeys.get(block)] || 'auto') === direction);
      button.setAttribute('aria-pressed',Boolean(current));
      button.onclick = () => {
        const overrides = active.readingDirections || {};
        for (const block of targets) {
          const key = blockKeys.get(block);
          if (direction === 'auto') delete overrides[key];
          else overrides[key] = direction;
          block.dir = direction;
        }
        active.readingDirections = overrides;
        persist();
        dialog.close();
        if (range && paper.contains(range.commonAncestorContainer)) {
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
      };
      options.append(button);
    }
  }
  whole.onclick = () => {
    targets = [...paper.querySelectorAll(readingBlockSelector)].filter(block => blockKeys.has(block));
    whole.hidden = true;
    update();
    options.firstElementChild.focus();
  };
  update();
  dialog.showModal();
});
