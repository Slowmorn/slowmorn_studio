// 원문 리더: 책장을 넘기듯 한 쪽씩 보여 주고, 글씨 크기를 바꿀 수 있어요.
// 쪽 나누기는 CSS 다단(column)으로 하고, 한 단 너비만큼 옆으로 밀어서 넘겨요.

import { getKept, keepBook, keepTrans } from './keep.js?v=4';

const FS_KEY = 'slowmorn-library:font';
const PROGRESS_KEY = 'slowmorn-library:progress';   // { 책id: { r: 읽은 비율(0~1), p: 쪽, n: 전체 쪽 } }

// 읽던 위치: 글씨 크기가 바뀌어도 이어지도록 쪽 번호 대신 비율로 저장
export function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {}; }
  catch { return {}; }
}
function saveProgress(all) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(all)); } catch { /* 저장이 안 돼도 읽기는 그대로 */ }
}
// 번역본이 있는 책: 마지막으로 고른 쪽(원문/한국어)을 책마다 기억
const LANG_KEY = 'slowmorn-library:lang';
function loadLangs() {
  try { return JSON.parse(localStorage.getItem(LANG_KEY) || '{}') || {}; }
  catch { return {}; }
}
function saveLang(id, v) {
  const all = loadLangs();
  all[id] = v;
  try { localStorage.setItem(LANG_KEY, JSON.stringify(all)); } catch { /* 저장이 안 돼도 읽기는 그대로 */ }
}
const SIZES = [15, 16, 17, 19, 21, 23];
const DEFAULT_SIZE = 2;
const GAP = 48;
// 창밖 풍경: 열 때마다 무작위로, 직전과는 다른 것
const SCENES = ['night', 'day', 'dusk'];
let lastScene = null;
function pickScene() {
  const pool = SCENES.filter(s => s !== lastScene);
  lastScene = pool[Math.floor(Math.random() * pool.length)];
  return lastScene;
}

function loadSize() {
  try {
    const v = parseInt(localStorage.getItem(FS_KEY), 10);
    return Number.isInteger(v) && v >= 0 && v < SIZES.length ? v : DEFAULT_SIZE;
  } catch { return DEFAULT_SIZE; }
}
function saveSize(i) {
  try { localStorage.setItem(FS_KEY, String(i)); } catch { /* 저장이 안 돼도 읽기는 그대로 */ }
}

