async function connectAppUpdates() {
  if (location.protocol === 'file:' || !('serviceWorker' in navigator)) return;

  const workers = navigator.serviceWorker;
  const notice = $('.update-notice');
  const message = notice.querySelector('p');
  const button = notice.querySelector('button');
  const readyMessage = 'آپدیت جدید موجود شد، لطفاً آپدیت کنید';
  let registration;
  let controller = workers.controller;
  let versionChanged = false;
  let applying = false;
  let reloading = false;
  let checking = false;
  let activationTimer;

  function showUpdate(text = readyMessage) {
    notice.hidden = false;
    if (message.textContent !== text) message.textContent = text;
    button.disabled = applying;
  }

  function showWaitingUpdate() {
    if (!applying && (versionChanged || (registration?.active && registration.waiting))) showUpdate();
  }

  function canReload() {
    if (!stored) persist();
    return stored;
  }

  function finishUpdate() {
    if (reloading) return;
    if (canReload()) {
      reloading = true;
      location.reload();
      return;
    }
    applying = false;
    showUpdate('ذخیرهٔ نوشته‌ها ممکن نشد. پس از ذخیره، دوباره به‌روزرسانی را بزنید.');
  }

  workers.addEventListener('controllerchange', async () => {
    const next = workers.controller;
    if (!next || next === controller) return;
    versionChanged ||= Boolean(controller) || applying;
    controller = next;
    if (!applying) {
      showWaitingUpdate();
      return;
    }
    clearTimeout(activationTimer);
    await pendingFileImports;
    finishUpdate();
  });

  button.onclick = async () => {
    if (applying) return;
    applying = true;
    showUpdate('در حال به‌روزرسانی…');
    await pendingFileImports;
    if (versionChanged) {
      finishUpdate();
      return;
    }
    if (!canReload()) {
      applying = false;
      showUpdate('ذخیرهٔ نوشته‌ها ممکن نشد. پس از ذخیره، دوباره به‌روزرسانی را بزنید.');
      return;
    }
    if (!registration?.waiting) {
      applying = false;
      showUpdate();
      return;
    }
    activationTimer = setTimeout(() => {
      applying = false;
      showUpdate('به‌روزرسانی کامل نشد. دوباره تلاش کنید.');
    }, 12_000);
    registration.waiting.postMessage({type:'activate-update'});
  };

  try {
    registration = await workers.register('./sw.js', {updateViaCache:'none'});
  } catch (error) {
    console.warn('Could not register the service worker:', error);
    return;
  }
  const watchInstallation = () => {
    registration.installing?.addEventListener('statechange', showWaitingUpdate);
    showWaitingUpdate();
  };
  registration.addEventListener('updatefound', watchInstallation);
  watchInstallation();

  async function checkForUpdates() {
    if (document.hidden || !navigator.onLine || applying || checking) return;
    checking = true;
    try {
      await registration.update();
      showWaitingUpdate();
    } catch {
      // The current version remains usable when the server is temporarily unreachable.
    } finally {
      checking = false;
    }
  }
  document.addEventListener('visibilitychange', checkForUpdates);
  window.addEventListener('focus', checkForUpdates);
  window.addEventListener('pageshow', checkForUpdates);
  window.addEventListener('online', checkForUpdates);
  setInterval(checkForUpdates, 30_000);
}
