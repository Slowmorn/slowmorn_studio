// 슬로우모닝 도서관 · 책장
// 책 순서와 모양은 고정된 씨앗(seed)으로 정해져서, 다시 들어와도 같은 자리에 같은 책이 있어요.
// 칸 너비에 맞춰 책을 채우는 배치만 화면 크기에 따라 달라져요.

const SEED = 20261129;
const STORE_KEY = 'slowmorn-library:read';

// [책 색, 무늬 색]
const PALETTE = [
  ['#e2553d', '#f6e6cf'], ['#f08a3e', '#2a2550'], ['#f2a77c', '#7a2f22'],
  ['#d8a23a', '#3b2a12'], ['#2e8b57', '#f3e2b8'], ['#7cc3a0', '#1f4d3a'],
  ['#83b9e8', '#233a6b'], ['#3c55a5', '#f2c94c'], ['#2c3570', '#e9dcc3'],
  ['#a48ad0', '#2b2150'], ['#7b5aa6', '#f4d9a6'], ['#f2c6c2', '#a03a3a'],
  ['#d9798a', '#fbeee0'], ['#f4e8d4', '#c2492f'], ['#e8cfa6', '#5b3b22'],
  ['#a6a294', '#2a2a2a'], ['#8b4a2b', '#f0c98b'], ['#c83a2e', '#f7d9a0'],
];

// 책등의 '제목 같은' 손글씨 선 (viewBox 0 0 20 100)
const SCRIPTS = [
  'M10 2 C2 10 18 14 10 22 S2 34 10 40 S18 52 10 60 S2 72 10 80 S16 92 9 98',
  'M6 4 q8 6 0 12 t0 12 M14 32 q-8 6 0 12 t0 12 t0 12 M8 76 q8 5 2 10 t-2 12',
  'M10 2 v10 M5 16 q5 6 10 0 M10 24 c-6 8 6 10 0 18 c-6 8 6 10 0 18 M6 66 h8 M10 66 v30',
  'M4 6 c10 0 10 10 4 12 s-4 8 6 10 M10 32 c-8 4 8 10 0 16 s8 10 0 16 s6 12 0 20',
];

// 작은 그림 (viewBox 0 0 24 24)
const ICONS = {
  star: '<polygon points="12 2 14.9 8.6 22 9.3 16.6 14 18.2 21 12 17.3 5.8 21 7.4 14 2 9.3 9.1 8.6"/>',
  moon: '<path d="M15 3a9 9 0 1 0 6 15A7.5 7.5 0 0 1 15 3z"/>',
  leaf: '<path d="M20 3C9 3 3 9 4 21c12 1 17-6 16-18z"/>',
  heart: '<path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/>',
  flower: '<circle cx="12" cy="6" r="4"/><circle cx="18" cy="12" r="4"/><circle cx="12" cy="18" r="4"/><circle cx="6" cy="12" r="4"/>',
  sun: '<circle cx="12" cy="12" r="6"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  diamond: '<polygon points="12 2 21 12 12 22 3 12"/>',
};
const ICON_NAMES = Object.keys(ICONS);

// 선반 장식 (Higgsfield로 생성한 일러스트, 배경을 지운 WebP)
// hf: 선반 높이 대비 높이, ar: 가로/세로 비율
const DECOR = {
  plant:  { src: 'assets/decor/plant.webp',  hf: 0.78, ar: 337 / 456 },
  cat:    { src: 'assets/decor/cat.webp',    hf: 0.52, ar: 512 / 540 },
  cactus: { src: 'assets/decor/cactus.webp', hf: 0.54, ar: 494 / 540 },
  vase:   { src: 'assets/decor/vase.webp',   hf: 0.80, ar: 231 / 540 },
  clock:  { src: 'assets/decor/clock.webp',  hf: 0.50, ar: 433 / 540 },
};
const DECOR_ORDER = ['plant', 'cat', 'cactus', 'vase', 'clock'];

// ───── 도우미 ─────

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const between = (rng, a, b) => a + rng() * (b - a);

function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function svgIcon(name) {
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[name]}</svg>`;
}
function svgScript(i) {
  return `<svg viewBox="0 0 20 100" preserveAspectRatio="none" aria-hidden="true"><path d="${SCRIPTS[i]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

// 분량이 길수록 두꺼운 책 (기준 선반 높이 200px일 때의 px)
function thickness(rng, mins) {
  if (mins <= 30) return between(rng, 20, 27);
  if (mins <= 120) return between(rng, 25, 32);
  if (mins <= 300) return between(rng, 31, 39);
  return between(rng, 37, 46);
}