export function setupReader(onProgress = () => {}) {
  const dlg = document.getElementById('reader');
  const $ = id => document.getElementById(id);
  const viewport = $('rd-viewport');
  const flow = $('rd-flow');
  const pageLabel = $('rd-page');
  const smaller = $('rd-smaller');
  const bigger = $('rd-bigger');

  let size = loadSize();
  let current = null;
  let page = 0;
  let pages = 1;
  let step = 0;
  const cache = new Map();

  function applySize() {
    flow.style.setProperty('--rd-fs', `${SIZES[size]}px`);
    smaller.disabled = size === 0;
    bigger.disabled = size === SIZES.length - 1;
  }

  function measure() {
    // 소수점 너비(예: 277.5px) 그대로: 반올림하면 쪽마다 조금씩 밀려 뒤쪽에서 글이 잘려 보여요 (열리는 동안 크기 애니메이션의 영향도 받지 않게)
    const w = parseFloat(getComputedStyle(viewport).width) || viewport.clientWidth;
    step = w + GAP;
    flow.style.columnWidth = `${w}px`;
    flow.style.columnGap = `${GAP}px`;
    const end = flow.querySelector('.rd-end');
    const prevTransform = flow.style.transform;
    flow.style.transition = 'none';
    flow.style.transform = 'none';
    const fr = flow.getBoundingClientRect();
    const scale = fr.width / (parseFloat(getComputedStyle(flow).width) || fr.width) || 1;   // 열리는 애니메이션 중이면 화면 크기를 되돌려 계산
    const left = (end.getBoundingClientRect().left - fr.left) / scale;
    flow.style.transform = prevTransform;
    void flow.offsetWidth;
    flow.style.transition = '';
    pages = Math.max(1, Math.floor((left + 1) / step) + 1);
  }

  function show(animate = true) {
    page = Math.max(0, Math.min(pages - 1, page));
    if (!animate) flow.style.transition = 'none';
    flow.style.transform = `translateX(${-page * step}px)`;
    if (!animate) { void flow.offsetWidth; flow.style.transition = ''; }
    pageLabel.textContent = `${page + 1} / ${pages}`;
    if (current) {
      const all = loadProgress();
      all[current] = { r: pages > 1 ? page / (pages - 1) : 0, p: page + 1, n: pages };
      saveProgress(all);
      onProgress(current, all[current]);
    }
  }

  function repaginate() {
    const ratio = pages > 1 ? page / (pages - 1) : 0;
    measure();
    page = Math.round(ratio * (pages - 1));
    show(false);
  }

  function go(d) {
    const p = page + d;
    if (p < 0 || p >= pages) return;
    page = p;
    show();
  }

  smaller.addEventListener('click', () => { if (size > 0) { size--; saveSize(size); applySize(); repaginate(); } });
  bigger.addEventListener('click', () => { if (size < SIZES.length - 1) { size++; saveSize(size); applySize(); repaginate(); } });

  // 쪽의 왼쪽/오른쪽을 눌러도 넘어가요
  viewport.addEventListener('click', e => {
    if (window.getSelection().toString()) return;
    const r = viewport.getBoundingClientRect();
    const x = e.clientX - r.left;
    if (x < r.width * 0.4) go(-1);
    else if (x > r.width * 0.6) go(1);
  });

  // 밀어서 넘기기
  let sx = null, sy = null;
  viewport.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  viewport.addEventListener('pointerup', e => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      e.preventDefault();
      go(dx < 0 ? 1 : -1);
    }
  });

  dlg.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
  });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  let rt;
  addEventListener('resize', () => {
    if (!dlg.open) return;
    clearTimeout(rt);
    rt = setTimeout(repaginate, 120);
  });

  function fill(book, data) {
    flow.replaceChildren();
    for (const sec of data.sections) {
      if (sec.h) {
        const h = document.createElement('h3');
        h.textContent = sec.h;
        flow.appendChild(h);
      }
      for (const t of sec.p) {
        const p = document.createElement('p');
        p.textContent = t;
        flow.appendChild(p);
      }
    }
    if (data.trans) {   // 번역본: 맨 앞에 번역자·출처·라이선스
      const src = document.createElement('p');
      src.className = 'rd-src';
      src.textContent = `한국어 번역 · ${data.trans.by} · ${data.trans.source} · ${data.trans.license}`;
      flow.prepend(src);
    }
    const end = document.createElement('p');
    end.className = 'rd-end';
    end.textContent = '— 끝 —';
    flow.appendChild(end);
    $('rd-title').textContent = book.title;
    $('rd-kicker').textContent = data.trans
      ? `${book.author} · 한국어 번역`
      : `${book.author} · 원문${data.lang !== 'ko' ? ` (${data.lang === 'de' ? 'Deutsch' : 'English'})` : ''}`;
    flow.lang = data.lang || 'ko';
  }

  // 원문 또는 번역본 받아 오기: 이 기기에 보관한 것 → 사이트
  async function load(book, v) {
    const key = v === 'ko' ? `${book.id}-ko` : book.id;
    if (cache.has(key)) return cache.get(key);
    const kept = await getKept(book.id);
    let data = v === 'ko' ? kept?.trans : kept?.text;
    if (!data) {
      data = await fetch(`assets/texts/${key}.json`).then(r => {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
    }
    if (v === 'ko') data = { ...data, trans: book.trans || data.trans || { by: '', source: '', license: '' } };
    cache.set(key, data);
    return data;
  }

  const langBox = $('rd-lang');
  let openBook = null;
  async function showVersion(book, v, keepPlace) {
    let data;
    try { data = await load(book, v); }
    catch {
      if (v === 'ko') return showVersion(book, 'orig', keepPlace);   // 번역본을 못 받으면 원문으로
      alert('원문을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      return false;
    }
    if (v === 'ko') keepBook(book).then(() => keepTrans(book.id, data));
    else keepBook(book, data);   // 읽기 시작한 책만 이 기기에 보관
    for (const b of langBox.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
    const r = keepPlace && pages > 1 ? page / (pages - 1) : null;
    current = null;
    fill(book, data);
    applySize();
    if (!dlg.open) {
      dlg.dataset.scene = pickScene();
      dlg.showModal();
    }
    measure();
    const saved = loadProgress()[book.id];
    const ratio = r ?? saved?.r ?? 0;
    page = Math.round(ratio * (pages - 1));
    current = book.id;
    show(false);
    return true;
  }

  langBox.addEventListener('click', e => {
    const b = e.target.closest('button[data-v]');
    if (!b || !openBook || b.getAttribute('aria-pressed') === 'true') return;
    saveLang(openBook.id, b.dataset.v);
    showVersion(openBook, b.dataset.v, true);
  });

  // 읽기 시작/이어 읽기: 저장된 위치가 있으면 그 쪽부터
  return async function open(book) {
    openBook = book;
    langBox.hidden = !book.trans;
    const v = book.trans && loadLangs()[book.id] === 'ko' ? 'ko' : 'orig';
    if (await showVersion(book, v, false)) viewport.focus({ preventScroll: true });
  };
}
