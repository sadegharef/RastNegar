async function connectAppUpdates() {
  if (location.protocol === 'file:' || !('serviceWorker' in navigator)) return;

  const workers = navigator.serviceWorker;
  const notice = $('.update-notice');
  const message = notice.querySelector('p');
  const button = notice.querySelector('button');
  const readyMessage = 'روی دکمه به‌روزرسانی کلیک کنین تا همه چیز آپدیت بشه.';
  let registration;
  let controller = workers.controller;
  let versionChanged = false;
  let applying = false;
  let reloading = false;
  let activationTimer;

  function showUpdate(text = readyMessage) {
    if (notice.hidden && !versionChanged && !(registration?.active && registration.waiting)) return;
    notice.hidden = false;
    message.textContent = text;
    button.disabled = applying;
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
      showUpdate();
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
    registration.waiting.postMessage({type:'activate-update'});
    activationTimer = setTimeout(() => {
      applying = false;
      showUpdate('به‌روزرسانی کامل نشد. دوباره تلاش کنید.');
    }, 12_000);
  };

  try {
    registration = await workers.register('./sw.js', {updateViaCache:'none'});
  } catch (error) {
    console.warn('Could not register the service worker:', error);
    return;
  }
  const watchInstallation = () => {
    registration.installing?.addEventListener('statechange', () => {
      if (!applying && registration.waiting) showUpdate();
    });
  };
  registration.addEventListener('updatefound', watchInstallation);
  watchInstallation();
  showUpdate();

  function checkForUpdates() {
    if (document.hidden || !navigator.onLine || applying) return;
    registration.update().catch(() => {
      // The current version remains usable when the server is temporarily unreachable.
    });
  }
  document.addEventListener('visibilitychange', checkForUpdates);
  window.addEventListener('online', checkForUpdates);
  setInterval(checkForUpdates, 60_000);
}
