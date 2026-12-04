let installPrompt;
let appInstalled = matchMedia('(display-mode: standalone)').matches;

function updateInstallControls() {
  const controls = document.querySelector('#install-controls');
  if (!controls) return;
  controls.hidden = appInstalled;
  controls.querySelector('#install-app').hidden = !installPrompt;
  controls.querySelector('#install-help').hidden = Boolean(installPrompt) ||
    !navigator.userAgent.includes('Windows') || !navigator.userAgent.includes('Chrome/');
}

function connectInstallControls() {
  updateInstallControls();
  document.querySelector('#install-app').onclick = async () => {
    const prompt = installPrompt;
    if (!prompt) return;
    installPrompt = null;
    try {
      const {outcome} = await prompt.prompt();
      if (outcome === 'accepted') appInstalled = true;
    } catch (error) {
      console.warn('Could not show the install prompt:', error);
    }
    updateInstallControls();
  };
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  updateInstallControls();
});
window.addEventListener('appinstalled', () => {
  appInstalled = true;
  installPrompt = null;
  updateInstallControls();
});

let pendingFileImports = Promise.resolve();
const importedFileHandles = new Map();

// A double launch can arrive while the first copy is still being read.
function openDocuments(sources) {
  const next = pendingFileImports.then(() => importDocuments(sources));
  pendingFileImports = next.catch(console.error);
  return next;
}

function useFileHandleStore(mode, requestFor) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('rastnegar-file-handles', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('handles', {keyPath:'id'});
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction('handles', mode);
      transaction.onabort = () => { db.close(); reject(transaction.error); };
      const request = requestFor(transaction.objectStore('handles'));
      transaction.oncomplete = () => { db.close(); resolve(request.result); };
    };
  }).catch(error => {
    console.warn('Could not access imported file handles:', error);
  });
}

async function sameFileDocument(handle, candidates, handles) {
  if (!handle) return;
  for (const doc of candidates) {
    const previous = handles.get(doc.id);
    if (!previous) continue;
    try {
      if (await handle.isSameEntry(previous)) return doc;
    } catch (error) {
      console.warn('Could not compare imported file handles:', error);
    }
  }
}

async function fileDigest(body) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

// File picker, desktop drops, and installed-app launches share one import path.
async function importDocuments(sources) {
  const added = [];
  const unsupported = [];
  const failed = [];
  let selected;
  let loadedStoredHandles = false;
  for (const source of sources) {
    try {
      const handle = source.kind === 'file' ? source : null;
      const file = handle ? await handle.getFile() : source;
      if (!/\.(md|markdown|txt)$/i.test(file.name) && !/^text\/(markdown|plain)$/i.test(file.type)) {
        unsupported.push(file.name);
        continue;
      }
      const body = (await file.text()).replace(/^\uFEFF/, '');
      const digest = await fileDigest(body);
      const candidates = [...added, ...docs].filter(doc => doc.fileName === file.name);
      if (handle && !loadedStoredHandles && candidates.some(doc => !importedFileHandles.has(doc.id))) {
        const storedHandles = await useFileHandleStore('readonly', store => store.getAll());
        for (const {id, handle:storedHandle} of storedHandles || []) {
          if (!importedFileHandles.has(id)) importedFileHandles.set(id, storedHandle);
        }
        loadedStoredHandles = true;
      }
      let doc = await sameFileDocument(handle, candidates, importedFileHandles);
      if (!doc) {
        doc = candidates.find(item => (!handle || !importedFileHandles.has(item.id)) &&
          (item.fileDigest ? item.fileDigest === digest : item.body === body));
      }
      if (!doc) {
        doc = makeDoc(body, 'فایل واردشده', file.name);
        added.push(doc);
      } else if (doc.fileDigest && doc.fileDigest !== digest && await fileDigest(doc.body) === doc.fileDigest) {
        // Reload external edits only while the library copy still matches the last import.
        doc.body = body;
        doc.date = Date.now();
      }
      if (doc.body === body || !doc.fileDigest) doc.fileDigest = digest;
      if (handle && !importedFileHandles.has(doc.id)) {
        importedFileHandles.set(doc.id, handle);
        // Keep file identity for this session without making the reader wait for IndexedDB.
        void useFileHandleStore('readwrite', store => store.put({id:doc.id, handle}));
      }
      selected ??= doc;
    } catch (error) {
      console.warn('Could not import document:', error.name, error.message);
      failed.push(source.name);
    }
  }
  if (selected) {
    $('dialog[open]')?.close();
    closeSettings();
    mode = 'read';
    addDocuments(added, selected);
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
