const coverChoices = {
  forest: ['جنگل مه‌آلود', '#4c7059', '#9fc6aa'],
  sunset: ['غروب کوهستان', '#a34f46', '#eab1a3'],
  blue: ['کوهستان آبی', '#416780', '#aac9df'],
  dunes: ['تپه‌های شنی', '#8b602d', '#e0bf8e'],
  sea: ['موج‌های دریا', '#286f77', '#91cdd0'],
  city: ['شب شهر', '#695681', '#c8b5df']
};

function currentCover() {
  if (active?.cover === true) return 'forest';
  return Object.hasOwn(coverChoices, active?.cover) ? active.cover : null;
}

function programPalette() {
  return prefs.palette ?? (prefs.coverColors ? 'auto' : 'default');
}

function applyCoverColors() {
  const choice = programPalette();
  const id = choice === 'auto' ? (mode === 'library' ? null : currentCover()) : choice;
  const palette = Object.hasOwn(coverChoices, id) && coverChoices[id];
  const body = document.body;
  body.classList.toggle('cover-toned', Boolean(palette));
  if (palette) {
    body.style.setProperty('--cover-ink', palette[1]);
    body.style.setProperty('--cover-light', palette[2]);
  }
}

function renderCoverEditor() {
  const bar = $('.cover-editor');
  bar.innerHTML = '<label class="cover-choice">کاور نوشته <select id="cover-choice"></select></label>';
  const select = bar.querySelector('select');
  select.add(new Option('بدون کاور', 'none'));
  for (const [id, [label]] of Object.entries(coverChoices)) select.add(new Option(label, id));
  select.value = currentCover() || 'none';
  function preview() {
    bar.querySelector('canvas')?.remove();
    if (currentCover()) bar.append(coverCanvas(currentCover()));
  }
  preview();
  select.onchange = () => {
    active.cover = select.value === 'none' ? false : select.value;
    preview();
    applyCoverColors();
    article();
    persist();
  };
}

// Render each illustration once, including the textured legacy mountain covers.
const renderedCovers = new Map();
function coverCanvas(id) {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 260;
  canvas.className = 'landscape';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', coverChoices[id][0]);
  if (!renderedCovers.has(id)) {
    const source = canvas.cloneNode();
    source.dataset.palette = id;
    if (landscapePalettes[id]) landscape(source);
    else drawScene(source.getContext('2d'), id);
    renderedCovers.set(id, source);
  }
  canvas.getContext('2d').drawImage(renderedCovers.get(id), 0, 0);
  return canvas;
}

function drawScene(ctx, id) {
  function sky(top, bottom) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1400, 260);
  }
  function shape(color, path) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  function disc(x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
  if (id === 'dunes') {
    sky('#e7ba99', '#fbe9bb');
    disc(980, 75, 39, '#fff1bd');
    shape('#dab37f', 'M0 160 Q160 100 350 145 T760 132 T1150 130 T1400 120 V260 H0Z');
    shape('#bf8959', 'M0 200 C140 180 380 75 510 94 Q620 157 880 182 T1400 150 V260 H0Z');
    shape('#eac18c', 'M510 94 Q460 128 395 194 Q515 166 701 163 Q602 139 510 94Z');
    shape('#99623f', 'M0 215 Q225 164 495 221 T1000 198 Q1210 128 1400 167 V260 H0Z');
    shape('#b47b4d', 'M0 260 Q370 204 650 237 T1240 214 L1400 199 V260Z');
  } else if (id === 'sea') {
    sky('#c1deda', '#fbebcf');
    disc(390, 76, 33, '#fff1c4');
    shape('#6b9b9a', 'M0 139 Q250 132 475 139 T1000 139 T1400 136 V260 H0Z');
    shape('#47858a', 'M0 166 Q180 131 405 167 T845 167 T1250 156 T1400 158 V260 H0Z');
    shape('#286473', 'M0 206 Q240 154 520 207 T1040 203 T1400 186 V260 H0Z');
    shape('#164756', 'M0 250 Q185 205 420 238 T930 229 T1400 234 V260 H0Z');
    shape('#fff3d6', 'M828 122 L860 66 V122Z M865 84 L885 122 H865Z');
    shape('#354e50', 'M821 127 H891 L880 137 H834Z');
  } else {
    sky('#453f68', '#b49cb6');
    disc(999, 63, 27, '#f3dbba');
    for (let i = 1; i < 45; i++) disc((i * 293) % 1393, (i * i * 7) % 100, i % 3 === 0 ? 1.5 : 1, '#eee0cc');
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0, x = -20; x < 1400; i++) {
        const width = 28 + (i * 17 + layer * 39) % 50;
        const top = (layer ? 158 : 109) + Math.sin(i * 2.8 + layer) * 38;
        ctx.fillStyle = layer ? '#363747' : '#68627c';
        ctx.fillRect(x, top, width, 260 - top);
        for (let col = 8; col < width - 4; col += 12) {
          for (let y = 9; y < 260 - top; y += 16) {
            if ((col + y + i) % 5 < 2) {
              ctx.fillStyle = layer ? '#dbb58d' : '#aa98a3';
              ctx.fillRect(x + col, top + y, 3, 5);
            }
          }
        }
        x += width + 4;
      }
    }
  }
}

