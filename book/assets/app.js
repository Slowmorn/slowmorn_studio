// 슬로우모닝 도서관 · 책장
// 책·책장·북마크 그림은 Higgsfield로 미리 그려 둔 이미지(assets/art)를 조합해서 써요.
// 책 순서와 모양은 고정된 씨앗(seed)으로 정해져서, 다시 들어와도 같은 자리에 같은 책이 있어요.

import { setupReader } from './reader.js';

const SEED = 20261129;
const STORE_KEY = 'slowmorn-library:read';
const ART = 'assets/art/';

// 선반 장식 (hf: 선반 높이 대비 높이, ar: 가로/세로)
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
const between = (rng, a, b) => a + rng() * (b - a);

function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function img(src, cls = '') {
  const el = new Image();
  el.src = src;
  el.alt = '';
  el.decoding = 'async';
  el.draggable = false;
  if (cls) el.className = cls;
  return el;
}

function loadRead() {
  try { return new Set(JSON.parse(localStorage.getItem(STORE_KEY) || '[]')); }
  catch { return new Set(); }
}
function saveRead(set) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify([...set])); } catch { /* 저장이 안 돼도 화면은 그대로 */ }
}

// ───── 책 고르기 (화면 크기와 상관없이 고정) ─────

// 분량이 길수록 두꺼운 책등 그림을 고름 (가로/세로 비율 기준)
function wantRatio(rng, mins) {
  if (mins <= 30) return between(rng, 0.10, 0.15);
  if (mins <= 120) return between(rng, 0.14, 0.19);
  if (mins <= 300) return between(rng, 0.18, 0.24);
  return between(rng, 0.23, 0.32);
}

function makePicker(rng, list) {
  const used = new Array(list.length).fill(0);
  return function (want) {
    let best = 0, score = Infinity;
    for (let k = 0; k < 8; k++) {
      const i = Math.floor(rng() * list.length);
      const s = (want == null ? 0 : Math.abs(list[i].ar - want)) + used[i] * 0.03;
      if (s < score) { score = s; best = i; }
    }
    used[best]++;
    return list[best];
  };
}

function buildSequence(books, art) {
  const rng = mulberry32(SEED);
  const order = shuffle(rng, books);
  const pickSpine = makePicker(rng, art.spines);
  const pickCover = makePicker(rng, art.covers);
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
        layers.push({ book, sprite: pickSpine(between(rng, 0.13, 0.2)), len: between(rng, 116, 150), x: between(rng, 0, 12) });
      }
      seq.push({ type: 'stack', layers });
      sinceDecor += 2; sinceSep = 0;
    } else if (r < 0.15) {
      const book = order[i++];
      seq.push({ type: 'face', book, sprite: pickCover(null), hf: between(rng, 0.66, 0.76) });
      sinceDecor += 1; sinceSep = 0;
    } else {
      const book = order[i++];
      sinceSep++;
      const sep = sinceSep >= 4 && rng() < 0.3;
      if (sep) sinceSep = 0;
      seq.push({ type: 'spine', book, sprite: pickSpine(wantRatio(rng, book.mins)), hf: between(rng, 0.66, 0.88), sep, lean: between(rng, 9, 15) });
      sinceDecor++;
    }
  }
  return seq;
}

// ───── 배치 ─────

const M_ITEM = 14;
const M_SPINE = 1;
const M_SEP = 9;

function outerWidth(item, s, H) {
  switch (item.type) {
    case 'spine': return item.hf * H * item.sprite.ar + (item.sep ? M_SEP : M_SPINE);
    case 'stack': return Math.max(...item.layers.map(l => (l.len + l.x) * s)) + M_ITEM;
    case 'face': return item.hf * H * item.sprite.ar + M_ITEM;
    case 'decor': return DECOR[item.kind].hf * H * DECOR[item.kind].ar + M_ITEM;
  }
}

