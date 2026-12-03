let disconnectReadingScroll = () => {};

function connectReadingScroll() {
  const reader = $('.reader');
  const header = $('.studio-head');
  const progress = $('.reading-progress');
  const backToTop = $('.back-to-top');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let lastPosition = 0;
  let observedPaper;

  const setHeaderHidden = hidden => {
    if (hidden && header.contains(document.activeElement)) {
      if (document.activeElement.matches(':focus-visible')) return;
      document.activeElement.blur();
    }
    header.classList.toggle('reading-header-hidden', hidden);
    header.inert = hidden;
  };

  const measure = () => {
    const limit = reader.scrollHeight - reader.clientHeight;
    const position = Math.max(0, reader.scrollTop);
    const scrollable = limit > 1;
    const atEnd = scrollable && limit - position <= 1;
    const fraction = atEnd ? 1 : scrollable ? Math.min(1, position / limit) : 0;
    progress.hidden = !scrollable;
    progress.style.setProperty('--reading-progress', fraction);
    progress.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
    backToTop.hidden = !atEnd;
    if (!scrollable || position <= 1) setHeaderHidden(false);
  };

  const observer = new ResizeObserver(measure);
  observer.observe(reader);
  const headerObserver = new ResizeObserver(() => {
    header.style.setProperty('--reading-header-height', header.offsetHeight + 'px');
  });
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
  const contentObserver = new MutationObserver(observePaper);
  contentObserver.observe(reader, {childList:true});

  reader.addEventListener('scroll', () => {
    const position = Math.max(0, reader.scrollTop);
    const delta = position - lastPosition;
    if (position <= 1 || delta <= -10) {
      setHeaderHidden(false);
      lastPosition = reader.scrollTop;
    } else if (delta >= 10) {
      const height = header.offsetHeight;
      if (!header.inert && reader.scrollHeight - reader.clientHeight > height + 1) {
        setHeaderHidden(true);
      }
      lastPosition = reader.scrollTop;
    }
    measure();
  }, {passive:true});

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
