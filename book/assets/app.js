// 슬로우모닝 도서관 · 책장
// 모바일 우선: 옆으로 넘기는 책장 세 줄.
// 넘기다 가운데에 온 책은 옆으로 돌아서 앞표지를 보여 주고, 줄 위 가운데에 힌트 단어가 떠요.
// 책은 단색 책등과 앞표지로 된 작은 3D 상자예요(CSS로 그림). 제목은 책에 쓰지 않아요.
// 책 순서와 모양은 고정된 씨앗(seed)으로 정해져서, 다시 들어와도 같은 자리에 같은 책이 있어요.

import { setupReader } from './reader.js?v=20261129n';

const SEED = 20261129;
const STORE_KEY = 'slowmorn-library:read';
const MARK_SRC = 'assets/art/mark.webp';   // 읽은 책에 꽂히는 북마크 (Higgsfield 그림)
const ROWS = 3;
const PER_ROW = 6;   // 한 줄에 진짜 책 6권 (나머지는 장식용 책)

// 단색 팔레트 [책 색, 무늬 색]
const PALETTE = [
  ['#f28cc0', '#7c2350'], ['#c7698d', '#f7dbe6'], ['#e8213f', '#fbe3e6'],
  ['#22304f', '#c9d3ea'], ['#2b4ea2', '#dfe6fb'], ['#d2d1cc', '#3b3a36'],
  ['#f2a22b', '#5a3505'], ['#2b1b17', '#e8d5c4'], ['#ea5a2c', '#fde3d8'],
  ['#2e6a45', '#dcefe2'], ['#9fc4ec', '#1d3f68'], ['#3b3b3b', '#e7e7e7'],
  ['#7a4a8c', '#efe0f6'], ['#e9d3a6', '#5b4320'], ['#1c6f73', '#d7f0f0'],
  ['#f4f1ea', '#3a3833'],
];
const SPINE_MARKS = ['bands', 'type', 'label', 'dot', 'type2', 'plain'];
const COVER_MARKS = ['circle', 'square', 'arch', 'stripe', 'frame'];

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
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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

// ───── 책 모양 정하기 (화면 크기와 상관없이 고정) ─────

// 분량이 길수록 두꺼운 책 (책 높이 대비 책등 두께)
function thickness(rng, mins) {
  if (mins <= 30) return between(rng, 0.12, 0.16);
  if (mins <= 120) return between(rng, 0.16, 0.2);
  if (mins <= 300) return between(rng, 0.2, 0.25);
  return between(rng, 0.25, 0.31);
}

function lookOf(rng, t) {
  const [c, a] = pick(rng, PALETTE);
  return {
    c, a,
    hf: between(rng, 0.74, 1),          // 책 높이 (줄 높이 대비)
    t,                                  // 책등 두께 (책 높이 대비)
    cw: between(rng, 0.66, 0.76),       // 앞표지 너비 (책 높이 대비)
    spine: pick(rng, SPINE_MARKS),
    cover: pick(rng, COVER_MARKS),
    markY: between(rng, 0.1, 0.24),
  };
}

// 책장에 꽂을 진짜 책 고르기: 요약본이 있는 책을 먼저, 줄마다 6권씩.
function pickShown(books) {
  const rng = mulberry32(SEED + 7);
  const ready = shuffle(rng, books.filter(b => b.abridged));
  const rest = shuffle(rng, books.filter(b => !b.abridged));
  return [...ready, ...rest].slice(0, ROWS * PER_ROW);
}