function loadRead() {
  try { return new Set(JSON.parse(localStorage.getItem(STORE_KEY) || '[]')); }
  catch { return new Set(); }
}
function saveRead(set) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify([...set])); } catch { /* 저장이 안 돼도 화면은 그대로 */ }
}

// ───── 책 모양 정하기 (화면 크기와 상관없이 고정) ─────

function makeLook(rng) {
  const pal = pick(rng, PALETTE);
  return {
    c: pal[0], a: pal[1],
    recipe: Math.floor(rng() * 7),
    script: Math.floor(rng() * SCRIPTS.length),
    icon: pick(rng, ICON_NAMES),
  };
}

function buildSequence(books) {
  const rng = mulberry32(SEED);
  const order = shuffle(rng, books);
  const seq = [];
  let i = 0, sinceDecor = 0, decorIdx = 0, sinceSep = 0;

  while (i < order.length) {
    const left = order.length - i;
    if (sinceDecor >= 9 && rng() < 0.35) {
      seq.push({ type: 'decor', kind: DECOR_ORDER[decorIdx++ % DECOR_ORDER.length] });
      sinceDecor = 0;
      continue;
    }
    const r = rng();
    if (r < 0.09 && left >= 3) {
      const n = Math.min(left, 3 + Math.floor(rng() * 2));
      const layers = [];
      for (let k = 0; k < n; k++) {
        const book = order[i++];
        layers.push({ book, look: makeLook(rng), w: between(rng, 112, 148), h: between(rng, 15, 21), x: between(rng, 0, 12) });
      }
      seq.push({ type: 'stack', layers });
      sinceDecor += 2; sinceSep = 0;
    } else if (r < 0.15) {
      const book = order[i++];
      seq.push({ type: 'face', book, look: makeLook(rng), hf: between(rng, 0.66, 0.76) });
      sinceDecor += 1; sinceSep = 0;
    } else {
      const book = order[i++];
      sinceSep++;
      const sep = sinceSep >= 4 && rng() < 0.3;
      if (sep) sinceSep = 0;
      seq.push({ type: 'spine', book, look: makeLook(rng), w: thickness(rng, book.mins), hf: between(rng, 0.62, 0.86), sep, lean: between(rng, 9, 15) });
      sinceDecor++;
    }
  }
  return seq;
}

// ───── 배치 ─────

const M_ITEM = 14;   // 쌓은 책·앞표지·장식 양옆 여백 합
const M_SPINE = 1;
const M_SEP = 9;

function outerWidth(item, s, H) {
  switch (item.type) {
    case 'spine': return item.w * s + (item.sep ? M_SEP : M_SPINE);
    case 'stack': return Math.max(...item.layers.map(l => (l.w + l.x) * s)) + M_ITEM;
    case 'face': return item.hf * H * 0.7 + M_ITEM;
    case 'decor': return DECOR[item.kind].hf * H * DECOR[item.kind].ar + M_ITEM;
  }
}

function layout(seq, caseWidth, H, perRow) {
  const s = H / 200;
  const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap')) || 12;
  const inner = caseWidth - gap * 2;
  const rows = [];
  let p = 0, rowIdx = 0;

  while (p < seq.length) {
    const rng = mulberry32(SEED + rowIdx * 97);
    const split = perRow === 2 ? between(rng, 0.38, 0.62) : 1;
    const widths = perRow === 2
      ? [(inner - gap) * split, (inner - gap) * (1 - split)]
      : [inner];
    const row = [];
    for (let c = 0; c < widths.length; c++) {
      const cellRng = mulberry32(SEED + rowIdx * 97 + c * 13 + 1);
      const avail = widths[c] - 20;
      const items = [];
      let used = 0;
      while (p < seq.length) {
        const w = outerWidth(seq[p], s, H);
        if (used + w > avail && items.length) break;
        items.push(seq[p]); used += w; p++;
      }
      const right = cellRng() < 0.4;
      // 남은 자리가 넉넉하면 끝의 책 한 권을 비스듬히 기대 놓기
      const leftover = avail - used;
      let leanIdx = -1;
      const edge = right ? 0 : items.length - 1;
      const cand = items[edge];
      if (cand && cand.type === 'spine' && items.length > 2) {
        const h = cand.hf * H;
        const need = h * Math.sin(cand.lean * Math.PI / 180) + 6;
        if (leftover > need && cellRng() < 0.75) leanIdx = edge;
      }
      row.push({ width: widths[c], items, right, leanIdx });
    }
    rows.push(row);
    rowIdx++;
  }
  return rows;
}

// ───── 그리기 ─────

function applyLook(el, look) {
  el.style.setProperty('--c', look.c);
  el.style.setProperty('--a', look.a);
}