function layout(seq, caseWidth, H, perRow) {
  const s = H / 200;
  const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap')) || 12;
  const inner = caseWidth - gap * 2;
  const rows = [];
  const taken = new Uint8Array(seq.length);
  let p = 0, rowIdx = 0;

  while (p < seq.length) {
    const rng = mulberry32(SEED + rowIdx * 97);
    const split = perRow === 2 ? between(rng, 0.38, 0.62) : 1;
    const widths = perRow === 2 ? [(inner - gap) * split, (inner - gap) * (1 - split)] : [inner];
    const row = [];
    for (let c = 0; c < widths.length; c++) {
      const cellRng = mulberry32(SEED + rowIdx * 97 + c * 13 + 1);
      const avail = widths[c] - 20;
      const items = [];
      let used = 0;
      // 순서대로 채우다가 안 들어가면, 뒤쪽 몇 권 중에서 남은 자리에 맞는 것을 당겨 와 빈칸을 줄임
      for (let j = p, misses = 0; j < seq.length && misses < 10; j++) {
        if (taken[j]) continue;
        const w = outerWidth(seq[j], s, H);
        if (used + w > avail && items.length) { misses++; continue; }
        items.push(seq[j]); used += w; taken[j] = 1;
        if (avail - used < 24) break;
      }
      while (p < seq.length && taken[p]) p++;
      const right = cellRng() < 0.4;
      const leftover = avail - used;
      let leanIdx = -1;
      const edge = right ? 0 : items.length - 1;
      const cand = items[edge];
      if (cand && cand.type === 'spine' && items.length > 2) {
        const need = cand.hf * H * Math.sin(cand.lean * Math.PI / 180) + 6;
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

let MARK = null;   // 북마크 그림 목록

function bookButton(cls, book, sprite, src, readSet) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bk ' + cls;
  b.dataset.id = book.id;
  b._book = book;
  b._sprite = sprite;
  b._kind = cls;
  b.appendChild(img(src, 'bk-img'));
  setReadState(b, readSet.has(book.id));
  return b;
}

function setReadState(b, isRead) {
  b.classList.toggle('is-read', isRead);
  // 화면에는 제목을 보여 주지 않지만, 화면 읽기 프로그램에는 알려 줌
  b.setAttribute('aria-label', isRead ? `${b._book.title} · 읽어 본 책` : '아직 꺼내 보지 않은 책');
  const old = b.querySelector('.mark');
  if (isRead && !old) {
    const m = MARK[b._book.id.length % MARK.length];
    b.appendChild(img(ART + m.src, 'mark'));
  }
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
          const b = bookButton('spine', item.book, item.sprite, ART + item.sprite.src, readSet);
          b.style.setProperty('--w', `${h * item.sprite.ar}px`);
          b.style.setProperty('--h', `${h}px`);
          b.style.marginRight = `${item.sep ? M_SEP : M_SPINE}px`;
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
            const len = l.len * s;
            const b = bookButton('layer', l.book, l.sprite, ART + l.sprite.rot, readSet);
            b.style.setProperty('--w', `${len}px`);
            b.style.setProperty('--h', `${len * l.sprite.ar}px`);
            b.style.setProperty('--x', `${l.x * s}px`);
            st.appendChild(b);
          }
          cellEl.appendChild(st);
        } else if (item.type === 'face') {
          const h = item.hf * H;
          const b = bookButton('face', item.book, item.sprite, ART + item.sprite.src, readSet);
          b.style.setProperty('--w', `${h * item.sprite.ar}px`);
          b.style.setProperty('--h', `${h}px`);
          b.style.margin = '0 7px';
          cellEl.appendChild(b);
        } else {
          const d = DECOR[item.kind];
          const el = document.createElement('div');
          el.className = 'decor';
          el.style.height = `${d.hf * H}px`;
          el.style.width = `${d.hf * H * d.ar}px`;
          el.appendChild(img(d.src));
          cellEl.appendChild(el);
        }
      });
      rowEl.appendChild(cellEl);
    }
    frag.appendChild(rowEl);
  }
  return frag;
}

