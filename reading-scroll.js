let disconnectReadingScroll = () => {};

function smoothWheel(pane, reducedMotion) {
  let frame = 0;
  let destination = 0;
  let lastTime;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = undefined;
  };
  const advance = time => {
    const position = pane.scrollTop;
    const limit = Math.max(0, pane.scrollHeight - pane.clientHeight);
    destination = Math.min(destination, limit);
    const distance = destination - position;
    if (Math.abs(distance) < 2 || reducedMotion.matches) {
      pane.scrollTo({top:destination, behavior:'instant'});
      stop();
      return;
    }
    const elapsed = lastTime === undefined ? 16 : Math.min(32, time - lastTime);
    const step = Math.max(1, Math.abs(distance) * (1 - Math.exp(-elapsed / 54)));
    pane.scrollTo({top:position + Math.sign(distance) * step, behavior:'instant'});
    lastTime = time;
    frame = requestAnimationFrame(advance);
  };

  pane.addEventListener('wheel', event => {
    const delta = event.deltaY;
    const discrete = event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
      Math.abs(delta) >= 80 && (delta % 100 === 0 || delta % 120 === 0);
    if (!discrete || reducedMotion.matches || !event.cancelable || event.defaultPrevented ||
        !delta || event.deltaX || event.ctrlKey || event.shiftKey) {
      stop();
      return;
    }
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 28 :
      event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? pane.clientHeight : 1;
    const limit = Math.max(0, pane.scrollHeight - pane.clientHeight);
    const base = frame ? destination : pane.scrollTop;
    destination = Math.max(0, Math.min(limit, base + delta * unit));
    if (!frame && Math.abs(base - destination) < 1) return;
    event.preventDefault();
    if (!frame) frame = requestAnimationFrame(advance);
  }, {passive:false});
  for (const type of ['pointerdown', 'keydown']) pane.addEventListener(type, stop);
  return stop;
}

