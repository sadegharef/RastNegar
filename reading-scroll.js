let disconnectReadingScroll = () => {};

function connectReadingScroll() {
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

  const scrollLimit = () => Math.max(0, reader.scrollHeight - reader.clientHeight);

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
    backToTop.hidden = !scrollable || position < Math.min(120, limit / 4);
    if (!scrollable || position <= 1) setHeaderHidden(false);
  };

  const observer = new ResizeObserver(measure);
  observer.observe(reader);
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
    if (drag || clampedByResize) {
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
    reader.scrollTop = Math.max(0, Math.min(1, fraction)) * scrollLimit();
    lastPosition = reader.scrollTop;
    lastLimit = scrollLimit();
    measure();
  };
  progress.onpointerdown = event => {
    if (drag || event.button !== 0) return;
    const offset = event.target === thumb ? event.clientY - thumb.getBoundingClientRect().top : thumbSize / 2;
    drag = {pointerId:event.pointerId, offset};
    progress.setPointerCapture(event.pointerId);
    dragTo(event.clientY);
  };
  progress.onpointermove = event => {
    if (drag?.pointerId === event.pointerId) dragTo(event.clientY);
  };
  progress.onlostpointercapture = () => { drag = null; };
  progress.onkeydown = event => {
    const deltas = {
      ArrowUp:-40, ArrowDown:40, PageUp:-reader.clientHeight, PageDown:reader.clientHeight,
      Home:-reader.scrollTop, End:scrollLimit() - reader.scrollTop
    };
    if (!Object.hasOwn(deltas, event.key)) return;
    event.preventDefault();
    reader.scrollTop += deltas[event.key];
  };

  backToTop.onclick = () => {
    reader.focus({preventScroll:true});
    setHeaderHidden(false);
    reader.scrollTo({top:0, behavior:reducedMotion.matches ? 'instant' : 'smooth'});
  };
  disconnectReadingScroll = () => {
    observer.disconnect();
    headerObserver.disconnect();
    contentObserver.disconnect();
    setHeaderHidden(false);
    disconnectReadingScroll = () => {};
  };
}
