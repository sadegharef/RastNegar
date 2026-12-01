let dockTimer;
let resultIndex = -1;

function dockMarkup() {
  return '<nav class="dock-zone" aria-label="ابزارهای دفتر">'+
    '<button class="dock-handle" type="button" aria-label="نمایش نوار جست‌وجو">'+icon('search')+'جست‌وجو</button>'+
    '<div class="dock-body"><section class="finder" hidden aria-label="جست‌وجو در کتابخانه">'+
    '<div class="finder-head"><button class="library-link" data-act="library">کتابخانهٔ من '+icon('left')+'</button>'+btn('dismiss','close','بستن جست‌وجو')+'</div>'+
    '<div id="filters" class="finder-filters"><button data-filter="all">همهٔ نوشته‌ها <small></small></button><button data-filter="fav">نشان‌شده‌ها <small></small></button></div><div class="entries" id="search-results"></div>'+
    '<span class="sr-only" role="status" id="result-count"></span></section>'+
    '<section id="dock-settings" class="appearance-panel" role="dialog" aria-label="تنظیمات نمایش" hidden></section>'+
    '<div class="dock"><button class="dock-new" type="button" data-act="new" title="نوشتهٔ تازه" aria-label="نوشتهٔ تازه">'+icon('plus')+'</button>'+
    '<div class="search">'+icon('search')+'<input type="search" aria-label="جست‌وجو در نوشته‌ها" aria-controls="search-results" autocomplete="off" placeholder="جست‌وجو در نوشته‌ها…"><kbd dir="ltr">'+(/Mac/.test(navigator.platform)?'⌘ K':'Ctrl K')+'</kbd></div>'+
    '<i class="dock-divider"></i>'+btn('import','upload','ورود فایل مارک‌داون')+btn('settings','settings','تنظیمات نمایش')+
    '<button class="iconbtn dock-pin" type="button" aria-label="ثابت نگه‌داشتن نوار هنگام مطالعه" title="ثابت نگه‌داشتن نوار هنگام مطالعه"><svg class="ico" viewBox="0 0 24 24"><path d="M8 3h8l-1 7 3 3v2H6v-2l3-3zM12 15v6"/></svg></button>'+
    '</div></div></nav>';
}

function revealDock() {
  clearTimeout(dockTimer);
  const zone = $('.dock-zone');
  zone.classList.remove('asleep');
  $('.dock-body').inert = false;
}

function scheduleHide(delay = 700) {
  clearTimeout(dockTimer);
  dockTimer = setTimeout(() => {
    const zone = $('.dock-zone');
    if (mode !== 'read' || prefs.dockPinned || !$('.finder').hidden || !$('#dock-settings').hidden || zone.matches(':hover') ||
        zone.querySelector(':focus-visible') || zone.contains(document.activeElement) && document.activeElement.matches('input')) return;
    zone.classList.add('asleep');
    $('.dock-body').inert = true;
  }, delay);
}

function updateDockMode() {
  revealDock();
  $('.dock-pin').setAttribute('aria-pressed', String(Boolean(prefs.dockPinned)));
  document.body.dataset.mode = mode;
  scheduleHide(3200);
}

function dismissSearch() {
  $('.finder').hidden = true;
  resultIndex = -1;
  scheduleHide();
}

function openSearch() {
  closeSettings();
  revealDock();
  $('.finder').hidden = false;
  renderSearchResults();
  $('.search input').focus({preventScroll:true});
}

function closeSettings(restoreFocus = false) {
  const panel = $('#dock-settings');
  if (panel.hidden) return;
  panel.hidden = true;
  const trigger = $('[data-act=settings]');
  trigger.setAttribute('aria-expanded', 'false');
  if (restoreFocus) trigger.focus({preventScroll:true});
  scheduleHide();
}

function toggleSettings() {
  const panel = $('#dock-settings');
  if (!panel.hidden) { closeSettings(true); return; }
  dismissSearch();
  revealDock();
  renderSettings();
  panel.hidden = false;
  $('[data-act=settings]').setAttribute('aria-expanded','true');
  panel.querySelector('[data-act=close-settings]').focus({preventScroll:true});
}

function normalizeSearch(value) {
  return value.normalize('NFKC').replace(/ي|ى/g,'ی').replace(/ك/g,'ک')
    .replace(/[\u064b-\u065f\u0670]/g,'').replace(/[\s\u200c]+/g,' ').trim().toLocaleLowerCase();
}