function spineDeco(look) {
  const ic = `<span class="d d-icon" style="top:%T%">${svgIcon(look.icon)}</span>`;
  const sc = `<span class="d d-script">${svgScript(look.script)}</span>`;
  switch (look.recipe) {
    case 0: return '<span class="d d-band t"></span><span class="d d-band b"></span>' + sc;
    case 1: return '<span class="d d-label"></span><span class="d d-band b"></span><span class="d d-band b2"></span>';
    case 2: return '<span class="d d-band t"></span><span class="d d-dots"></span>';
    case 3: return ic.replace('%T%', '8%') + '<span class="d d-band b"></span><span class="d d-band b2"></span>' + sc.replace('d-script"', 'd-script" style="top:30%;height:44%"');
    case 4: return '<span class="d d-edge l"></span><span class="d d-edge r"></span><span class="d d-diamond" style="top:12%"></span><span class="d d-diamond" style="bottom:12%"></span>';
    case 5: return '<span class="d d-band t"></span><span class="d d-band t2"></span>' + sc.replace('d-script"', 'd-script" style="top:22%;height:40%"') + ic.replace('%T%', '72%');
    default: return sc + '<span class="d d-band b"></span>';
  }
}

function titleSpan(book) {
  const t = document.createElement('span');
  t.className = 'bk-title';
  t.textContent = book.title;
  return t;
}

function bookButton(cls, book, look, readSet) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bk ' + cls;
  b.dataset.id = book.id;
  applyLook(b, look);
  b._look = look;
  b._book = book;
  setReadState(b, readSet.has(book.id));
  return b;
}

function setReadState(b, isRead) {
  b.classList.toggle('is-read', isRead);
  b.setAttribute('aria-label', isRead ? `${b._book.title} · 읽어 본 책` : '아직 꺼내 보지 않은 책');
  const old = b.querySelector('.bk-title');
  if (isRead && !old) b.appendChild(titleSpan(b._book));
  if (!isRead && old) old.remove();
}

function render(rows, H, readSet) {
  const s = H / 200;
  const frag = document.createDocumentFragment();

  for (const row of rows) {
    const rowEl = document.createElement('div');
    rowEl.className = 'row';
    for (const cell of row) {
      const cellEl = document.createElement('div');
      cellEl.className = 'cell' + (cell.right ? ' is-right' : '');
      cellEl.style.flex = `0 0 ${cell.width}px`;

      cell.items.forEach((item, idx) => {
        if (item.type === 'spine') {
          const h = item.hf * H;
          const b = bookButton('spine', item.book, item.look, readSet);
          b.style.setProperty('--w', `${item.w * s}px`);
          b.style.setProperty('--h', `${h}px`);
          b.style.marginRight = `${item.sep ? M_SEP : M_SPINE}px`;
          b.insertAdjacentHTML('afterbegin', spineDeco(item.look));
          if (idx === cell.leanIdx) {
            const off = h * Math.sin(item.lean * Math.PI / 180);
            if (cell.right) {
              b.classList.add('lean-l');
              b.style.setProperty('--rot', `${item.lean}deg`);
              b.style.setProperty('--shift', `${-off}px`);
              b.style.marginLeft = `${off}px`;
            } else {
              b.style.setProperty('--rot', `${-item.lean}deg`);
              b.style.setProperty('--shift', `${off}px`);
              b.style.marginRight = `${off}px`;
            }
          }
          cellEl.appendChild(b);
        } else if (item.type === 'stack') {
          const st = document.createElement('div');
          st.className = 'stack';
          for (const l of item.layers) {
            const b = bookButton('layer', l.book, l.look, readSet);
            b.style.setProperty('--w', `${l.w * s}px`);
            b.style.setProperty('--h', `${l.h * s}px`);
            b.style.setProperty('--x', `${l.x * s}px`);
            b.insertAdjacentHTML('afterbegin', l.look.recipe % 2
              ? '<span class="d d-band t"></span><span class="d d-band b"></span>'
              : '<span class="d d-label"></span>');
            st.appendChild(b);
          }
          cellEl.appendChild(st);
        } else if (item.type === 'face') {
          const h = item.hf * H;
          const b = bookButton('face', item.book, item.look, readSet);
          b.style.setProperty('--w', `${h * 0.7}px`);
          b.style.setProperty('--h', `${h}px`);
          b.style.margin = '0 7px';
          b.insertAdjacentHTML('afterbegin',
            `<span class="d cover-frame"></span><span class="d cover-line l1"></span><span class="d cover-line l2"></span><span class="d cover-art">${svgIcon(item.look.icon)}</span>`);
          cellEl.appendChild(b);
        } else {
          const d = DECOR[item.kind];
          const el = document.createElement('div');
          el.className = 'decor';
          el.style.height = `${d.hf * H}px`;
          el.style.width = `${d.hf * H * d.ar}px`;
          const img = new Image();
          img.src = d.src;
          img.alt = '';
          img.decoding = 'async';
          img.draggable = false;
          el.appendChild(img);
          cellEl.appendChild(el);
        }
      });
      rowEl.appendChild(cellEl);
    }
    frag.appendChild(rowEl);
  }
  return frag;
}