// ───── 책 정보 팝업 ─────

const ORIGIN = { 'kr-modern': '한국 근대문학', 'kr-classic': '한국 고전', 'world': '세계 고전' };
const STATUS = {
  ready: ['원문 준비됨', 'st-ready'],
  modernize: ['현대어로 다듬는 중', 'st-modernize'],
  translate: ['번역 준비 중', 'st-translate'],
};

function readingTime(mins) {
  if (mins < 60) return `약 ${mins}분`;
  return `약 ${Math.round((mins / 60) * 2) / 2}시간`;
}

function setupSheet(onClose, openReader) {
  const sheet = document.getElementById('sheet');
  const $ = id => document.getElementById(id);
  const readBtn = $('sheet-abridged');
  let current = null;

  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  sheet.addEventListener('close', onClose);
  readBtn.addEventListener('click', () => { if (current) openReader(current); });

  return function open(book, button) {
    current = book;
    $('sheet-origin').textContent = book.origin === 'world' ? `${ORIGIN.world} · ${book.country}` : ORIGIN[book.origin];
    $('sheet-title').textContent = book.title;
    $('sheet-author').textContent = book.life ? `${book.author} (${book.life})` : book.author;

    const meta = $('sheet-meta');
    meta.replaceChildren();
    for (const [text, cls] of [[book.yearLabel || `${book.year}년`], [book.form], [readingTime(book.mins)], STATUS[book.text]]) {
      const li = document.createElement('li');
      li.textContent = text;
      if (cls) li.className = cls;
      meta.appendChild(li);
    }

    $('sheet-line').textContent = book.line;
    $('sheet-blurb').textContent = book.summary;

    if (book.abridged) {
      readBtn.disabled = false;
      readBtn.textContent = `요약본 보기 · 약 ${book.abridged.toLocaleString()}자`;
    } else {
      readBtn.disabled = true;
      readBtn.textContent = '요약본 준비 중';
    }

    // 고른 책 그림을 그대로 보여 줌 (눕힌 책도 세워서)
    const cover = $('sheet-cover');
    cover.replaceChildren();
    const sp = button._sprite;
    cover.className = 'sheet-cover ' + (button._kind === 'face' ? 'is-face' : 'is-spine');
    cover.style.setProperty('--ar', sp.ar);
    cover.appendChild(img(ART + sp.src));

    sheet.showModal();
  };
}

// ───── 시작 ─────

async function main() {
  const caseEl = document.getElementById('case');
  const countEl = document.getElementById('count');
  const [books, art] = await Promise.all([
    fetch('assets/books.json').then(r => r.json()),
    fetch(ART + 'manifest.json').then(r => r.json()),
  ]);
  MARK = art.marks;
  // CSS 변수 속 url()은 CSS 파일 기준으로 풀리므로 절대 주소로 넘김
  const abs = p => new URL(ART + p, location.href).href;
  document.documentElement.style.setProperty('--tex-frame', `url("${abs(art.frame)}")`);
  document.documentElement.style.setProperty('--tex-back', `url("${abs(art.back)}")`);

  const seq = buildSequence(books, art);
  const readSet = loadRead();
  const openReader = setupReader();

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
  }, openReader);

  caseEl.addEventListener('click', e => {
    const b = e.target.closest('.bk');
    if (!b) return;
    pulled = b;
    b.classList.add('is-pulled');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => openSheet(b._book, b), reduce ? 0 : 200);
  });

  let lastW = 0;
  const draw = () => {
    const w = caseEl.clientWidth;
    if (w === lastW) return;
    lastW = w;
    const H = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-h')) || 200;
    const perRow = w >= 640 ? 2 : 1;
    caseEl.replaceChildren(render(layout(seq, w, H, perRow), H, readSet));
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