// 진짜 책 사이사이에 장식용 책을 3~4권씩 끼워 책장을 채움.
// 장식용 책은 누를 수 없고 돌아가지도 않아요. 가운데에서 돌아가는 건 진짜 책뿐.
function buildRows(books) {
  const rng = mulberry32(SEED);
  const order = shuffle(rng, books);
  const real = Array.from({ length: ROWS }, () => []);
  order.forEach((book, i) => real[i % ROWS].push(book));

  return real.map(list => {
    const row = [];
    let sinceLean = 0;
    const filler = n => {
      for (let k = 0; k < n; k++) {
        const lean = sinceLean > 5 && rng() < 0.2 ? between(rng, 5, 10) : 0;
        sinceLean = lean ? 0 : sinceLean + 1;
        row.push({ deco: true, lean, ...lookOf(rng, between(rng, 0.1, 0.26)) });
      }
    };
    filler(3 + Math.floor(rng() * 2));
    for (const book of list) {
      row.push({ book, lean: 0, ...lookOf(rng, thickness(rng, book.mins)) });
      sinceLean++;
      filler(3 + Math.floor(rng() * 2));
    }
    filler(3);
    return row;
  });
}

// ───── 그리기 ─────

function spineFace(look) {
  const f = document.createElement('span');
  f.className = `face sp sp-${look.spine}`;
  f.style.setProperty('--my', `${(look.markY * 100).toFixed(1)}%`);
  f.innerHTML = '<i></i><i></i>';
  return f;
}
function coverFace(look, cls = 'face cv') {
  const f = document.createElement('span');
  f.className = `${cls} cv-${look.cover}`;
  f.innerHTML = '<i></i>';
  return f;
}

function bookButton(item, H, readSet) {
  const h = item.hf * H;
  const w = Math.max(10, item.t * h);
  const cw = item.cw * h;
  const b = document.createElement(item.deco ? 'span' : 'button');
  if (item.deco) {
    b.className = 'bk deco';
    b.setAttribute('aria-hidden', 'true');
    b._deco = true;
  } else {
    b.type = 'button';
    b.className = 'bk';
    b.dataset.id = item.book.id;
    b._book = item.book;
  }
  b._look = item;
  b._w = w; b._cw = item.deco ? w : cw;
  b._k = 0.7 + ((item.hf * 997) % 1) * 0.6;   // 움직일 때 기우는 정도 (책마다 조금씩 다르게)
  b.style.setProperty('--k', b._k.toFixed(2));
  b.style.setProperty('--w', `${w}px`);
  b.style.setProperty('--h', `${h}px`);
  b.style.setProperty('--cw', `${cw}px`);
  b.style.setProperty('--c', item.c);
  b.style.setProperty('--a', item.a);
  if (item.lean) {
    b._lean = item.lean;
    b.style.marginRight = `${h * Math.sin(item.lean * Math.PI / 180) + 2}px`;   // 기운 책이 옆 책과 겹치지 않게
  }

  const box = document.createElement('span');
  box.className = 'box';
  box.appendChild(spineFace(item));
  if (!item.deco) box.appendChild(coverFace(item));
  b.appendChild(box);
  if (!item.deco) setReadState(b, readSet.has(item.book.id));
  return b;
}

function setReadState(b, isRead) {
  b.classList.toggle('is-read', isRead);
  // 화면에는 제목을 보여 주지 않지만, 화면 읽기 프로그램에는 힌트와 함께 알려 줌
  b.setAttribute('aria-label', isRead ? `${b._book.title} · 읽어 본 책` : `힌트: ${b._book.hint}`);
  const has = b.querySelector('.mark');
  if (isRead && !has) {
    b.querySelector('.sp').appendChild(img(MARK_SRC, 'mark'));
    b.querySelector('.cv').appendChild(img(MARK_SRC, 'mark'));
  }
  if (!isRead && has) b.querySelectorAll('.mark').forEach(m => m.remove());
}

function renderRow(items, H, readSet, idx) {
  const shelf = document.createElement('section');
  shelf.className = 'shelf';
  shelf.setAttribute('aria-label', `책장 ${idx + 1}번째 줄`);

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.setAttribute('aria-hidden', 'true');

  const track = document.createElement('div');
  track.className = 'track';
  const lane = document.createElement('div');
  lane.className = 'lane';
  for (const item of items) lane.appendChild(bookButton(item, H, readSet));

  track.appendChild(lane);
  shelf.append(hint, track);
  return shelf;
}

