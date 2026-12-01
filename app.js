const paths={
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
let active=docs.find(d=>d.id===restored?.active)||docs[0],prefs={theme:'warm',font:'Vazir',size:17,dockPinned:true,...restored?.prefs},mode=docs.length?'read':'library',filter='all',query='',stored=true;
const $=s=>document.querySelector(s),fa=n=>Number(n).toLocaleString('fa-IR'),date=n=>new Date(n).toLocaleDateString('fa-IR',{day:'numeric',month:'long',year:'numeric'}),title=d=>d.body.match(/^#\s+(.+)$/m)?.[1]||d.body.split('\n').find(s=>s.trim())?.slice(0,60)||'نوشتهٔ بی‌عنوان';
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
    <div class="doc-bar"><div class="crumb"><button data-act="library" class="library-link">${icon('book')}کتابخانه</button>${icon('left')}<b id="crumb"></b></div><label class="cover-choice">کاور <select id="cover-choice" aria-label="کاور نوشته"><option value="none">بدون کاور</option><option value="forest">جنگل مه‌آلود</option><option value="sunset">غروب کوهستان</option><option value="blue">کوهستان آبی</option></select></label><span class="saved" role="status"></span></div>
    <div class="work" tabindex="-1"></div>
    <footer class="desk-status"><span id="words"></span><span lang="en">Markdown</span></footer>
  </main>${dockMarkup()}<dialog></dialog><input id="import" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden>`;
  appearance();
  connectDock();
  const upgraded = upgradeGuide();
  refresh();
  if (upgraded) persist();
  $('#import').onchange = importFile;
  $('#cover-choice').onchange = event => {
    if (!active) return;
    active.cover = event.target.value === 'none' ? false : event.target.value;
    persist();
    article();
  };
}
function side(){ renderSearchResults(); }
function status(){if(!$('.saved'))return;$('.saved').innerHTML=icon(stored?'check':'file')+(stored?'ذخیره شده':'ذخیره نشد؛ فایل را دریافت کنید');$('#words').textContent=fa(count())+' واژه'}
function count(){return(active?.body.match(/[\p{L}\p{N}][\p{L}\p{N}\u200c]*/gu)||[]).length}
function labels() {
  $('#crumb').textContent = active ? title(active) : 'نوشته‌های من';
  const favorite = $('[data-act=fav]');
  favorite.classList.toggle('active', !!active?.fav);
  favorite.setAttribute('aria-pressed', !!active?.fav);
  favorite.title = active?.fav ? 'برداشتن نشان' : 'نشان‌کردن نوشته';
  favorite.setAttribute('aria-label', favorite.title);
  $('#cover-choice').value = active?.cover === true ? 'forest' : active?.cover || 'none';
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
    ' دقیقه مطالعه</span></div>' + (active.cover ? '<canvas class="landscape" width="1400" height="260" role="img" aria-label="تصویرسازی کوه‌های مه‌آلود و کاج‌ها زیر آفتاب"></canvas>' : '') +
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
  if (active.cover) {
    const canvas = $('.landscape');
    canvas.dataset.palette = active.cover === true ? 'forest' : active.cover;
    canvas.setAttribute('aria-label', $('#cover-choice').selectedOptions[0].textContent);
    landscape(canvas);
  }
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
function refresh(){updateDockMode();labels();if(mode==='library'){showLibrary();return}$('.tabs').innerHTML=[['read','eye','مطالعه'],['edit','pen','ویرایش'],['split','split','نمای دوگانه']].map(([m,i,n])=>'<button class="tab '+(mode===m?'sel':'')+'" data-mode="'+m+'" aria-pressed="'+(mode===m)+'">'+icon(i)+n+'</button>').join('');const work=$('.work');work.classList.toggle('split',mode==='split');work.innerHTML=(mode!=='read'?'<div class="editor">'+formatToolbar()+'<textarea dir="auto" aria-label="متن مارک‌داون" spellcheck="false"></textarea></div>':'')+(mode!=='edit'?'<section class="reader"></section>':'');const ed=$('.editor textarea');if(ed){ed.value=active.body;ed.oninput=()=>{active.body=ed.value;active.date=Date.now();persist();labels();article()}}article()}
const landscapePalettes = {
  forest: ["#ece9da","#bf7050","#c6cabc","#a8b3a3","#849789","#627a6c","#677c6c","#4e6657","#3d5648"],
  sunset: ['#f6e3c9','#d46a46','#d9baaa','#c39984','#a87e79','#916a66','#84655d','#715950','#584941'],
  blue: ['#e2ebef','#d3b482','#bacbd5','#9eb6c5','#7f9eb0','#647f92','#597787','#4a6372','#3b5261']
};
function landscape(canvas){
  const colors = landscapePalettes[canvas.dataset.palette] || landscapePalettes.forest;
const c=canvas.getContext('2d'),w=1400,h=260;let seed=231;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);c.fillStyle=colors[0];c.fillRect(0,0,w,h);c.fillStyle=colors[1];c.beginPath();c.arc(410,65,32,0,7);c.fill();function ridge(y,a,f,color,phase){c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=3){const z=y+a*(Math.sin(x*f+phase)+.39*Math.sin(x*f*2.2+phase)+.15*Math.sin(x*f*5.2))+(rnd()-.5)*3;c.lineTo(x,z)}c.lineTo(w,h);c.closePath();c.fillStyle=color;c.fill()}ridge(131,41,.008,colors[2],2);ridge(153,36,.009,colors[3],.3);ridge(177,33,.006,colors[4],.6);ridge(200,28,.009,colors[5],4);function tree(x,y,s,col){c.fillStyle=col;c.beginPath();c.moveTo(x,y-s);for(let i=1;i<=7;i++){c.lineTo(x+s*.15*i/7,y-s+s*.119*i);c.lineTo(x+s*.068*i/7,y-s+s*.111*i)}c.lineTo(x+2,y);c.lineTo(x-2,y);for(let i=7;i>=1;i--){c.lineTo(x-s*.15*i/7,y-s+s*.119*i);c.lineTo(x-s*.05*i/7,y-s+s*.107*i)}c.closePath();c.fill()}for(let i=0;i<650;i++){let x=rnd()*w,y=224+26*Math.sin(x*.006-.9);tree(x,y,7+rnd()*17,colors[6])}ridge(233,22,.006,colors[7],-.9);for(let i=0;i<320;i++){let x=rnd()*w;let edge=Math.pow(Math.abs(x-700)/700,2);tree(x,277+rnd()*12,12+edge*(25+rnd()*80),colors[8])}for(let i=0;i<29000;i++){c.fillStyle=rnd()>.5?'#ffffff15':'#3c342613';c.fillRect(rnd()*w,rnd()*h,1+rnd(),1)}c.strokeStyle='#535f51';c.lineWidth=1.8;for(let i=0;i<3;i++){let x=482+i*19,y=48+Math.sin(i*2)*8;c.beginPath();c.moveTo(x-5,y-2);c.quadraticCurveTo(x-2,y-3,x,y);c.quadraticCurveTo(x+2,y-4,x+6,y-4);c.stroke()}}
function newDoc(body,category='یادداشت'){active={id:crypto.randomUUID(),body,category,date:Date.now(),fav:false,cover:false};docs.unshift(active);filter='all';query='';$('.search input').value='';dismissSearch();persist();refresh()}
async function importFile(e){const f=e.target.files[0];if(!f)return;try{const content=await f.text();mode='read';newDoc(content.replace(/^\uFEFF/,''),'فایل واردشده');if(!content.trim())active.body='';}catch{alert('خواندن فایل ممکن نشد.')}e.target.value=''}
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
    '<label for="font">قلم نوشته</label><select id="font"></select>' +
    '<label for="size">اندازهٔ قلم · <span id="sizeval">' + fa(prefs.size) + '</span></label>' +
    '<input type="range" id="size" min="14" max="26" value="' + prefs.size + '">' +
    '<p class="font-preview" aria-label="نمونهٔ قلم">چشم‌ها را باید شست، جور دیگر باید دید.<br>یک صفحه، ۱۲۳ واژه و کمی آرامش.</p>';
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
