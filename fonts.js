// Keep the existing Vazir preference key for documents on older installations.
const writingFonts = [
  { id: 'Vazir', label: 'وزیرمتن' },
  { id: 'Shabnam', label: 'شبنم', bold: true },
  { id: 'Sahel', label: 'ساحل', weight: '300 900' },
  { id: 'Samim', label: 'صمیم', bold: true },
  { id: 'Parastoo', label: 'پرستو', bold: true },
  { id: 'Gandom', label: 'گندم' },
  { id: 'Tanha', label: 'تنها' },
  { id: 'Nahid', label: 'ناهید' },
  { id: 'Behdad', label: 'بهداد' },
  { id: 'Lalezar', label: 'لاله‌زار', extension: 'ttf' }
];

const classicFonts = [
  { id: 'ClassicNazanin', label: 'بی‌نازنین', names: ['B Nazanin', 'BNazanin', 'B Nazanin Regular'] },
  { id: 'ClassicTitr', label: 'بی‌تیتر', names: ['B Titr', 'B Titr Bold', 'BTitrBold', 'BTitr'] },
  { id: 'ClassicZar', label: 'بی‌زر', names: ['B Zar', 'BZar', 'B Zar Regular'] },
  { id: 'ClassicLotus', label: 'لوتوس', names: ['B Lotus', 'BLotus', 'Lotus', 'IRLotus'] }
];

const systemFonts = [{ id: 'Tahoma', label: 'تاهوما' }, { id: 'Arial', label: 'آریال' }];

for (const font of writingFonts.slice(1)) {
  const base = 'fonts/' + font.id + '/' + font.id;
  document.fonts.add(new FontFace(font.id, 'url("' + base + '.' + (font.extension || 'woff2') + '")', {
    weight: font.weight || '400', display: 'swap'
  }));
  if (font.bold) {
    document.fonts.add(new FontFace(font.id, 'url("' + base + '-Bold.woff2")', { weight: '700', display: 'swap' }));
  }
}

for (const font of classicFonts) {
  const sources = font.names.map(name => 'local("' + name + '")').join(', ');
  font.face = new FontFace(font.id, sources);
  document.fonts.add(font.face);
}

function populateWritingFonts(select, selected) {
  function group(label, fonts) {
    const section = document.createElement('optgroup');
    section.label = label;
    for (const font of fonts) {
      const option = new Option(font.label, font.id);
      section.append(option);
      if (font.face) {
        option.disabled = true;
        font.face.load().then(() => { option.disabled = false; }).catch(() => {
          option.text = font.label + ' (در دسترس نیست)';
        });
      }
    }
    select.append(section);
  }
  group('همراه راست‌نگار', writingFonts);
  group('قلم‌های کلاسیک نصب‌شده روی دستگاه', classicFonts);
  group('قلم‌های سیستم', systemFonts);
  select.value = selected;
}