function connectReadingScroll(editor) {
  const reader = $('.reader');
  const header = $('.studio-head');
  const progress = $('.reading-progress');
  const thumb = $('.reading-thumb');
  const backToTop = $('.back-to-top');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let lastPosition = 0;
  let lastLimit = 0;
  let observedPaper;
  let drag;
  let thumbSize = 0;
  const syncButton = $('.sync-scroll');
  const expectedScrolls = new WeakMap();
  const stopReaderWheel = smoothWheel(reader, reducedMotion);
  const stopEditorWheel = editor ? smoothWheel(editor, reducedMotion) : null;
  let syncSource = editor;

  const scrollLimit = (pane = reader) => Math.max(0, pane.scrollHeight - pane.clientHeight);

  function syncPanes(source) {
    if (!editor || !prefs.syncScroll) return;
    const limit = scrollLimit(source);
    if (limit <= 1) return;
    syncSource = source;
    const target = source === reader ? editor : reader;
    const fraction = Math.min(1, Math.max(0, source.scrollTop / limit));
    const position = fraction * scrollLimit(target);
    if (Math.abs(target.scrollTop - position) < 1) return;
    if (target === reader) stopReaderWheel();
    else stopEditorWheel();
    target.scrollTo({top:position, behavior:'instant'});
    expectedScrolls.set(target, target.scrollTop);
  }

  function isSyncedScroll(pane) {
    const expected = expectedScrolls.get(pane);
    expectedScrolls.delete(pane);
    return expected !== undefined && Math.abs(expected - pane.scrollTop) < 1;
  }

  const setHeaderHidden = hidden => {
    if (hidden && header.contains(document.activeElement)) {
      if (document.activeElement.matches(':focus-visible')) return;
      document.activeElement.blur();
    }
    header.classList.toggle('reading-header-hidden', hidden);
    header.inert = hidden;
  };

  const measure = () => {
    const limit = scrollLimit();
    const position = Math.max(0, reader.scrollTop);
    const scrollable = limit > 1;
    const atEnd = scrollable && limit - position <= 1;
    const fraction = atEnd ? 1 : scrollable ? Math.min(1, position / limit) : 0;
    progress.hidden = !scrollable;
    const height = progress.clientHeight;
    thumbSize = Math.min(height / 2, Math.max(24, height * reader.clientHeight / (reader.scrollHeight || 1)));
    progress.style.setProperty('--reading-fraction', fraction);
    progress.style.setProperty('--reading-thumb-size', thumbSize + 'px');
    progress.style.setProperty('--reading-thumb-offset', (height - thumbSize) * fraction + 'px');
    progress.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
    const showBackToTop = scrollable && position >= Math.min(120, limit / 4);
    backToTop.classList.toggle('is-visible', showBackToTop);
    backToTop.inert = !showBackToTop;
    if (!scrollable || position <= 1) setHeaderHidden(false);
  };

  const observer = new ResizeObserver(() => {
    if (syncSource) syncPanes(syncSource);
    measure();
  });
  observer.observe(reader);
  if (editor) {
    observer.observe(editor);
    editor.addEventListener('scroll', () => {
      if (!isSyncedScroll(editor)) syncPanes(editor);
    }, {passive:true});
    syncButton.setAttribute('aria-pressed', String(prefs.syncScroll));
    syncButton.onclick = () => {
      prefs.syncScroll = !prefs.syncScroll;
      syncButton.setAttribute('aria-pressed', String(prefs.syncScroll));
      expectedScrolls.delete(editor);
      expectedScrolls.delete(reader);
      syncPanes(syncSource);
      persist();
    };
  }
  const measureHeader = () => header.style.setProperty('--reading-header-height', header.offsetHeight + 'px');
  measureHeader();
  const headerObserver = new ResizeObserver(measureHeader);
  headerObserver.observe(header);
  const observePaper = () => {
    const paper = reader.firstElementChild;
    if (paper === observedPaper) return;
    if (observedPaper) observer.unobserve(observedPaper);
    observedPaper = paper;
    if (paper) observer.observe(paper);
    if (syncSource) syncPanes(syncSource);
    measure();
  };
  observePaper();
  lastLimit = scrollLimit();
  const contentObserver = new MutationObserver(observePaper);
  contentObserver.observe(reader, {childList:true});

  reader.addEventListener('scroll', () => {
    const position = Math.max(0, reader.scrollTop);
    const delta = position - lastPosition;
    const limit = scrollLimit();
    const clampedByResize = limit < lastLimit && limit - position <= 1 && delta < 0;
    lastLimit = limit;
    const synchronized = isSyncedScroll(reader);
    if (!synchronized && !clampedByResize) syncPanes(reader);
    if (drag || synchronized || clampedByResize) {
      lastPosition = position;
    } else if (position <= 1 || delta <= -10) {
      setHeaderHidden(false);
      lastPosition = position;
    } else if (delta >= 10) {
      if (!header.inert && limit > header.offsetHeight + 1) {
        setHeaderHidden(true);
      }
      lastPosition = position;
    }
    measure();
  }, {passive:true});

  const dragTo = clientY => {
    const bounds = progress.getBoundingClientRect();
    const travel = bounds.height - thumbSize;
    if (travel <= 0) return;
    const fraction = (clientY - bounds.top - drag.offset) / travel;
    reader.scrollTo({top:Math.max(0, Math.min(1, fraction)) * scrollLimit(), behavior:'instant'});
    syncPanes(reader);
    lastPosition = reader.scrollTop;
    lastLimit = scrollLimit();
    measure();
  };
  progress.onpointerdown = event => {
    if (drag || event.button !== 0) return;
    stopReaderWheel();
    const offset = event.target === thumb ? event.clientY - thumb.getBoundingClientRect().top : thumbSize / 2;
    drag = {pointerId:event.pointerId, offset};
    progress.classList.add('is-dragging');
    progress.setPointerCapture(event.pointerId);
    dragTo(event.clientY);
  };
  progress.onpointermove = event => {
    if (drag?.pointerId === event.pointerId) dragTo(event.clientY);
  };
  progress.onlostpointercapture = () => {
    drag = null;
    progress.classList.remove('is-dragging');
  };
  progress.onkeydown = event => {
    const deltas = {
      ArrowUp:-40, ArrowDown:40, PageUp:-reader.clientHeight, PageDown:reader.clientHeight,
      Home:-reader.scrollTop, End:scrollLimit() - reader.scrollTop
    };
    if (!Object.hasOwn(deltas, event.key)) return;
    event.preventDefault();
    stopReaderWheel();
    reader.scrollBy({top:deltas[event.key], behavior:reducedMotion.matches ? 'instant' : 'smooth'});
  };

  backToTop.onclick = () => {
    stopReaderWheel();
    reader.focus({preventScroll:true});
    setHeaderHidden(false);
    reader.scrollTo({top:0, behavior:reducedMotion.matches ? 'instant' : 'smooth'});
  };
  disconnectReadingScroll = () => {
    observer.disconnect();
    headerObserver.disconnect();
    contentObserver.disconnect();
    stopReaderWheel();
    stopEditorWheel?.();
    syncButton.onclick = null;
    setHeaderHidden(false);
    disconnectReadingScroll = () => {};
  };
}
