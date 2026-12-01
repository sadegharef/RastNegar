const formatGroups = [
  ['تیتر', [['h1','تیتر سطح ۱'],['h2','تیتر سطح ۲'],['h3','تیتر سطح ۳'],['h4','تیتر سطح ۴']]],
  ['متن', [['bold','ضخیم'],['italic','مورب'],['boldItalic','ضخیم و مورب'],['strike','خط‌خورده']]],
  ['فهرست', [['list','فهرست بدون ترتیب'],['ordered','فهرست مرتب'],['task','فهرست وظایف']]],
  ['کد', [['code','کد درون‌خطی'],['codeblock','بلوک کد']]],
  ['درج', [['quote','نقل‌قول'],['rule','خط افقی'],['link','پیوند'],['table','جدول'],['image','تصویر'],['linkedImage','تصویر لینک‌دار'],['footnote','پاورقی']]]
];

function formatToolbar() {
  const menus = formatGroups.map(([label, commands]) => {
    const options = commands.map(([id, name]) => '<option value="'+id+'">'+name+'</option>').join('');
    return '<select aria-label="'+label+'"><option value="" hidden>'+label+'</option>'+options+'</select>';
  });
  return '<div class="format" role="group" aria-label="ابزارهای مارک‌داون">'+menus.join('')+'</div>';
}

document.addEventListener('change', event => {
  const menu = event.target.closest('.format select');
  if (!menu || !menu.value) return;
  const command = menu.value;
  menu.selectedIndex = 0;
  format(command);
});

const markdownParser = new marked.Marked().use(markedFootnote({ description: 'پاورقی‌ها' }));
function renderMarkdown(source) {
  const fragment = DOMPurify.sanitize(markdownParser.parse(source), {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['h1','h2','h3','h4','h5','h6','p','br','hr','em','i','strong','b','del','s','u','sub','sup','a','img','pre','code','ul','ol','li','input','blockquote','table','thead','tbody','tr','th','td','section','div','span','details','summary','kbd','mark'],
    ALLOWED_ATTR: ['src','alt','href','title','dir','start','align','id','type','checked','data-footnote-ref','data-footnote-backref','data-footnotes','aria-label'],
    ALLOW_DATA_ATTR: false, SANITIZE_NAMED_PROPS: true
  });
  for (const input of fragment.querySelectorAll('input')) {
    if (input.type === 'checkbox') input.disabled = true;
    else input.remove();
  }
  // Assign fresh anchor IDs so labels can contain Persian text or appear repeatedly.
  const references = new Map();
  for (const [index, note] of [...fragment.querySelectorAll('section[data-footnotes] > ol > li')].entries()) {
    const label = note.id.replace(/^user-content-footnote-/, '');
    references.set(label, { note, refs: [], number: index + 1 });
    note.id = 'rn-note-' + (index + 1);
  }
  for (const anchor of fragment.querySelectorAll('a[data-footnote-ref]')) {
    const entry = references.get(anchor.getAttribute('href')?.slice('#footnote-'.length));
    if (!entry) continue;
    entry.refs.push(anchor);
    anchor.id = entry.note.id + '-ref-' + entry.refs.length;
    anchor.href = '#' + entry.note.id;
    anchor.textContent = fa(entry.number);
    anchor.setAttribute('aria-label', 'پاورقی ' + fa(entry.number));
  }
  for (const { note, refs } of references.values()) {
    note.querySelectorAll('a[data-footnote-backref]').forEach((link, index) => {
      if (refs[index]) link.href = '#' + refs[index].id;
      link.setAttribute('aria-label', 'بازگشت به متن');
    });
  }
  fragment.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,td,th').forEach(el => el.dir = 'auto');
  return fragment;
}