// ───── 줄마다: 가운데 책을 돌려 앞표지 보이기 + 힌트 ─────

const DEG = Math.PI / 180;

function setupRow(shelf, firstVisit, rowIdx) {
  const track = shelf.querySelector('.track');
  const hint = shelf.querySelector('.hint');
  const all = [...shelf.querySelectorAll('.bk')];          // 장식용 책 포함 (비켜 주기 계산용)
  const books = all.filter(b => !b._deco);                // 진짜 책 (돌아가고 힌트가 뜨는 책)
  let focus = null;
  let dragX = null, dragStart = 0, dragged = false;

  const centerOf = b => b.offsetLeft + b.offsetWidth / 2;

  // 돌아가는 정도는 바로 바뀌지 않고, 목표값을 천천히 따라가요 (넘길 때 부드럽고 느리게).
  const cur = new Float64Array(all.length);   // 지금 보이는 회전 정도 (0~1)
  const tgt = new Float64Array(all.length);   // 스크롤 위치로 정한 목표
  let animT = 0;

  function apply() {
    // 돌아간 만큼 늘어난 폭을 양옆 책들이 비켜 줌 (레이아웃은 그대로, 위치만 이동)
    const extra = all.map((b, i) => {
      const th = cur[i] * 90 * DEG;
      return b._w * Math.cos(th) + b._cw * Math.sin(th) - b._w;
    });
    let leftSum = 0;
    const total = extra.reduce((sum, x) => sum + x, 0);
    all.forEach((b, i) => {
      const push = leftSum - total / 2 + extra[i] / 2;
      leftSum += extra[i];
      const t = cur[i];
      const th = t * 90 * DEG;
      b.style.setProperty('--push', `${push.toFixed(1)}px`);
      b.style.setProperty('--turn', `${(-t * 90).toFixed(2)}deg`);
      // 왼쪽 모서리를 축으로 돌기 때문에, 돌아간 모양의 가운데가 원래 자리에 오도록 옮김
      b.style.setProperty('--center', `${((b._w - (b._w * Math.cos(th) + b._cw * Math.sin(th))) / 2).toFixed(1)}px`);
      b.style.zIndex = t > 0.01 ? String(10 + Math.round(t * 10)) : '';
      b.style.setProperty('--k', (b._k * (1 - t)).toFixed(2));
      if (b._lean) {
        const lean = b._lean * (1 - t);
        b.style.setProperty('--rot', `${(-lean).toFixed(2)}deg`);
        b.style.setProperty('--shift', `${(b.offsetHeight * Math.sin(lean * DEG)).toFixed(1)}px`);
      }
    });
  }

  function tick() {
    let moving = false;
    for (let i = 0; i < cur.length; i++) {
      const d = tgt[i] - cur[i];
      if (Math.abs(d) > 0.002) { cur[i] += d * 0.09; moving = true; }
      else cur[i] = tgt[i];
    }
    apply();
    animT = moving ? setTimeout(tick, 16) : 0;
  }

  function update(instant = false) {
    const mid = track.scrollLeft + track.clientWidth / 2;
    // 가운데로 다가오는 동안 천천히 돌아감. 앞 책이 닫히는 동안 다음 책이 열리기 시작해요.
    const reach = clamp(track.clientWidth * 0.34, 100, 150);

    let best = null, bd = Infinity;
    all.forEach((b, i) => {
      if (b._deco) { tgt[i] = 0; return; }
      const d = centerOf(b) - mid;
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = b; }
      const k = clamp(1 - Math.abs(d) / reach, 0, 1);
      tgt[i] = k * k * (3 - 2 * k);          // 부드럽게(smoothstep)
    });

    if (instant || reduceMotion()) {
      clearTimeout(animT); animT = 0;
      cur.set(tgt);
      apply();
    } else if (!animT) {
      tick();
    }

    if (best !== focus) {
      focus?.classList.remove('is-focus');
      best?.classList.add('is-focus');
      focus = best;
      if (focus) {
        hint.textContent = focus._book.hint;
        hint.classList.remove('swap');
        void hint.offsetWidth;
        hint.classList.add('swap');
      }
    }
  }

  // 가운데로 데려오는 스크롤도 천천히 (브라우저 기본 smooth보다 느리게)
  let glideT = 0;
  function glideTo(left, ms = 760) {
    clearTimeout(glideT);
    const from = track.scrollLeft;
    const dist = left - from;
    if (Math.abs(dist) < 1) return;
    if (reduceMotion()) { track.scrollLeft = left; return; }
    const t0 = performance.now();
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;   // easeInOutCubic
      track.scrollLeft = from + dist * e;
      glideT = p < 1 ? setTimeout(step, 16) : 0;
    };
    step();
  }
  const stopGlide = () => { clearTimeout(glideT); glideT = 0; };

  // 스크롤 이벤트는 이미 화면 갱신에 맞춰 오므로 바로 계산 (책이 줄마다 20권 남짓이라 가벼움).
  // 멈추면 가장 가까운 책을 가운데로 맞춤. (CSS 스크롤 스냅은 책을 돌리는 변형과 부딪혀서 쓰지 않음)
  let settleT = 0, touching = false;

  // 넘길 때 책들이 관성으로 살짝 밀리듯 기울었다가 천천히 제자리로
  let sway = 0, lastLeft = track.scrollLeft, lastT = performance.now(), swayTimer = 0;
  const setSway = v => { sway = v; shelf.style.setProperty('--sway', `${v.toFixed(2)}deg`); };
  const relax = () => {
    if (Math.abs(sway) < 0.05) { setSway(0); swayTimer = 0; return; }
    setSway(sway * 0.86);
    swayTimer = setTimeout(relax, 16);
  };
  const feelScroll = () => {
    const now = performance.now();
    const dt = Math.max(8, now - lastT);
    const v = (track.scrollLeft - lastLeft) / dt;          // px/ms (오른쪽으로 넘기면 +)
    lastLeft = track.scrollLeft; lastT = now;
    const target = clamp(v * 4.5, -6, 6);
    setSway(sway + (target - sway) * 0.35);
    clearTimeout(swayTimer);
    swayTimer = setTimeout(relax, 60);
  };
  const settle = () => {
    if (touching || dragX != null || !focus || glideT) return;
    glideTo(centerOf(focus) - track.clientWidth / 2);
  };
  track.addEventListener('scroll', () => {
    update();
    if (!reduceMotion()) feelScroll();
    clearTimeout(settleT);
    settleT = setTimeout(settle, 180);
  }, { passive: true });
  track.addEventListener('touchstart', () => { touching = true; stopGlide(); }, { passive: true });
  track.addEventListener('touchend', () => { touching = false; clearTimeout(settleT); settleT = setTimeout(settle, 180); }, { passive: true });

  // 데스크톱: 세로 휠도 가로로, 끌어서 넘기기
  track.addEventListener('wheel', e => {
    stopGlide();
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      track.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });

  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    stopGlide();
    dragX = e.clientX; dragStart = track.scrollLeft; dragged = false;
  });
  addEventListener('pointermove', e => {
    if (dragX == null) return;
    const dx = e.clientX - dragX;
    if (Math.abs(dx) > 4) { dragged = true; shelf.classList.add('dragging'); }
    track.scrollLeft = dragStart - dx;
  });
  addEventListener('pointerup', () => {
    if (dragX == null) return;
    dragX = null;
    shelf.classList.remove('dragging');
    settle();
  });
  track.addEventListener('click', e => {
    if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; }
  }, true);

  track.addEventListener('scrollend', () => update(), { passive: true });

  // 처음엔 줄마다 다른 책이 가운데에 오게.
  // 새로고침 때 브라우저가 예전 스크롤 위치를 되살리며 덮어쓸 수 있어서, 잠시 뒤 한 번 더 맞춤
  const place = () => {
    const target = books[Math.floor(books.length * [0.4, 0.55, 0.3][rowIdx % 3])];
    if (target) track.scrollLeft = centerOf(target) - track.clientWidth / 2;
    update(true);
  };
  if (firstVisit) {
    place();
    setTimeout(place, 80);
  } else {
    update(true);
  }

  return {
    shelf,
    refresh: () => update(true),
    isFocus: b => b === focus,
    // 장식용 책을 누르면 가장 가까운 진짜 책을 가운데로
    nearestReal(el) {
      const x = centerOf(el);
      return books.reduce((a, b) => (Math.abs(centerOf(b) - x) < Math.abs(centerOf(a) - x) ? b : a), books[0]);
    },
    centerOn(b) {
      glideTo(centerOf(b) - track.clientWidth / 2);
    },
    get ratio() { return track.scrollLeft / Math.max(1, track.scrollWidth); },
    set ratio(v) { track.scrollLeft = v * track.scrollWidth; },
  };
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

    // 고른 책의 앞표지를 그대로 보여 줌
    const look = button._look;
    const cover = $('sheet-cover');
    cover.replaceChildren();
    const cv = coverFace(look, 'big-cover');
    cv.style.setProperty('--c', look.c);
    cv.style.setProperty('--a', look.a);
    cv.style.setProperty('--ar', look.cw);
    cover.appendChild(cv);

    sheet.showModal();
  };
}

