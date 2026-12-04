const paths={
 bookmark:'M6 3h12v18l-6-4-6 4z',highlighter:'m14 4 6 6-8 8-6-6zm-8 8-2 6 3 2 5-2M3 22h12',
 pen:'M4 20l5-1 11-11-4-4L5 15z M13 7l4 4 M4 22h16',plus:'M12 5v14M5 12h14',search:'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',book:'M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1zm0 0v15',star:'m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.5l-5.7 3.1 1.1-6.4-4.6-4.5 6.4-.9z',file:'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 16h6',list:'M4 6h16M7 12h13M10 18h10',settings:'M4 6h9m4 0h3M4 12h3m4 0h9M4 18h10m4 0h2M13 3v6M8 9v6M15 15v6',upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',down:'M12 3v13m-5-5 5 5 5-5M4 16v4h16v-4',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',split:'M3 4h18v16H3zM12 4v16',check:'m4 13 4 4L19 6',calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',left:'m14 6-6 6 6 6',menu:'M3 6h18M3 12h18M3 18h18',close:'M5 5l14 14M19 5 5 19',folder:'M3 7V5h7l2 3h9v12H3z',text:'M4 5h16M8 10h12M5 15h15M10 20h10',quote:'M6 8h4v6H5l-1 4m10-10h4v6h-5l-1 4'};
const icon=n=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[n]+'"/></svg>';
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initial=[
 ['هنرِ آهسته نوشتن','یادداشت',`نوشتن، فرصتی برای مکث کردن است. در میان شلوغی روزمره، گاهی کافی‌ست صفحه‌ای تازه باز کنیم و بگذاریم کلمه‌ها با ریتم خودشان کنار هم بنشینند.

## فضایی برای تمرکز

پیش از آن‌که اولین جمله را بنویسید، کمی به فضای اطرافتان نگاه کنید. نور ملایم، یک فنجان چای و صفحه‌ای خلوت، شروع خوبی برای یک یادداشت تازه‌اند.

> «آرام‌تر که می‌نویسیم، صدای فکرهایمان را واضح‌تر می‌شنویم.»

## از یک جمله شروع کنید

لازم نیست از همان ابتدا همه‌چیز روشن باشد. یک جمله دربارهٔ چیزی که امروز دیدید بنویسید. فردا که به آن برگردید، شاید همان جمله آغاز نوشته‌ای بلندتر باشد.`],
 ['راهنمای مارک‌داون','راهنما',markdownGuide],
 ['ایده‌های پراکنده','یادداشت','## برای روزهای بعد\n\n- نوشتن دربارهٔ یک مسیر آشنا\n- ثبت گفت‌وگویی که در ذهن مانده است\n- برگشتن به کتابی نیمه‌تمام'],
 ['دفترچهٔ سفر','سفرنامه','## جادهٔ شمال\n\nصبح زود راه افتادیم. هنوز مه روی دامنه نشسته بود و از پنجره بوی خاک می‌آمد.'],
 ['فهرست کتاب‌ها','فهرست','## برای خواندن\n\n- گلستان\n- هشت کتاب\n- قصه‌های مجید']
];
const key='rastnegar-v1';let restored;try{restored=JSON.parse(localStorage.getItem(key))}catch{}
let docs=Array.isArray(restored?.docs)?restored.docs:initial.map(([name,category,body],i)=>({id:'sample'+i,body:'# '+name+'\n\n'+body,category,date:Date.now()-i*86400000,fav:i===1,cover:i===0}));
// Upgrade only an untouched sample. Keep a customized guide as its own document.
function upgradeGuide() {
  const previous = docs.find(doc => doc.id === 'sample1');
  if (!previous || previous.guideVersion) return false;
  if (docs.some(doc => doc.id === 'guide-v2')) { previous.guideVersion = 2; return true; }
  const heading = '# راهنمای مارک‌داون\n\n';
  if (previous.body === heading + originalGuide || previous.body === heading + markdownGuide) {
    previous.body = heading + markdownGuide;
    previous.guideVersion = 2;
  } else {
    previous.guideVersion = 2;
    docs.push({id:'guide-v2',body:heading+markdownGuide,category:'راهنما',date:Date.now(),fav:false,cover:false,guideVersion:2});
  }
  return true;
}
let active=docs.find(d=>d.id===restored?.active)||docs[0],prefs={theme:'warm',font:'Vazir',size:17,dockPinned:true,wide:false,coverColors:true,syncScroll:true,...restored?.prefs},mode=docs.length?'read':'library',filter='all',query='',stored=true;
const $=s=>document.querySelector(s),fa=n=>Number(n).toLocaleString('fa-IR'),date=n=>new Date(n).toLocaleDateString('fa-IR',{day:'numeric',month:'long',year:'numeric'}),title=d=>d.body.match(/^#\s+(.+)$/m)?.[1]||d.fileName?.replace(/\.(md|markdown|txt)$/i,'')||d.body.split('\n').find(s=>s.trim())?.slice(0,60)||'نوشتهٔ بی‌عنوان';
const btn=(act,ic,label,classes='')=>'<button class="iconbtn '+classes+'" data-act="'+act+'" title="'+label+'" aria-label="'+label+'">'+icon(ic)+'</button>';
function persist(){try{localStorage.setItem(key,JSON.stringify({docs,active:active?.id ?? null,prefs}));stored=true}catch{stored=false}status()}
function appearance(){document.body.dataset.theme=prefs.theme;document.documentElement.style.setProperty('--readfont',prefs.font==='Vazir'?'var(--font)':prefs.font+', Tahoma, sans-serif');document.documentElement.style.setProperty('--size',prefs.size+'px')}
function shell() {
  $('#app').innerHTML = `<main class="main studio">
    <header class="studio-head">
      <div class="wordmark"><span class="mark">${icon('pen')}</span><strong>راست‌نگار</strong></div>
      <div class="tabs" aria-label="نمای نوشته"></div>
      <div class="head-actions">${readingDirectionButton()}${btn('fav','star','نشان‌کردن نوشته')}${btn('export','down','دریافت فایل مارک‌داون')}</div>
    </header>
    <div class="doc-bar"><div class="crumb"><button data-act="library" class="library-link">${icon('book')}کتابخانه</button>${icon('left')}<b id="crumb"></b></div><button type="button" class="width-toggle" aria-pressed="false"><svg class="ico" viewBox="0 0 24 24"><path d="M3 5v14m18-14v14M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3"/></svg>تمام‌عرض</button><button type="button" class="sync-scroll" aria-pressed="true" hidden>اسکرول هم‌زمان</button>${readingAnnotationControls()}<span class="saved" role="status"></span></div>
    <div class="work" tabindex="-1"></div>
    <footer class="desk-status"><span id="words"></span><span id="line-count"></span><span id="cursor-line" hidden></span><span class="status-format" lang="en">Markdown</span></footer>
  </main>${dockMarkup()}
  <aside class="update-notice" aria-label="به‌روزرسانی برنامه" hidden>
    <span class="update-notice-icon">${icon('down')}</span>
    <p role="status"></p><button type="button">به‌روزرسانی</button>
  </aside>
  <div class="annotation-popup" role="group" hidden></div><dialog></dialog><div id="drop-hint" hidden>${icon('upload')}فایل را رها کنید تا باز شود</div><input multiple id="import" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden>`;
  appearance();
  connectDock();
  connectReadingAnnotations();
  const upgraded = upgradeGuide();
  refresh();
  if (upgraded) persist();
  connectFileImport();
  $('.width-toggle').onclick = () => {
    prefs.wide = !prefs.wide;
    applyReadingWidth();
    persist();
  };
}
function side(){ renderSearchResults(); }
function status() {
  $('.saved').innerHTML = icon(stored?'check':'file') + (stored?'ذخیره شده':'ذخیره نشد؛ فایل را دریافت کنید');
  $('#words').textContent = fa(count()) + ' واژه';
  $('#line-count').textContent = fa(active ? lineCount(active.body) : 0) + ' خط';
  updateCursorLine();
}

function lineCount(source) {
  return (source.match(/\r\n|\r|\n/g)?.length || 0) + 1;
}

function updateCursorLine() {
  const editor = $('.editor textarea');
  const indicator = $('#cursor-line');
  indicator.hidden = !editor;
  if (!editor) return;
  const caret = editor.selectionDirection === 'backward' ? editor.selectionStart : editor.selectionEnd;
  indicator.textContent = 'نشانگر: خط ' + fa(lineCount(editor.value.slice(0, caret)));
}
function count(){return(active?.body.match(/[\p{L}\p{N}][\p{L}\p{N}\u200c]*/gu)||[]).length}
function labels() {
  $('#crumb').textContent = active ? title(active) : 'نوشته‌های من';
  const favorite = $('[data-act=fav]');
  favorite.classList.toggle('active', !!active?.fav);
  favorite.setAttribute('aria-pressed', !!active?.fav);
  favorite.title = active?.fav ? 'برداشتن نشان' : 'نشان‌کردن نوشته';
  favorite.setAttribute('aria-label', favorite.title);
  side();
  status();
}
function article() {
  const area = $('.reader');
  if (!area) return;
  const fragment = renderMarkdown(active.body);
  const first = fragment.firstElementChild;
  const heading = first?.tagName === 'H1' ? first : null;
  area.innerHTML = '<article class="paper"><div class="label">' + escapeText(active.category) +
    '</div><h1 dir="auto"></h1><div class="meta"><span>' + icon('calendar') + date(active.date) +
    '</span>·<span>' + icon('clock') + fa(Math.max(1, Math.ceil(count()/180))) +
    ' دقیقه مطالعه</span></div>' +
    '<div class="prose"></div></article>';
  const displayTitle = area.querySelector('h1');
  if (heading) {
    displayTitle.append(...heading.childNodes);
    heading.remove();
  } else {
    displayTitle.textContent = title(active);
  }
  area.querySelector('.prose').append(fragment);
  prepareReadingBlocks(area.querySelector('.paper'));
  for (const table of area.querySelectorAll('.prose table')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'table-scroll';
    table.replaceWith(wrapper);
    wrapper.append(table);
  }
  if (currentCover()) area.querySelector('.prose').before(coverCanvas(currentCover()));
}
function confirmDelete(id) {
  const doc = docs.find(item => item.id === id);
  if (!doc) return;
  const dialog = $('dialog');
  dialog.setAttribute('aria-label', 'حذف نوشته');
  dialog.innerHTML = '<header>حذف نوشته</header><p>«'+escapeText(title(doc))+'» از کتابخانهٔ این مرورگر حذف شود؟</p>'+
    '<div class="delete-actions"><button data-act="close" autofocus>انصراف</button><button class="confirm-delete">حذف نوشته</button></div><small role="alert"></small>';
  dialog.showModal();
  dialog.querySelector('.confirm-delete').onclick = () => {
    const remaining = docs.filter(item => item !== doc);
    const next = active === doc ? remaining[0] : active;
    try {
      localStorage.setItem(key, JSON.stringify({docs:remaining,active:next?.id ?? null,prefs}));
    } catch {
      dialog.querySelector('[role=alert]').textContent = 'ذخیرهٔ تغییر ممکن نشد. دوباره تلاش کنید.';
      return;
    }
    stored = true;
    docs = remaining;
    active = next;
    if (doc.fileName) {
      importedFileHandles.delete(doc.id);
      useFileHandleStore('readwrite', store => store.delete(doc.id));
    }
    dialog.close();
    refresh();
    ($('.library-row') || $('.library-page .new'))?.focus({preventScroll:true});
  };
}
function showLibrary() {
  const work = $('.work');
  const sorted = [...docs].sort((a,b) => b.date-a.date);
  const rows = sorted.map(doc => '<li><button class="library-row" data-id="'+escapeText(doc.id)+'">'+
    '<span class="file-symbol">'+icon('file')+'</span><span class="library-title" dir="auto">'+escapeText(title(doc))+'</span>'+
    (doc.fav ? '<span class="library-star" aria-label="نشان‌شده">'+icon('star')+'</span>' : '')+
    '<small>'+date(doc.date)+'</small>'+icon('left')+'</button><button class="iconbtn delete-note" data-delete="'+escapeText(doc.id)+'" aria-label="حذف '+escapeText(title(doc))+'" title="حذف نوشته"><svg class="ico" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg></button></li>').join('');
  work.classList.remove('split');
  work.innerHTML = '<section class="library-page"><header><div><h1>نوشته‌های من</h1><span>'+fa(docs.length)+
    ' نوشته · به ترتیب آخرین ویرایش</span></div>'+(active ? '<button data-mode="read">بازگشت به نوشته '+icon('left')+'</button>' : '')+
    '</header>'+(rows ? '<ul>'+rows+'</ul>' : '<p>هنوز نوشته‌ای در کتابخانه ندارید.</p><button class="new" data-act="new">نوشتهٔ تازه</button>')+'</section>';
  $('#crumb').textContent = 'نوشته‌های من';
}
function applyReadingWidth() {
  document.body.classList.toggle('wide-reading', prefs.wide);
  $('.width-toggle').setAttribute('aria-pressed', String(prefs.wide));
}

function refresh() {
  disconnectReadingScroll();
  $('.sync-scroll').hidden = mode !== 'split';
  updateDockMode();
  applyReadingWidth();
  applyCoverColors();
  labels();
  if (mode === 'library') { showLibrary(); renderReadingAnnotations(); return; }
  $('.tabs').innerHTML = [['read','eye','مطالعه'],['edit','pen','ویرایش'],['split','split','نمای دوگانه']]
    .map(([id, glyph, label]) => '<button class="tab '+(mode === id ? 'sel' : '')+
      '" data-mode="'+id+'" aria-pressed="'+(mode === id)+'">'+icon(glyph)+label+'</button>').join('');
  const work = $('.work');
  work.classList.toggle('split', mode === 'split');
  work.innerHTML = (mode !== 'read' ? '<div class="editor"><div class="cover-editor"></div>'+formatToolbar()+
    '<textarea dir="auto" aria-label="متن مارک‌داون" spellcheck="false"></textarea></div>' : '')+
    (mode !== 'edit' ? '<div class="reading-pane"><section id="reading-text" class="reader" tabindex="0" aria-label="متن نوشته"></section>'+
      '<div class="reading-progress" role="scrollbar" tabindex="0" aria-controls="reading-text" aria-label="پیمایش متن" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden><span class="reading-track"></span><span class="reading-thumb"></span></div>'+
      '<button class="back-to-top" type="button" aria-label="بازگشت به ابتدای متن" title="ابتدای متن" inert><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20V5m-6 6 6-6 6 6"/></svg></button></div>' : '');
  const editor = $('.editor textarea');
  if (editor) {
    renderCoverEditor();
    editor.value = active.body;
    editor.onselectionchange = updateCursorLine;
    editor.onclick = updateCursorLine;
    editor.onkeyup = updateCursorLine;
    editor.oninput = () => {
      active.body = editor.value;
      active.date = Date.now();
      persist();
      labels();
      article();
    };
  }
  article();
  renderReadingAnnotations();
  updateCursorLine();
  if (mode !== 'edit') connectReadingScroll(mode === 'split' ? editor : null);
}
function makeDoc(body, category, fileName) {
  return {id:crypto.randomUUID(), body, category, fileName, date:Date.now(), fav:false, cover:false};
}

function addDocuments(items, selected = items[0]) {
  docs = items.concat(docs);
  active = selected;
  filter = 'all';
  query = '';
  $('.search input').value = '';
  dismissSearch();
  persist();
  refresh();
}

function newDoc(body, category = 'یادداشت') {
  addDocuments([makeDoc(body, category)]);
}
function download(){const url=URL.createObjectURL(new Blob([active.body],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=title(active).replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,120)+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function syncThemeButtons() {
  for (const button of document.querySelectorAll('#dock-settings [data-theme-choice]')) {
    const selected = button.dataset.themeChoice === prefs.theme;
    button.classList.toggle('sel', selected);
    button.setAttribute('aria-pressed', selected);
  }
}
function renderSettings() {
  const dlg = $('#dock-settings');
  const themes = [['warm', 'کاغذی'], ['white', 'روشن'], ['dark', 'تیره']];
  const buttons = themes.map(([id, label]) =>
    '<button data-theme-choice="' + id + '" class="' + (prefs.theme === id ? 'sel' : '') + '">' + label + '</button>'
  ).join('');
  dlg.innerHTML = '<header>تنظیمات نمایش' + btn('close-settings', 'close', 'بستن تنظیمات') + '</header>' +
    '<label>رنگ صفحه</label><div class="themes">' + buttons + '</div>' +
    '<fieldset id="program-palette"><legend>رنگ برنامه</legend></fieldset>' +
    '<label for="font">قلم نوشته</label><select id="font"></select>' +
    '<label for="size">اندازهٔ قلم · <span id="sizeval">' + fa(prefs.size) + '</span></label>' +
    '<input type="range" id="size" min="14" max="26" value="' + prefs.size + '">' +
    '<p class="font-preview" aria-label="نمونهٔ قلم">چشم‌ها را باید شست، جور دیگر باید دید.<br>یک صفحه، ۱۲۳ واژه و کمی آرامش.</p>'+
    '<div id="install-controls" hidden><button type="button" id="install-app" hidden>نصب راست‌نگار</button>'+
    '<p id="install-help" hidden>برای نصب در Chrome، از منوی سه‌نقطه وارد بخش «Cast, save, and share» شوید و «Install page as app» را بزنید.</p></div>';
  connectInstallControls();
  const palette = $('#program-palette');
  const colors = {
    auto: ['هماهنگ با کاور نوشته', 'conic-gradient(#4c7059, #416780, #a34f46, #4c7059)'],
    default: ['رنگ اصلی راست‌نگار', '#a75539'],
    ...coverChoices
  };
  for (const [id, [name, color]] of Object.entries(colors)) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'program-color';
    radio.value = id;
    radio.checked = programPalette() === id;
    radio.setAttribute('aria-label', name);
    radio.style.background = color;
    label.dataset.name = name;
    label.append(radio);
    palette.append(label);
  }
  palette.onchange = event => {
    prefs.palette = event.target.value;
    applyCoverColors();
    persist();
  };
  populateWritingFonts($('#font'), prefs.font);
  $('#font').onchange = e => {
    prefs.font = e.target.value;
    appearance();
    persist();
  };
  $('#size').oninput = e => {
    prefs.size = Number(e.target.value);
    $('#sizeval').textContent = fa(prefs.size);
    appearance();
    persist();
  };
  syncThemeButtons();
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.delete){confirmDelete(d.delete)}else if(d.mode){mode=d.mode;refresh()}else if(d.id){if(mode==='library')mode='read';active=docs.find(doc=>doc.id===d.id);dismissSearch();persist();refresh();$('.work').focus({preventScroll:true})}else if(d.filter){if(filter!==d.filter){filter=d.filter;renderSearchResults(true)}}else if(d.themeChoice){prefs.theme=d.themeChoice;appearance();persist();syncThemeButtons()}else if(d.format){format(d.format)}else switch(d.act){case 'library':dismissSearch();mode='library';refresh();$('.work').focus({preventScroll:true});break;case 'settings':toggleSettings();break;case 'close':$('dialog').close();break;case 'import':$('#import').click();break;case 'export':download();break;case 'fav':active.fav=!active.fav;persist();labels();break;case 'new':mode='edit';newDoc('# نوشتهٔ بی‌عنوان\n\n');$('textarea').focus();$('textarea').setSelectionRange(2,$('textarea').value.indexOf('\n'));break}});
document.addEventListener('keydown', e => {
  if ($('dialog').open) return;
  const typing = e.target.closest('input,textarea,select,[contenteditable=true]');
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey)) {
    e.preventDefault();
    openSearch();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); persist(); }
});