function renderSearchResults(animate = false) {
  if ($('.finder').hidden) return;
  for (const chip of document.querySelectorAll('#filters [data-filter]')) {
    chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter));
    chip.querySelector('small').textContent = fa(chip.dataset.filter === 'all' ? docs.length : docs.filter(d=>d.fav).length);
  }
  const term = normalizeSearch(query);
  const matches = [];
  for (const doc of docs) {
    if (filter === 'fav' && !doc.fav) continue;
    const heading = normalizeSearch(title(doc));
    const hitTitle = heading.includes(term);
    const body = doc.body.replace(/data:image\/[^)\s]+/gi,'');
    if (!hitTitle && !normalizeSearch(body).includes(term)) continue;
    const line = term && body.split('\n').find(line => !line.startsWith('# ') && normalizeSearch(line).includes(term));
    matches.push({ doc, hitTitle, detail:line?.trim().slice(0,100) || doc.category+' · '+date(doc.date) });
  }
  matches.sort((a,b) => Number(b.hitTitle)-Number(a.hitTitle) || b.doc.date-a.doc.date);
  $('.entries').innerHTML = matches.map(({doc,detail}) =>
    '<button class="entry" data-id="'+escapeText(doc.id)+'">'+icon('file')+'<span><strong>'+escapeText(title(doc))+'</strong><small>'+escapeText(detail)+'</small></span>'+
    (doc.fav?icon('star'):'')+'</button>'
  ).join('') || '<p class="empty">نوشته‌ای پیدا نشد.</p>';
  $('#result-count').textContent = fa(matches.length)+' نوشته';
  if (animate) {
    const results = $('#search-results');
    results.scrollTop = 0;
    results.getAnimations().forEach(animation => animation.cancel());
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      results.animate([{opacity:.45, transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:170,easing:'ease-out'});
    }
  }
  resultIndex = -1;
}

function connectDock() {
  const zone = $('.dock-zone');
  const search = $('.search input');
  const panel = $('.finder');
  const settingsButton = $('[data-act=settings]');
  settingsButton.setAttribute('aria-controls','dock-settings');
  settingsButton.setAttribute('aria-haspopup','dialog');
  settingsButton.setAttribute('aria-expanded','false');
  $('.dock-handle').onclick = openSearch;
  $('.dock-pin').onclick = () => {
    prefs.dockPinned = !prefs.dockPinned;
    persist();
    updateDockMode();
  };
  search.addEventListener('focus', () => { if (panel.hidden) openSearch(); });
  search.addEventListener('click', () => { if (panel.hidden) openSearch(); });
  search.addEventListener('input', () => { query = search.value; panel.hidden = false; renderSearchResults(); });
  zone.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') revealDock(); });
  zone.addEventListener('pointerleave', () => scheduleHide());
  zone.addEventListener('focusout', e => {
    if (!zone.contains(e.relatedTarget)) dismissSearch();
  });
  // Keep the result panel open when buttons inside it receive focus.
  zone.addEventListener('click', e => {
    const action = e.target.closest('[data-act]')?.dataset.act;
    if (action) {
      dismissSearch();
      if (action === 'close-settings') closeSettings(true);
      if (action === 'dismiss') $('.work').focus({preventScroll:true});
    }
  });
  zone.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('#dock-settings').hidden) { closeSettings(true); e.preventDefault(); return; }
      dismissSearch();
      $('.work').focus({preventScroll:true});
      e.preventDefault();
      return;
    }
    if (panel.hidden || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    const rows = [...panel.querySelectorAll('.entry')];
    if (!rows.length) return;
    const focused = rows.indexOf(document.activeElement);
    if (['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      resultIndex = focused < 0 ? (e.key==='ArrowDown'?0:rows.length-1) :
        (focused+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;
      rows[resultIndex].focus();
    } else if (e.key === 'Enter' && e.target === search) {
      e.preventDefault();
      rows[0].click();
    }
  });
  const dismissOutsideSettings = e => {
    if (!e.target.closest('#dock-settings,[data-act=settings]')) closeSettings();
  };
  document.addEventListener('focusin', dismissOutsideSettings);
  document.addEventListener('pointerdown', e => {
    if (!zone.contains(e.target)) dismissSearch();
    dismissOutsideSettings(e);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Tab' && document.activeElement === $('.dock-handle')) revealDock();
  });
}