function insertText(editor, start, end, replacement, selectFrom = replacement.length, selectTo = selectFrom) {
  editor.focus();
  editor.setSelectionRange(start, end);
  // Native insertion also makes the toolbar action available to keyboard undo.
  if (!document.execCommand('insertText', false, replacement)) {
    editor.setRangeText(replacement, start, end, 'end');
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  editor.setSelectionRange(start + selectFrom, start + selectTo);
}

function insertBlock(editor, start, end, block) {
  const before = editor.value.slice(0, start);
  const after = editor.value.slice(end);
  const padding = value => !value || value.endsWith('\n\n') ? '' : value.endsWith('\n') ? '\n' : '\n\n';
  const suffix = !after || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  insertText(editor, start, end, padding(before) + block + suffix);
}

function format(kind) {
  const editor = $('.editor textarea');
  if (!editor) return;
  const { value, selectionStart: start, selectionEnd: end } = editor;
  const selected = value.slice(start, end);
  if (['link','image','linkedImage','table','footnote'].includes(kind)) {
    openInsertForm(kind, editor, start, end);
    return;
  }
  if (kind === 'rule') {
    insertBlock(editor, start, end, '---');
    return;
  }
  const ticks = String.fromCharCode(96);
  if (kind === 'codeblock' || kind === 'code') {
    const content = selected || 'کد';
    const runs = content.match(/\x60+/g) || [];
    const length = runs.reduce((max, run) => Math.max(max, run.length + 1), kind === 'code' ? 1 : 3);
    const fence = ticks.repeat(length);
    if (kind === 'codeblock') insertBlock(editor, start, end, fence+'\n'+content+'\n'+fence);
    else {
      const space = /^[\x60 ]|[\x60 ]$/.test(content) && content.trim() ? ' ' : '';
      const prefix = fence + space;
      insertText(editor, start, end, prefix+content+space+fence, prefix.length, prefix.length+content.length);
    }
    return;
  }
  const delimiter = {bold:'**',italic:'*',boldItalic:'***',strike:'~~'}[kind];
  if (delimiter) {
    const content = selected || 'متن';
    insertText(editor, start, end, delimiter+content+delimiter, delimiter.length, delimiter.length+content.length);
    return;
  }
  const from = value.slice(0,start).lastIndexOf('\n')+1;
  const stop = end > start && value[end-1] === '\n' ? end-1 : end;
  const newline = value.indexOf('\n',stop);
  const to = newline < 0 ? value.length : newline;
  const lines = value.slice(from,to).split('\n');
  const formatted = lines.map((line,i) => {
    if (/^h[1-4]$/.test(kind)) return '#'.repeat(Number(kind[1]))+' '+line.replace(/^ {0,3}#{1,6}(?:\s+|$)/,'');
    if (kind === 'quote') return '> '+line;
    const prefix = kind === 'ordered' ? (i+1)+'. ' : kind === 'task' ? '- [ ] ' : '- ';
    return line.replace(/^(\s*)(?:(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?/, (_,indent) => indent + prefix);
  }).join('\n');
  insertText(editor, from, to, formatted);
}

function field(name, label, attrs = '') {
  return '<label for="insert-'+name+'">'+label+'</label><input id="insert-'+name+'" name="'+name+'" '+attrs+'>';
}

function openInsertForm(kind, editor, start, end) {
  const dlg = $('dialog');
  const names = {link:'درج پیوند',image:'درج تصویر',linkedImage:'درج تصویر لینک‌دار',table:'درج جدول',footnote:'درج پاورقی'};
  const selected = editor.value.slice(start,end);
  const image = kind === 'image' || kind === 'linkedImage';
  let fields = '';
  if (kind === 'link') fields += field('label','متن پیوند','required');
  if (image) fields += field('alt','توضیح تصویر')+
    field('src','نشانی تصویر','dir="ltr" placeholder="https://…"')+
    field('file','یا انتخاب عکس از دستگاه','type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif"');
  if (kind === 'link' || kind === 'linkedImage') fields += field('href','مقصد پیوند','dir="ltr" required placeholder="https://…"');
  if (kind === 'table') fields += field('cols','تعداد ستون‌ها','type="number" min="1" max="20" value="2" required')+
    field('rows','تعداد ردیف‌های داده','type="number" min="1" max="100" value="2" required');
  if (kind === 'footnote') fields += '<label for="insert-note">متن پاورقی</label><textarea id="insert-note" name="note" rows="3" required></textarea>';
  dlg.setAttribute('aria-label', names[kind]);
  dlg.innerHTML = '<header>'+names[kind]+btn('close','close','بستن')+'</header><form class="insert-form">'+fields+
    '<p class="insert-error" role="alert"></p><button class="new" type="submit">درج در نوشته</button></form>';
  const form = dlg.querySelector('form');
  if (form.elements.label) form.elements.label.value = selected;
  if (form.elements.alt) form.elements.alt.value = selected;
  dlg.showModal();
  form.querySelector('input,textarea').focus();
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    submit.disabled = true;
    const data = new FormData(form);
    const val = key => String(data.get(key) || '').trim();
    const safeLabel = text => text.replace(/[\\[\]]/g, '\\$&').replace(/\s*\n\s*/g, ' ');
    function destination(text, isImage) {
      if (!text || /[\x00-\x1f]/.test(text)) throw Error('نشانی را کامل وارد کنید.');
      const scheme = text.match(/^([a-z][a-z\d+.-]*):/i)?.[1].toLowerCase();
      if (scheme && !['http','https',...(isImage ? [] : ['mailto','tel'])].includes(scheme)) throw Error('یک نشانی وب یا مسیر نسبی وارد کنید.');
      return '<'+text.replace(/[ <>"\\]/g, c => encodeURIComponent(c)) + '>';
    }
    try {
      let replacement;
      let replaceTo = end;
      let block = false;
      if (kind === 'link') replacement = '['+safeLabel(val('label'))+']('+destination(val('href'),false)+')';
      if (image) {
        const file = data.get('file');
        let src;
        if (file?.size) {
          if (!/^image\/(png|jpeg|gif|webp|avif)$/.test(file.type)) throw Error('یک تصویر PNG، JPEG، GIF، WebP یا AVIF انتخاب کنید.');
          src = await new Promise((resolve,reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(Error('خواندن تصویر ممکن نشد.'));
            reader.readAsDataURL(file);
          });
        } else src = destination(val('src'),true);
        replacement = '!['+safeLabel(val('alt'))+']('+src+')';
        if (kind === 'linkedImage') replacement = '['+replacement+']('+destination(val('href'),false)+')';
        // Check the actual storage quota before committing an embedded image.
        if (file?.size) {
          const body = editor.value.slice(0,start)+replacement+editor.value.slice(end);
          const snapshot = {docs:docs.map(d => d===active ? {...d,body} : d), active:active.id,prefs};
          if (!dlg.open || !form.isConnected) return;
          try { localStorage.setItem(key,JSON.stringify(snapshot)); }
          catch { throw Error('فضای ذخیره برای این عکس کافی نیست. عکس کوچک‌تر یا نشانی تصویر را انتخاب کنید.'); }
        }
      }
      if (kind === 'table') {
        const columns = Number(val('cols'));
        const row = cells => '| '+cells.join(' | ')+' |';
        const header = row(Array.from({length:columns},(_,i) => 'ستون '+fa(i+1)));
        const separator = row(Array(columns).fill('---'));
        const cells = row(Array(columns).fill('…'));
        replacement = [header,separator,...Array(Number(val('rows'))).fill(cells)].join('\n');
        block = true;
      }
      if (kind === 'footnote') {
        if (!val('note')) throw Error('متن پاورقی را وارد کنید.');
        let id = 1;
        while (editor.value.includes('[^'+id+']')) id++;
        const ref = '[^'+id+']';
        replacement = selected+ref+editor.value.slice(end)+'\n\n'+ref+': '+val('note').replace(/\n/g,'\n    ');
        replaceTo = editor.value.length;
      }
      if (!dlg.open || !form.isConnected) return;
      dlg.close();
      if (block) insertBlock(editor,start,replaceTo,replacement);
      else if (kind === 'footnote') {
        const cursor = replacement.indexOf(']',selected.length)+1;
        insertText(editor,start,replaceTo,replacement,cursor);
      } else insertText(editor,start,replaceTo,replacement);
    } catch (error) {
      form.querySelector('.insert-error').textContent = error.message;
    } finally { submit.disabled = false; }
  };
}