// ───── 시작 ─────

function bookHeight() {
  // 화면 높이에 맞춰 책 크기를 정해서, 세 줄이 한 화면에 들어오게
  const wide = window.innerWidth >= 760;
  return Math.round(clamp(window.innerHeight * (wide ? 0.165 : 0.155), 104, 190));
}

async function main() {
  const shelvesEl = document.getElementById('shelves');
  const countEl = document.getElementById('count');
  const books = await fetch('assets/books.json').then(r => r.json());

  const shown = pickShown(books);
  const rows = buildRows(shown);
  const readSet = loadRead();
  const openReader = setupReader();
  let rowCtl = [];

  const updateCount = () => {
    const n = shown.filter(b => readSet.has(b.id)).length;
    countEl.innerHTML = `꺼내 본 책 <b>${n}</b><span>/${shown.length}</span>`;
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

  shelvesEl.addEventListener('click', e => {
    let b = e.target.closest('.bk');
    if (!b) return;
    const ctl = rowCtl.find(c => c.shelf.contains(b));
    if (b._deco) { if (ctl) ctl.centerOn(ctl.nearestReal(b)); return; }
    // 가운데가 아닌 책을 누르면 먼저 가운데로 데려와 돌려 보여 주고, 가운데 책을 누르면 정보를 열어요
    if (ctl && !ctl.isFocus(b)) { ctl.centerOn(b); return; }
    pulled = b;
    b.classList.add('is-pulled');
    setTimeout(() => openSheet(b._book, b), reduceMotion() ? 0 : 180);
  });

  let lastH = 0;
  const draw = () => {
    const H = bookHeight();
    if (H === lastH) { rowCtl.forEach(c => c.refresh()); return; }
    const first = lastH === 0;
    const ratios = rowCtl.map(c => c.ratio);
    lastH = H;
    document.documentElement.style.setProperty('--book-h', `${H}px`);
    shelvesEl.replaceChildren(...rows.map((items, i) => renderRow(items, H, readSet, i)));
    rowCtl = [...shelvesEl.children].map((s, i) => setupRow(s, first, i));
    if (!first) rowCtl.forEach((c, i) => { c.ratio = ratios[i]; c.refresh(); });
  };

  updateCount();
  draw();
  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 150); });
}

main().catch(err => {
  console.error(err);
  document.getElementById('shelves').textContent = '책장을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.';
});