const landscapePalettes = {
  forest: ["#ece9da","#bf7050","#c6cabc","#a8b3a3","#849789","#627a6c","#677c6c","#4e6657","#3d5648"],
  sunset: ['#f6e3c9','#d46a46','#d9baaa','#c39984','#a87e79','#916a66','#84655d','#715950','#584941'],
  blue: ['#e2ebef','#d3b482','#bacbd5','#9eb6c5','#7f9eb0','#647f92','#597787','#4a6372','#3b5261']
};
function landscape(canvas){
  const colors = landscapePalettes[canvas.dataset.palette] || landscapePalettes.forest;
const c=canvas.getContext('2d'),w=1400,h=260;let seed=231;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);c.fillStyle=colors[0];c.fillRect(0,0,w,h);c.fillStyle=colors[1];c.beginPath();c.arc(410,65,32,0,7);c.fill();function ridge(y,a,f,color,phase){c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=3){const z=y+a*(Math.sin(x*f+phase)+.39*Math.sin(x*f*2.2+phase)+.15*Math.sin(x*f*5.2))+(rnd()-.5)*3;c.lineTo(x,z)}c.lineTo(w,h);c.closePath();c.fillStyle=color;c.fill()}ridge(131,41,.008,colors[2],2);ridge(153,36,.009,colors[3],.3);ridge(177,33,.006,colors[4],.6);ridge(200,28,.009,colors[5],4);function tree(x,y,s,col){c.fillStyle=col;c.beginPath();c.moveTo(x,y-s);for(let i=1;i<=7;i++){c.lineTo(x+s*.15*i/7,y-s+s*.119*i);c.lineTo(x+s*.068*i/7,y-s+s*.111*i)}c.lineTo(x+2,y);c.lineTo(x-2,y);for(let i=7;i>=1;i--){c.lineTo(x-s*.15*i/7,y-s+s*.119*i);c.lineTo(x-s*.05*i/7,y-s+s*.107*i)}c.closePath();c.fill()}for(let i=0;i<650;i++){let x=rnd()*w,y=224+26*Math.sin(x*.006-.9);tree(x,y,7+rnd()*17,colors[6])}ridge(233,22,.006,colors[7],-.9);for(let i=0;i<320;i++){let x=rnd()*w;let edge=Math.pow(Math.abs(x-700)/700,2);tree(x,277+rnd()*12,12+edge*(25+rnd()*80),colors[8])}for(let i=0;i<29000;i++){c.fillStyle=rnd()>.5?'#ffffff15':'#3c342613';c.fillRect(rnd()*w,rnd()*h,1+rnd(),1)}c.strokeStyle='#535f51';c.lineWidth=1.8;for(let i=0;i<3;i++){let x=482+i*19,y=48+Math.sin(i*2)*8;c.beginPath();c.moveTo(x-5,y-2);c.quadraticCurveTo(x-2,y-3,x,y);c.quadraticCurveTo(x+2,y-4,x+6,y-4);c.stroke()}}
