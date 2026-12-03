let installPrompt;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  const button = document.querySelector('#install-app');
  if (button) button.hidden = false;
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  const button = document.querySelector('#install-app');
  if (button) button.hidden = true;
});

// File picker, desktop drops, and installed-app launches share one import path.
async function openDocuments(sources) {
  const imported = [];
  const unsupported = [];
  const failed = [];
  for (const source of sources) {
    try {
      const file = source.kind === 'file' ? await source.getFile() : source;
      if (!/\.(md|markdown|txt)$/i.test(file.name) && !/^text\/(markdown|plain)$/i.test(file.type)) {
        unsupported.push(file.name);
        continue;
      }
      const body = (await file.text()).replace(/^\uFEFF/, '');
      imported.push(makeDoc(body, 'فایل واردشده', file.name));
    } catch (error) {
      console.warn('Could not import document:', error.name, error.message);
      failed.push(source.name);
    }
  }
  if (imported.length) {
    $('dialog[open]')?.close();
    closeSettings();
    mode = 'read';
    addDocuments(imported);
    $('.work').focus({preventScroll:true});
  }
  const notices = [];
  if (unsupported.length) notices.push('فایل Markdown یا متنی انتخاب کنید.\n' + unsupported.join('\n'));
  if (failed.length) notices.push('خواندن این فایل‌ها ممکن نشد. فایل را در پوشهٔ دانلودها ذخیره کنید و دوباره باز کنید.\n' + failed.join('\n'));
  if (notices.length) alert(notices.join('\n\n'));
}

function connectFileImport() {
  $('#import').onchange = event => {
    const files = Array.from(event.target.files);
    event.target.value = '';
    openDocuments(files);
  };
  const hint = $('#drop-hint');
  let depth = 0;
  const reset = () => { depth = 0; hint.hidden = true; };
  const hasFiles = event => event.dataTransfer?.types.includes('Files');
  // Leave the editor's image picker and ordinary text dragging to the browser.
  const inFileInput = event => event.target.closest?.('input[type=file]');
  window.addEventListener('dragenter', event => {
    if (!hasFiles(event)) return;
    depth++;
    if (!inFileInput(event) && !$('dialog[open]')) hint.hidden = false;
  });
  window.addEventListener('dragover', event => {
    if (!hasFiles(event) || inFileInput(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = $('dialog[open]') ? 'none' : 'copy';
  });
  window.addEventListener('dragleave', event => {
    if (hasFiles(event) && --depth <= 0) reset();
  });
  window.addEventListener('drop', event => {
    reset();
    if (!hasFiles(event) || inFileInput(event)) return;
    event.preventDefault();
    if (!$('dialog[open]')) openDocuments(Array.from(event.dataTransfer.files));
  });
  window.addEventListener('dragend', reset);
  window.addEventListener('blur', reset);
  window.launchQueue?.setConsumer(params => {
    if (params.files?.length) openDocuments(params.files);
  });
  openSharedDocuments();
}

async function openSharedDocuments() {
  const page = new URL(location.href);
  const id = page.searchParams.get('shared');
  if (!id) return;
  const scope = new URL('./', page);
  const transfer = new URL('share-markdown', scope);
  transfer.searchParams.set('id', id);
  try {
    const cache = await caches.open('rastnegar-share:' + scope.href);
    const response = await cache.match(transfer.href);
    if (!response || !await cache.delete(transfer.href)) throw new Error('Missing shared files');
    const files = (await response.formData()).getAll('files').filter(file => file instanceof File);
    if (!files.length) throw new Error('Missing shared files');
    await openDocuments(files);
  } catch (error) {
    console.warn('Could not import shared documents:', error);
    alert('فایل اشتراک‌گذاری‌شده باز نشد. دوباره آن را با راست‌نگار به اشتراک بگذارید.');
  } finally {
    page.searchParams.delete('shared');
    history.replaceState(history.state, '', page.href);
  }
}