// ───── 팝업 ─────

const ORIGIN = { 'kr-modern': '한국 근대문학', 'kr-classic': '한국 고전', 'world': '세계 고전' };
const STATUS = {
  ready: ['원문 준비됨', 'st-ready'],
  modernize: ['현대어로 다듬는 중', 'st-modernize'],
  translate: ['번역 준비 중', 'st-translate'],
};

function readingTime(mins) {
  if (mins < 60) return `약 ${mins}분`;
  const h = Math.round((mins / 60) * 2) / 2;
  return `약 ${h}시간`;
}

function setupSheet(onClose) {
  const sheet = document.getElementById('sheet');
  const $ = id => document.getElementById(id);
  const toggle = $('sheet-toggle');
  const summary = $('sheet-summary');

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    summary.hidden = open;
    toggle.firstChild.textContent = open ? '요약 보기 ' : '요약 접기 ';
  });

  // 바깥(배경) 누르면 닫기
  sheet.addEventListener('click', e => {
    if (e.target === sheet) sheet.close();
  });
  sheet.addEventListener('close', onClose);

  return function open(book, look) {
    $('sheet-origin').textContent = book.origin === 'world' ? `${ORIGIN.world} · ${book.country}` : ORIGIN[book.origin];
    $('sheet-title').textContent = book.title;
    $('sheet-author').textContent = book.life ? `${book.author} (${book.life})` : book.author;

    const meta = $('sheet-meta');
    meta.replaceChildren();
    const chips = [
      [book.yearLabel || `${book.year}년`],
      [book.form],
      [readingTime(book.mins)],
      STATUS[book.text],
    ];
    for (const [text, cls] of chips) {
      const li = document.createElement('li');
      li.textContent = text;
      if (cls) li.className = cls;
      meta.appendChild(li);
    }

    $('sheet-line').textContent = book.line;
    $('sheet-summary-text').textContent = book.summary;
    summary.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.firstChild.textContent = '요약 보기 ';

    const cover = $('sheet-cover');
    applyLook(cover, look);
    sheet.style.setProperty('--c', look.c);
    cover.innerHTML = `<span class="d cover-frame"></span><span class="d cover-line l1"></span><span class="d cover-line l2"></span><span class="d cover-art">${svgIcon(look.icon)}</span>`;
    const t = titleSpan(book);
    cover.appendChild(t);
    const au = document.createElement('span');
    au.className = 'sheet-cover-author';
    au.textContent = book.author;
    cover.appendChild(au);

    sheet.showModal();
  };
}

// ───── 시작 ─────

async function main() {
  const caseEl = document.getElementById('case');
  const countEl = document.getElementById('count');
  const books = await fetch('assets/books.json').then(r => r.json());
  const seq = buildSequence(books);
  const readSet = loadRead();

  const updateCount = () => {
    countEl.innerHTML = `꺼내 본 책 <b>${readSet.size}</b> / ${books.length}권`;
  };

  let pulled = null;
  const openSheet = setupSheet(() => {
    if (!pulled) return;
    const id = pulled.dataset.id;
    pulled.classList.remove('is-pulled');
    if (!readSet.has(id)) {
      readSet.add(id);
      saveRead(readSet);
      setReadState(pulled, true);
      updateCount();
    }
    pulled.focus({ preventScroll: true });
    pulled = null;
  });

  caseEl.addEventListener('click', e => {
    const b = e.target.closest('.bk');
    if (!b) return;
    pulled = b;
    b.classList.add('is-pulled');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => openSheet(b._book, b._look), reduce ? 0 : 200);
  });

  let lastW = 0;
  const draw = () => {
    const w = caseEl.clientWidth;
    if (w === lastW) return;
    lastW = w;
    const H = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-h')) || 200;
    const perRow = w >= 640 ? 2 : 1;
    const rows = layout(seq, w, H, perRow);
    caseEl.replaceChildren(render(rows, H, readSet));
  };

  updateCount();
  draw();
  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 120); });
}

main().catch(err => {
  console.error(err);
  document.getElementById('case').textContent = '책장을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.';
});
