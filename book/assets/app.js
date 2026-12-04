// 슬로우모닝 도서관 · 책장
// 모바일 우선: 옆으로 넘기는 책장 한 줄 + 아래 원형 다이얼.
// 책장은 일주일마다 바뀌어요(원문이 있는 책 중 20권). 하루에 꺼내 볼 수 있는 책은 3권.
// 넘기다 가운데에 온 책은 옆으로 돌아서 앞표지(그림 + 책 속 구절)를 보여 줘요.
// 책은 단색 책등과 앞표지로 된 작은 3D 상자예요(CSS로 그림). 제목은 책에 쓰지 않아요.

import { setupReader, loadProgress } from './reader.js?v=20261206f';
import { keepBook, getAllKept, removeKept } from './keep.js?v=3';

const SEED = 20261129;
const DATA_V = '20261204i';   // 책 목록이 바뀌면 함께 올려서 캐시를 새로 받게
const STORE_KEY = 'slowmorn-library:read';
const TODAY_KEY = 'slowmorn-library:today';
const ROWS = 1;      // 책장 한 줄
const WEEKLY = 20;   // 이번 주 책장에 꽂히는 진짜 책 (사이사이는 장식용 책)
const DAILY = 3;     // 하루에 꺼내 볼 수 있는 책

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
  if (mins <= 30) return between(rng, 0.09, 0.12);
  if (mins <= 120) return between(rng, 0.12, 0.15);
  if (mins <= 300) return between(rng, 0.15, 0.18);
  return between(rng, 0.18, 0.22);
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

// ───── 이번 주 책장 / 오늘 꺼낸 책 ─────

const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 이번 주 월요일(0시)
function weekStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

// 이번 주 책장: weeks.json(편집 페이지에서 고른 목록)에 이번 주가 있으면 그대로,
// 없으면 원문이 있는 책 중에서 날짜로 섞은 20권 (같은 주에는 누구나 같은 책장)
function pickWeek(books, weeks) {
  const mon = weekStart();
  const ready = books.filter(b => b.orig);
  const plan = weeks?.find(w => w.start === dayKey(mon));
  if (plan) {
    const byId = new Map(ready.map(b => [b.id, b]));
    const list = plan.books.map(id => byId.get(id)).filter(Boolean);
    if (list.length) return list;
  }
  const seed = mon.getFullYear() * 10000 + (mon.getMonth() + 1) * 100 + mon.getDate();
  return shuffle(mulberry32(seed), ready).slice(0, WEEKLY);
}

function weekLabel() {
  const mon = weekStart();
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  return `${mon.getMonth() + 1}.${mon.getDate()} – ${sun.getMonth() + 1}.${sun.getDate()}`;
}

function loadToday() {
  const today = dayKey(new Date());
  try {
    const v = JSON.parse(localStorage.getItem(TODAY_KEY) || 'null');
    if (v && v.d === today && Array.isArray(v.ids)) return v;
  } catch { /* 저장된 값이 없거나 깨졌으면 새로 */ }
  return { d: today, ids: [] };
}
function saveToday(v) {
  try { localStorage.setItem(TODAY_KEY, JSON.stringify(v)); } catch { /* 저장이 안 돼도 화면은 그대로 */ }
}

