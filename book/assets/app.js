// 슬로우모언 도서관 · 패턴 카드 줄
// 모바일 우선: 이번 책장의 책 20권이 두 색 무늬 카드로 옆으로 살짝 겹쳐 놓여 있고, 넘기면 한 장씩 밀려요.
// 카드에는 큰 나라 이름, 글 종류, 언어, 책 속 구절만. 제목과 표지 그림은 쓰지 않아요.
// 하루에 꺼내 볼 수 있는 책은 3권. 가운데 카드를 누르면 탑승권이 열려요.

import { setupReader, loadProgress } from './reader.js?v=20261207b';
import { keepBook, getAllKept, removeKept } from './keep.js?v=4';
import { envelope, setStamped, setupLetters, KINDS } from './letters.js?v=9';

const SEED = 20261129;
const DATA_V = '20261207b';   // 책 목록이 바뀌면 함께 올려서 캐시를 새로 받게
const STORE_KEY = 'slowmorn-library:read';
const TODAY_KEY = 'slowmorn-library:today';
const WEEKLY = 20;   // 한 책장에 놓이는 카드(책)
const DAILY = 3;     // 하루에 꺼내 볼 수 있는 책

// 단색 팔레트 [우표 색, 글자 색]
const PALETTE = [
  ['#f28cc0', '#7c2350'], ['#c7698d', '#f7dbe6'], ['#e8213f', '#fbe3e6'],
  ['#22304f', '#c9d3ea'], ['#2b4ea2', '#dfe6fb'], ['#d2d1cc', '#3b3a36'],
  ['#f2a22b', '#5a3505'], ['#2b1b17', '#e8d5c4'], ['#ea5a2c', '#fde3d8'],
  ['#2e6a45', '#dcefe2'], ['#9fc4ec', '#1d3f68'], ['#3b3b3b', '#e7e7e7'],
  ['#7a4a8c', '#efe0f6'], ['#e9d3a6', '#5b4320'], ['#1c6f73', '#d7f0f0'],
  ['#f4f1ea', '#3a3833'],
];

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

// ───── 이번 책장 / 오늘 꺼낸 책 ─────

const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 책장은 2주마다 바뀌어요: 기준 월요일(2026-11-30)부터 14일씩. 이번 책장이 시작한 월요일(0시)
const SHELF_DAYS = 14;
const SHELF_EPOCH = new Date(2026, 10, 30);
function weekStart(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((d - SHELF_EPOCH) / 86400000);
  d.setTime(SHELF_EPOCH.getTime());
  d.setDate(d.getDate() + Math.floor(days / SHELF_DAYS) * SHELF_DAYS);
  return d;
}

// 이번 책장: weeks.json(편집 페이지에서 고른 목록)에 이번 책장이 있으면 그대로,
// 없으면 원문이 있는 책 중에서 날짜로 섞은 20권 (같은 책장 기간에는 누구나 같은 책장)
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
  const sun = new Date(mon); sun.setDate(mon.getDate() + SHELF_DAYS - 1);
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

// 카드마다 종류 · 놓인 기울기 (책장마다 새로, 같은 책장에는 누구나 같게)
// 카드 종류는 섞어서 돌아가며 써서, 이웃한 카드끼리 겹치지 않게
function looksFor(books) {
  const rng = mulberry32(SEED + Math.round(weekStart().getTime() / 86400000));
  const kinds = shuffle(rng, Object.keys(KINDS));
  return new Map(books.map((b, i) => {
    const [c, a] = pick(rng, PALETTE);
    return [b.id, { c, a, kind: kinds[i % kinds.length], tilt: (rng() * 2 - 1) * 3.5 }];
  }));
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
    $('ps-lang').textContent = lang === 'ko' ? '한국어' : book.trans ? `${LANG[lang]} · 한국어` : LANG[lang];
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

// 카드 줄 아래 "9 / 20" 표시 (넘기기는 카드를 밀거나 눌러서)
function setupNav(el, books) {
  const count = books.length;
  const label = el.querySelector('#nav-count');
  return {
    setIndex(i) {
      label.textContent = `${clamp(i, 0, count - 1) + 1} / ${count}`;
    },
  };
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

// 화면에 맞춰 카드 크기를 정해요. 비율이 제각각이라 넓이를 맞춰요 (--u = 넓이의 제곱근 / 100)
function postUnit() {
  return clamp(Math.min(window.innerWidth * 0.6, window.innerHeight * 0.3), 190, 320) / 100;
}

// 탭으로 쓸 때는 팝업이 열리며 생기는 파란 포커스 테두리를 숨기고, 키보드로 쓸 때만 보여 줘요
function trackInput() {
  const root = document.documentElement;
  root.classList.add('is-pointer');
  addEventListener('pointerdown', () => root.classList.add('is-pointer'), true);
  addEventListener('keydown', e => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) root.classList.remove('is-pointer');
  }, true);
}