// 진짜 책 사이사이에 장식용 책을 3~4권씩 끼워 책장을 채움.
// 장식용 책은 누를 수 없고 돌아가지도 않아요. 가운데에서 돌아가는 건 진짜 책뿐.
function buildRows(books) {
  const rng = mulberry32(SEED + Math.round(weekStart().getTime() / 86400000));   // 책 모양도 주마다 새로
  const order = books;                                                          // pickWeek에서 이미 섞음
  const real = Array.from({ length: ROWS }, () => []);
  order.forEach((book, i) => real[i % ROWS].push(book));

  return real.map(list => {
    const row = [];
    let sinceLean = 0;
    const filler = n => {
      for (let k = 0; k < n; k++) {
        const lean = sinceLean > 5 && rng() < 0.2 ? between(rng, 5, 10) : 0;
        sinceLean = lean ? 0 : sinceLean + 1;
        row.push({ deco: true, lean, ...lookOf(rng, between(rng, 0.075, 0.17)) });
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
// 앞표지: 책에 어울리는 그림(Higgsfield) + 책 속 유명한 구절
function coverFace(look, cls = 'face cv', book = null) {
  const f = document.createElement('span');
  if (!book) {
    f.className = `${cls} cv-${look.cover}`;
    f.innerHTML = '<i></i>';
    return f;
  }
  f.className = `${cls} has-art`;
  const art = document.createElement('span');
  art.className = 'art';
  art.appendChild(img(`assets/covers/${book.id}.webp`));
  f.appendChild(art);
  if (book.quote) {
    const q = document.createElement('span');
    q.className = 'q';
    q.textContent = book.quote;
    f.appendChild(q);
  }
  // 맨 아래: 원문 언어 (한국어 / English …)
  const lang = document.createElement('span');
  lang.className = 'lang';
  const code = book.orig?.lang || 'ko';
  lang.textContent = code === 'ko' ? '한국어' : LANG[code] || code;
  f.appendChild(lang);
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
  b._w = w; b._cw = item.deco ? w : cw; b._h = h;
  b._v = {};   // 마지막으로 넣은 값 (같은 값은 다시 넣지 않게)
  b.classList.add('flat');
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
  if (!item.deco) box.appendChild(coverFace(item, 'face cv', item.book));
  b.appendChild(box);
  if (!item.deco) setReadState(b, readSet.has(item.book.id));
  return b;
}

function setReadState(b, isRead) {
  b.classList.toggle('is-read', isRead);
  // 화면에는 제목을 보여 주지 않지만, 화면 읽기 프로그램에는 힌트와 함께 알려 줌
  b.setAttribute('aria-label', isRead ? `${b._book.title} · 읽어 본 책` : `표지 글귀: ${b._book.quote || b._book.hint}`);
  // 꺼내 본 책은 책 위에 작은 역삼각형 (책등·앞표지 양쪽에 달아서 돌아가도 보이게)
  const has = b.querySelector('.tri');
  if (isRead && !has) b.querySelectorAll('.sp, .cv').forEach(f => f.insertAdjacentHTML('beforeend', '<i class="tri" aria-hidden="true"></i>'));
  if (!isRead && has) b.querySelectorAll('.tri').forEach(m => m.remove());
}

function renderRow(items, H, readSet, idx) {
  const shelf = document.createElement('section');
  shelf.className = 'shelf';
  shelf.setAttribute('aria-label', `책장 ${idx + 1}번째 줄`);

  const track = document.createElement('div');
  track.className = 'track';
  const lane = document.createElement('div');
  lane.className = 'lane';
  for (const item of items) lane.appendChild(bookButton(item, H, readSet));

  track.appendChild(lane);
  shelf.append(track);
  return shelf;
}

// ───── 줄마다: 가운데 책을 돌려 앞표지 보이기 ─────

const DEG = Math.PI / 180;

function setupRow(shelf, firstVisit, rowIdx, onIndex = () => {}) {
  const track = shelf.querySelector('.track');
  shelf.querySelectorAll('.bk:not(.deco)').forEach((b, i) => { b._shelfNo = i; });
  const all = [...shelf.querySelectorAll('.bk')];          // 장식용 책 포함 (비켜 주기 계산용)
  const books = all.filter(b => !b._deco);                // 진짜 책 (돌아가고 힌트가 뜨는 책)
  let focus = null;
  let dragX = null, dragged = false;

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
    // 책이 100권 가까이라, 바뀐 값만 넣어요 (매 프레임 전부 다시 넣으면 모바일에서 버거워요)
    const set = (b, k, v) => { if (b._v[k] !== v) { b._v[k] = v; b.style.setProperty(k, v); } };
    all.forEach((b, i) => {
      const push = leftSum - total / 2 + extra[i] / 2;
      leftSum += extra[i];
      const t = cur[i];
      const th = t * 90 * DEG;
      const flat = t < 0.001;
      if (b._v.flat !== flat) { b._v.flat = flat; b.classList.toggle('flat', flat); }
      set(b, '--push', `${push.toFixed(1)}px`);
      if (!flat || b._v['--turn'] !== '0deg') {
        set(b, '--turn', flat ? '0deg' : `${(-t * 90).toFixed(2)}deg`);
        // 왼쪽 모서리를 축으로 돌기 때문에, 돌아간 모양의 가운데가 원래 자리에 오도록 옮김
        set(b, '--center', flat ? '0px' : `${((b._w - (b._w * Math.cos(th) + b._cw * Math.sin(th))) / 2).toFixed(1)}px`);
      }
      const z = t > 0.01 ? String(10 + Math.round(t * 10)) : '';
      if (b._v.z !== z) { b._v.z = z; b.style.zIndex = z; }
      set(b, '--k', (b._k * (1 - t)).toFixed(2));
      if (b._lean) {
        const lean = b._lean * (1 - t);
        set(b, '--rot', `${(-lean).toFixed(2)}deg`);
        set(b, '--shift', `${(b._h * Math.sin(lean * DEG)).toFixed(1)}px`);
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
    const reach = clamp(track.clientWidth * 0.45, 140, (books[0]?.offsetHeight || 260) * 0.65);   // 책 크기에 맞춰, 옆 진짜 책은 닫혀 있게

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
    }
  }

  // 가운데로 데려오는 스크롤도 천천히 (브라우저 기본 smooth보다 느리게)
  let glideT = 0;
  function glideTo(left, ms = 620) {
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

  // ─── 넘기기: 한 번 넘기면 세기와 상관없이 딱 한 권씩 ───
  // 브라우저 기본 스크롤(관성)은 끄고, 손가락·휠·끌기를 직접 받아서 다음/이전 진짜 책으로 데려가요.
  let index = 0;                                     // 지금 가운데 있는(또는 가는 중인) 진짜 책
  const goTo = (i, ms) => {
    index = clamp(i, 0, books.length - 1);
    onIndex(index);
    glideTo(centerOf(books[index]) - track.clientWidth / 2, ms);
  };
  const step = dir => goTo(index + dir);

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
  track.addEventListener('scroll', () => {
    update();
    if (!reduceMotion()) feelScroll();
  }, { passive: true });

  // 손가락·마우스로 끌기: 끄는 동안은 따라오고, 놓으면 방향대로 한 권만 이동
  let gx = null, gy = 0, gStart = 0, gLast = 0, gT = 0, gV = 0, axis = null;
  const down = (x, y) => {
    stopGlide();
    gx = x; gy = y; gStart = track.scrollLeft; gLast = x; gT = performance.now(); gV = 0; axis = null; dragged = false;
  };
  const move = (x, y, e) => {
    if (gx == null) return;
    const dx = x - gx, dy = y - gy;
    if (!axis) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (axis !== 'x') return;
    if (e && e.cancelable) e.preventDefault();
    dragged = true;
    shelf.classList.add('dragging');
    track.scrollLeft = gStart - dx;
    const now = performance.now();
    gV = (x - gLast) / Math.max(1, now - gT);
    gLast = x; gT = now;
  };
  const up = x => {
    if (gx == null) return;
    const dx = x - gx;
    const wasX = axis === 'x';
    gx = null;
    shelf.classList.remove('dragging');
    if (!wasX) return;
    // 조금만 밀어도(16px) 또는 살짝 튕겨도 넘어가게
    const flick = Math.abs(gV) > 0.12 && Math.abs(dx) > 6;
    if (dx < -16 || (flick && gV < 0)) step(1);
    else if (dx > 16 || (flick && gV > 0)) step(-1);
    else goTo(index);
  };
  track.addEventListener('touchstart', e => { const t = e.touches[0]; down(t.clientX, t.clientY); }, { passive: true });
  track.addEventListener('touchmove', e => { const t = e.touches[0]; move(t.clientX, t.clientY, e); }, { passive: false });
  track.addEventListener('touchend', e => { up(e.changedTouches[0].clientX); }, { passive: true });
  track.addEventListener('touchcancel', () => { if (gx != null) { gx = null; goTo(index); } }, { passive: true });

  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragX = e.clientX;
    down(e.clientX, e.clientY);
  });
  addEventListener('pointermove', e => {
    if (dragX == null) return;
    move(e.clientX, e.clientY, null);
  });
  addEventListener('pointerup', e => {
    if (dragX == null) return;
    dragX = null;
    up(e.clientX);
  });
  track.addEventListener('click', e => {
    if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; }
  }, true);

  // 휠·트랙패드: 한 번의 동작(관성으로 이어지는 이벤트 포함)에 한 권
  let wAcc = 0, wLock = false, wLockT = 0;
  const holdWheel = () => { clearTimeout(wLockT); wLockT = setTimeout(() => { wLock = false; wAcc = 0; }, 160); };
  track.addEventListener('wheel', e => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d) return;
    e.preventDefault();
    if (wLock) { holdWheel(); return; }
    wAcc += d;
    if (Math.abs(wAcc) > 8) {
      step(wAcc > 0 ? 1 : -1);
      wLock = true; wAcc = 0;
      holdWheel();
    }
  }, { passive: false });

  // 키보드: 좌우 방향키
  shelf.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); books[index].focus({ preventScroll: true }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); books[index].focus({ preventScroll: true }); }
  });

  track.addEventListener('scrollend', () => update(), { passive: true });

  // 처음엔 줄마다 다른 책이 가운데에 오게.
  // 새로고침 때 브라우저가 예전 스크롤 위치를 되살리며 덮어쓸 수 있어서, 잠시 뒤 한 번 더 맞춤
  const place = () => {
    index = Math.floor(books.length * [0.4, 0.55, 0.3][rowIdx % 3]);
    onIndex(index);
    const target = books[index];
    if (target) track.scrollLeft = centerOf(target) - track.clientWidth / 2;
    update(true);
  };
  if (firstVisit) {
    place();
    setTimeout(place, 80);
  } else {
    update(true);
    index = Math.max(0, books.indexOf(focus));
    goTo(index, 1);
  }

  return {
    shelf,
    refresh: () => update(true),
    isFocus: b => b === focus,
    step,
    goTo,
    get index() { return index; },
    get focus() { return books[index]; },
    get count() { return books.length; },
    // 장식용 책을 누르면 가장 가까운 진짜 책을 가운데로
    nearestReal(el) {
      const x = centerOf(el);
      return books.reduce((a, b) => (Math.abs(centerOf(b) - x) < Math.abs(centerOf(a) - x) ? b : a), books[0]);
    },
    centerOn(b) {
      goTo(books.indexOf(b));
    },
    get ratio() { return track.scrollLeft / Math.max(1, track.scrollWidth); },
    set ratio(v) { track.scrollLeft = v * track.scrollWidth; },
  };
}

// ───── 책 정보 팝업 ─────

const ORIGIN = { 'kr-modern': '한국 근대문학', 'kr-classic': '한국 고전', 'world': '세계 고전' };
const LANG = { ko: '', en: 'English', de: 'Deutsch' };

// 편명: 나라 코드 + 글 종류 한 자리 + 탑승 요일 두 자리 (월 01 … 일 07). 예) 한국 단편 금요일 → KR 105
const COUNTRY_CODE = { 한국: 'KR', 영국: 'GB', 미국: 'US', 러시아: 'RU', '체코·독일어': 'CZ', 독일: 'DE', 프랑스: 'FR', 중국: 'CN', 일본: 'JP', 노르웨이: 'NO' };
const FORM_NO = { 단편: 1, 단편집: 2, 중편: 3, 장편: 4, 고전소설: 5, 희곡: 6, 시집: 7 };
function flightNo(book, day) {
  const cc = COUNTRY_CODE[book.country] || (book.origin === 'world' ? 'WD' : 'KR');
  const form = FORM_NO[book.form] || 9;
  return `${cc} ${form}${String(day.getDay() || 7).padStart(2, '0')}`;
}

function readingTime(mins) {
  if (mins < 60) return `약 ${mins}분`;
  return `약 ${Math.round((mins / 60) * 2) / 2}시간`;
}