async function main() {
  trackInput();
  const shelvesEl = document.getElementById('shelves');
  const countEl = document.getElementById('count');
  const [books, weeks] = await Promise.all([
    // 올라간 책만 담긴 목록이라 책장마다 바뀌어요: 책장이 바뀌면 새로 받게
    fetch(`assets/books.json?v=${DATA_V}-${dayKey(weekStart())}`).then(r => r.json()),
    // 목록이 바뀌거나 주가 바뀌면 새로 받도록 DATA_V와 이번 책장 시작일을 붙여요. 없거나 깨져도 책장은 날짜로 섞어서 보여 줘요
    fetch(`assets/weeks.json?v=${DATA_V}-${dayKey(weekStart())}`).then(r => (r.ok ? r.json() : null)).then(d => d?.weeks).catch(() => null),
  ]);

  const shown = pickWeek(books, weeks);
  const readSet = loadRead();
  const today = loadToday();
  let openSheet = null;
  const openReader = setupReader(() => { renderTickets(); openSheet?.refresh(); trips.refresh(); });
  const nav = setupNav(document.getElementById('nav'), shown);   // 한 줄이라 책장 순서 = shown 순서
  let letters = null;

  const left = () => Math.max(0, DAILY - today.ids.length);
  const byId = new Map(shown.map(b => [b.id, b]));
  let pulled = null;
  const todayEl = document.getElementById('today');

  // 책 위 공간: 오늘 꺼낸 책 세 장을 작은 탑승권으로 (읽기 시작한 책은 바코드가 뜯겨 있음)
  const lookById = looksFor(shown);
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
          const btn = document.querySelector(`.lt[data-id="${book.id}"]`);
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
    countEl.textContent = `이번 책장 · ${weekLabel()}`;
    renderTickets();
  };

  openSheet = setupSheet(() => {
    if (!pulled) return;
    pulled.classList.remove('is-pulled');
    // 기록은 꺼낼 때 이미 저장했고, 체크 도장은 엽서를 닫고 카드가 돌아올 때 찍어요
    if (!pulled.classList.contains('is-read')) {
      setStamped(pulled, true);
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
    // 꺼내는 순간 읽은 책으로 기록해요: 엽서를 닫지 않고 앱을 나가도 체크가 남게
    if (!readSet.has(id)) { readSet.add(id); saveRead(readSet); }
    pulled = b;
    b.classList.add('is-pulled');
    setTimeout(() => openSheet(b._book, b), reduceMotion() ? 0 : 180);
  };

  shelvesEl.addEventListener('click', e => {
    const b = e.target.closest('.lt');
    if (!b) return;
    // 옆 카드를 누르면 먼저 가운데로 데려오고, 가운데 카드를 누르면 꺼내요
    if (letters && !letters.isFocus(b)) { letters.centerOn(b); return; }
    takeOut(b);
  });

  // 아래 내비게이션: 왼쪽·오른쪽 한 장씩 (꺼내기는 가운데 카드를 눌러서)

  // 카드 줄
  const cards = shown.map((book, i) => {
    const look = lookById.get(book.id);
    const c = envelope(book, look, i, look.kind, look.tilt);
    setStamped(c, readSet.has(book.id));
    return c;
  });
  const size = () => document.documentElement.style.setProperty('--u', `${postUnit().toFixed(3)}px`);
  size();
  shelvesEl.innerHTML = '<div class="letters" role="group" aria-roledescription="패턴 카드 줄" aria-label="이번 책장 카드"><div class="letters-stage"></div></div>';
  const rowEl = shelvesEl.firstElementChild;
  rowEl.querySelector('.letters-stage').append(...cards);
  letters = setupLetters(rowEl, cards, { start: Math.floor(cards.length * 0.4), onIndex: i => nav.setIndex(i) });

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
  let t;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { size(); letters.refresh(); }, 150); });
}

main().catch(err => {
  console.error(err);
  document.getElementById('shelves').textContent = '카드를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.';
});