function setupSheet(onClose, openReader) {
  const sheet = document.getElementById('sheet');
  const $ = id => document.getElementById(id);
  const pass = $('pass');
  const stub = $('pass-stub');
  const resume = $('pass-resume');
  let current = null;

  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  sheet.addEventListener('close', onClose);

  // 처음 읽을 때: 바코드 종이를 통째로 뜯어 내는 모션 → 원문 열기
  // (티켓은 바로 뜯긴 모양으로 바꾸고, 떨어져 나가는 건 복제본이 그려요)
  let tearing = false;
  stub.addEventListener('click', () => {
    if (!current || tearing) return;
    const book = current;
    if (reduceMotion()) { pass.classList.add('torn'); openReader(book); return; }
    tearing = true;
    const r = stub.getBoundingClientRect();
    const d = sheet.getBoundingClientRect();
    const fly = stub.cloneNode(true);
    fly.removeAttribute('id');
    fly.classList.add('stub-fly');
    Object.assign(fly.style, { left: `${r.left - d.left}px`, top: `${r.top - d.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    sheet.appendChild(fly);
    pass.classList.add('torn');
    stub.hidden = true;
    setTimeout(() => {
      fly.remove();
      tearing = false;
      openReader(book);
    }, 760);
  });
  // 이미 읽던 책: 읽던 쪽부터
  resume.addEventListener('click', () => { if (current) openReader(current); });

  const W = ['일', '월', '화', '수', '목', '금', '토'];
  const md = d => `${d.getMonth() + 1}.${pad(d.getDate())} ${W[d.getDay()]}`;

  const api = function open(book, button) {
    current = book;
    const now = book._takenAt ? new Date(book._takenAt) : new Date();
    const lang = book.orig?.lang || 'ko';

    // 위: 책 표지 그림을 꽉 채운 배경
    $('pass-bg').style.backgroundImage = `url("${book._cover || `assets/covers/${book.id}.webp`}")`;
    pass.style.setProperty('--c', button?._look?.c || '#2a2638');

    $('ps-from').textContent = pad((button?._shelfNo ?? 0) + 1);
    $('ps-len').textContent = readingTime(book.mins);
    $('ps-form').textContent = book.form;
    $('ps-year').textContent = book.yearLabel || `${book.year}`;
    $('sheet-origin').textContent = book.origin === 'world' ? `${ORIGIN.world} · ${book.country}` : ORIGIN[book.origin];
    $('sheet-title').textContent = book.title;
    $('sheet-author').textContent = book.life ? `${book.author} (${book.life})` : book.author;
    $('ps-quote').textContent = book.quote || book.line;
    $('tk-flight').textContent = flightNo(book, now);
    $('tk-out').textContent = md(now);
    $('ps-lang').textContent = lang === 'ko' ? '한국어' : LANG[lang];
    $('ps-seat').textContent = `${pad((button?._shelfNo ?? 0) + 1)}${'ABCDEF'[book.id.length % 6]}`;
    let h = 0;
    for (const ch of book.id + dayKey(now)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    $('tk-no').textContent = `No. ${String(h % 1000000).padStart(6, '0')}`;

    api.refresh();
    sheet.showModal();
  };

  // 읽기를 시작했는지에 따라: 바코드(뜯기 전) / 뜯긴 자리 + 이어 읽기
  api.refresh = () => {
    if (!current) return;
    const prog = loadProgress()[current.id];
    pass.classList.remove('tearing');
    pass.classList.toggle('torn', !!prog);
    stub.hidden = !!prog;
    resume.hidden = !prog;
    if (prog) $('ps-page').textContent = `${prog.p} / ${prog.n}쪽`;
  };
  return api;
}

// ───── 책장 아래 내비게이션: 왼쪽·오른쪽 + 1/20 ─────

function setupNav(el, books) {
  const count = books.length;
  const prev = el.querySelector('#nav-prev');
  const next = el.querySelector('#nav-next');
  const label = el.querySelector('#nav-count');
  const api = {
    onStep: () => {},
    setIndex(i) {
      const index = clamp(i, 0, count - 1);
      label.textContent = `${index + 1} / ${count}`;
      prev.disabled = index === 0;
      next.disabled = index === count - 1;
    },
  };
  prev.addEventListener('click', () => api.onStep(-1));
  next.addEventListener('click', () => api.onStep(1));
  return api;
}

let toastT = 0;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2600);
}

// ───── History ─────

function setupTrips({ byId, lookById, openSheet }) {
  const btn = document.getElementById('trips-btn');
  const dlg = document.getElementById('trips');
  const list = document.getElementById('trips-list');
  const urls = new Map();   // 보관한 표지 → 화면에 쓸 주소 (한 번만 만들어요)
  const W = ['일', '월', '화', '수', '목', '금', '토'];
  const md = d => `${d.getMonth() + 1}.${pad(d.getDate())} ${W[d.getDay()]}`;
  let recs = [];

  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  addEventListener('slowmorn:kept', () => api.refresh());
  btn.addEventListener('click', () => { render(); dlg.showModal(); });

  const bookOf = rec => {
    const site = byId.get(rec.id);
    let cover;
    if (!site && rec.cover) {
      if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.cover));
      cover = urls.get(rec.id);
    }
    return { ...(site || rec.meta), _cover: cover, _takenAt: rec.takenAt };
  };

  function render() {
    const prog = loadProgress();
    const todayKey = dayKey(new Date());
    // 꺼낸 달마다 묶어서, 최근 달부터
    const months = [];
    for (const rec of recs) {
      const d = new Date(rec.takenAt);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (months.at(-1)?.key !== key) months.push({ key, y: d.getFullYear(), m: d.getMonth() + 1, recs: [] });
      months.at(-1).recs.push(rec);
    }
    const thisYear = new Date().getFullYear();
    list.replaceChildren(...months.map(g => {
      const sec = document.createElement('section');
      sec.className = 'trip-month';
      const h = document.createElement('h3');
      h.innerHTML = `<span class="tm-name"></span><span class="tm-year"></span><span class="tm-count"></span>`;
      h.children[0].textContent = `${g.m}월`;
      h.children[1].textContent = g.y === thisYear ? '' : `${g.y}`;
      h.children[2].textContent = `탑승권 ${g.recs.length}장`;
      const ul = document.createElement('ul');
      ul.className = 'trips-list';
      ul.append(...g.recs.map(rec => ticket(rec, prog, todayKey)));
      sec.append(h, ul);
      return sec;
    }));
  }

  function ticket(rec, prog, todayKey) {
    const book = bookOf(rec);
    const p = prog[book.id];
    const gone = !byId.has(book.id);
    const li = document.createElement('li');
    const t = document.createElement('button');
    t.type = 'button';
    t.className = 'card torn';
    t.style.setProperty('--c', lookById.get(book.id)?.c || '#2a2638');
    const when = dayKey(new Date(rec.takenAt)) === todayKey ? '오늘' : md(new Date(rec.takenAt));
    const state = p.p >= p.n ? '다 읽음' : `${p.p} / ${p.n}쪽`;
    t.setAttribute('aria-label', `${book.title}, ${when} 읽기 시작, ${state}`);
    t.innerHTML = `<span class="card-body"><span class="card-top"><span class="card-art"></span><span class="card-brand">THE CLASSICS</span><span class="card-title"></span><span class="card-no"></span></span><span class="card-stub" aria-hidden="true"></span></span>`;
    t.querySelector('.card-art').appendChild(img(book._cover || `assets/covers/${book.id}.webp`));
    t.querySelector('.card-title').textContent = book.title;
    t.querySelector('.card-no').textContent = when;
    t.addEventListener('click', () => openSheet(book));   // 탑승권을 먼저 보여 주고, 거기서 이어 읽기
    const cap = document.createElement('p');
    cap.className = 'trip-cap';
    cap.innerHTML = `<b></b><span></span>`;
    cap.firstChild.textContent = state;
    cap.lastChild.textContent = gone ? '책장 밖 · 보관본' : '';
    li.append(t, cap);
    return li;
  }

  const api = {
    async refresh() {
      const prog = loadProgress();
      recs = (await getAllKept()).filter(r => r.meta && prog[r.id]).sort((a, b) => b.takenAt - a.takenAt);
      btn.hidden = recs.length === 0;
      if (dlg.open) render();
    },
  };
  return api;
}

// ───── 시작 ─────

function bookHeight() {
  // 화면 높이에 맞춰 책 크기를 정해요 (아래 다이얼 자리를 남기고 약 30%)
  const wide = window.innerWidth >= 760;
  return Math.round(clamp(window.innerHeight * (wide ? 0.3 : 0.28), 180, 320));
}

async function main() {
  const shelvesEl = document.getElementById('shelves');
  const countEl = document.getElementById('count');
  const [books, weeks] = await Promise.all([
    // 올라간 책만 담긴 목록이라 주마다 바뀌어요: 주가 바뀌면 새로 받게
    fetch(`assets/books.json?v=${DATA_V}-${dayKey(weekStart())}`).then(r => r.json()),
    // 주가 바뀌면 새로 받도록 이번 주 월요일을 붙여요. 없거나 깨져도 책장은 날짜로 섞어서 보여 줘요
    fetch(`assets/weeks.json?v=${dayKey(weekStart())}`).then(r => (r.ok ? r.json() : null)).then(d => d?.weeks).catch(() => null),
  ]);

  const shown = pickWeek(books, weeks);
  const rows = buildRows(shown);
  const readSet = loadRead();
  const today = loadToday();
  let openSheet = null;
  const openReader = setupReader(() => { renderTickets(); openSheet?.refresh(); trips.refresh(); });
  const nav = setupNav(document.getElementById('nav'), shown);   // 한 줄이라 책장 순서 = shown 순서
  let rowCtl = [];

  const left = () => Math.max(0, DAILY - today.ids.length);
  const byId = new Map(shown.map(b => [b.id, b]));
  let pulled = null;
  const todayEl = document.getElementById('today');

  // 책 위 공간: 오늘 꺼낸 책 세 장을 작은 탑승권으로 (읽기 시작한 책은 바코드가 뜯겨 있음)
  const lookById = new Map(rows.flat().filter(it => !it.deco).map(it => [it.book.id, it]));
  const renderTickets = () => {
    todayEl.replaceChildren();
    const prog = loadProgress();
    for (let k = 0; k < DAILY; k++) {
      const book = byId.get(today.ids[k]);
      const t = document.createElement(book ? 'button' : 'div');
      const started = book && prog[book.id];
      t.className = 'card' + (book ? '' : ' empty') + (started ? ' torn' : '');
      const no = `No.${pad(k + 1)}`;
      if (book) {
        const look = lookById.get(book.id);
        t.type = 'button';
        t.style.setProperty('--c', look?.c || '#2a2638');
        t.setAttribute('aria-label', started
          ? `${book.title} 이어 읽기 (${prog[book.id].p}/${prog[book.id].n}쪽)`
          : `오늘 꺼낸 책 ${k + 1}: ${book.title}`);
        t.innerHTML = `<span class="card-body"><span class="card-top"><span class="card-art"></span><span class="card-brand">THE CLASSICS</span><span class="card-title"></span><span class="card-no">${no}</span></span><span class="card-stub" aria-hidden="true"></span></span>`;
        t.querySelector('.card-art').appendChild(img(`assets/covers/${book.id}.webp`));
        t.querySelector('.card-title').textContent = book.title;
        t.addEventListener('click', () => {
          // 탑승권 먼저: 읽기 전이면 바코드, 읽던 책이면 뜯긴 자리에 이어 읽기
          const btn = document.querySelector(`.bk[data-id="${book.id}"]`);
          pulled = null;
          openSheet(book, btn);
        });
      } else {
        t.setAttribute('aria-hidden', 'true');
        t.innerHTML = `<span class="card-body"><span class="card-top"><span class="card-no">${no}</span></span><span class="card-stub"></span></span>`;
      }
      todayEl.appendChild(t);
    }
  };

  const updateCount = () => {
    countEl.textContent = `이번 주 책장 · ${weekLabel()}`;
    renderTickets();
  };

  openSheet = setupSheet(() => {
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

  // 책 꺼내기: 오늘 이미 꺼낸 책은 다시 봐도 되고, 새 책은 하루 3권까지
  const takeOut = b => {
    const id = b._book.id;
    if (!today.ids.includes(id)) {
      if (left() <= 0) {
        toast('오늘의 세 권을 모두 꺼냈어요. 내일 또 다른 클래식이 기다려요.');
        b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
        return;
      }
      today.ids.push(id);
      saveToday(today);
      updateCount();
    }
    pulled = b;
    b.classList.add('is-pulled');
    setTimeout(() => openSheet(b._book, b), reduceMotion() ? 0 : 180);
  };

  shelvesEl.addEventListener('click', e => {
    let b = e.target.closest('.bk');
    if (!b) return;
    const ctl = rowCtl.find(c => c.shelf.contains(b));
    if (b._deco) { if (ctl) ctl.centerOn(ctl.nearestReal(b)); return; }
    // 가운데가 아닌 책을 누르면 먼저 가운데로 데려와 돌려 보여 주고, 가운데 책을 누르면 꺼내요
    if (ctl && !ctl.isFocus(b)) { ctl.centerOn(b); return; }
    takeOut(b);
  });

  // 책장 아래 내비게이션: 왼쪽·오른쪽 한 권씩 (꺼내기는 가운데 책을 눌러서)
  nav.onStep = dir => rowCtl[0]?.step(dir);

  let lastH = 0;
  const draw = () => {
    const H = bookHeight();
    if (H === lastH) { rowCtl.forEach(c => c.refresh()); return; }
    const first = lastH === 0;
    const ratios = rowCtl.map(c => c.ratio);
    lastH = H;
    document.documentElement.style.setProperty('--book-h', `${H}px`);
    document.documentElement.style.setProperty('--lane-gap', `${Math.round(H * 0.045)}px`);
    shelvesEl.replaceChildren(...rows.map((items, i) => renderRow(items, H, readSet, i)));
    rowCtl = [...shelvesEl.children].map((s, i) => setupRow(s, first, i, idx => nav.setIndex(idx)));
    if (!first) rowCtl.forEach((c, i) => { c.ratio = ratios[i]; c.refresh(); });
  };

  // History: 읽기 시작한 책 (이 기기에 보관한 사본으로, 책장에서 내려간 책도)
  const trips = setupTrips({ byId, lookById, openSheet: b => { pulled = null; openSheet(b); } });
  // 보관함 정리: 읽기 시작한 적 없는 책은 지우고, 보관함이 생기기 전에 읽던 책은 아직 사이트에 있으면 담아 둬요
  getAllKept().then(kept => {
    const prog = loadProgress();
    const have = new Set(kept.map(r => r.id));
    const drop = kept.filter(r => !prog[r.id]).map(r => removeKept(r.id));
    const add = Object.keys(prog).filter(id => byId.has(id) && !have.has(id)).map(id => keepBook(byId.get(id)));
    return Promise.all([...drop, ...add]);
  }).then(trips.refresh);

  updateCount();
  draw();
  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 150); });
}

main().catch(err => {
  console.error(err);
  document.getElementById('shelves').textContent = '책장을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.';
});
