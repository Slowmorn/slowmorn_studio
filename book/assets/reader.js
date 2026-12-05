// 원문 리더: 책장을 넘기듯 한 쪽씩 보여 주고, 글씨 크기를 바꿀 수 있어요.
// 쪽 나누기는 CSS 다단(column)으로 하고, 한 단 너비만큼 옆으로 밀어서 넘겨요.
// 긴 책은 장 경계에서 2~3만 자쯤씩 덩어리로 나눠, 화면에는 지금 읽는 덩어리만 그려요
// (책 전체를 한 띠로 그리면 수백 쪽짜리 띠를 밀 때마다 다시 그리느라 넘기기가 몇 초씩 걸려요).
// 쪽수는 처음 열 때 보이지 않는 곳에서 덩어리마다 한 번씩 재서 정확히 맞추고, 크기별로 저장해 둬요.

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
// 덩어리마다 잰 쪽수: { "책키|너비|높이|글씨": [쪽수, …] } (최근 것만 몇 개)
const PAGES_KEY = 'slowmorn-library:pages';
function loadPageCache() {
  try { return JSON.parse(localStorage.getItem(PAGES_KEY) || '{}') || {}; }
  catch { return {}; }
}
function savePageCache(key, counts) {
  const all = loadPageCache();
  delete all[key];
  all[key] = counts;
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - 24))) delete all[k];
  try { localStorage.setItem(PAGES_KEY, JSON.stringify(all)); } catch { /* 저장이 안 되면 다음에 다시 재요 */ }
}

// 책을 덩어리로: 장(section)이 끝날 때 CHUNK 자를 넘었으면 끊고, 한 장이 너무 길면 문단 사이에서 끊어요
const CHUNK = 28000;
// 일제강점기 검열로 지워진 자리: 편집본은 "……(원문 80여 자 탈락)……"처럼 적어 둬요.
// 오타처럼 보이지 않게 회색 작은 글씨로 바꾸고, 책 첫머리에 안내를 붙여요.
const CUT_RE = /…*\(원문\s*([^()]*?)\s*(?:탈락|삭제)\)…*/g;
function cutLabel(amount) {
  const a = amount.replace(/여\s*자$/, '자').replace(/^(\d+)자$/, '약 $1자');
  return a ? `검열로 지워진 부분 · ${a}` : '검열로 지워진 부분';
}
const hasCut = t => { CUT_RE.lastIndex = 0; return CUT_RE.test(t); };

function chunksOf(data) {
  const out = [];
  let cur = [], n = 0;
  const cut = () => { if (cur.length) { out.push(cur); cur = []; n = 0; } };
  if (data.trans) {   // 번역본: 맨 앞에 번역자·출처·라이선스
    cur.push({ cls: 'rd-src', t: `한국어 번역 · ${data.trans.by} · ${data.trans.source} · ${data.trans.license}` });
  } else if (data.via) {   // 원문 대신 외국어 번역본만 실은 책 (예: 베르테르 영어판)
    cur.push({ cls: 'rd-src', t: data.via.note });
  }
  if (data.sections.some(sec => sec.p.some(hasCut))) {
    cur.push({ cls: 'rd-src', t: '일제강점기 검열로 지워져 전해지지 않는 부분은 회색으로 표시했어요.' });
  }
  for (const sec of data.sections) {
    if (n >= CHUNK) cut();
    if (sec.h) cur.push({ h: true, t: sec.h });
    for (const t of sec.p) {
      if (n >= CHUNK * 1.4) cut();   // 아주 긴 장은 중간에서도
      cur.push(hasCut(t) ? { t, cut: true } : { t });
      n += t.length;
    }
  }
  cur.push({ cls: 'rd-end', t: '— 끝 —' });
  cut();
  return out;
}
function nodesOf(chunk) {
  return chunk.map(x => {
    const el = document.createElement(x.h ? 'h3' : 'p');
    if (x.cls) el.className = x.cls;
    if (!x.cut) { el.textContent = x.t; return el; }
    const whole = x.t.replace(CUT_RE, '').trim() === '';
    if (whole) {   // 문단 전체가 지워진 자리
      el.className = 'rd-cut';
      CUT_RE.lastIndex = 0;
      el.textContent = `— ${cutLabel(CUT_RE.exec(x.t)[1])} —`;
      return el;
    }
    let last = 0;   // 문장 가운데 지워진 자리
    for (const m of x.t.matchAll(CUT_RE)) {
      el.append(x.t.slice(last, m.index));
      const s = document.createElement('span');
      s.className = 'rd-cut-in';
      s.textContent = `〔${cutLabel(m[1])}〕`;
      el.append(s);
      last = m.index + m[0].length;
    }
    el.append(x.t.slice(last));
    return el;
  });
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
  let page = 0;          // 책 전체에서 몇 번째 쪽 (0부터)
  let pages = 1;         // 책 전체 쪽수
  let step = 0;
  const cache = new Map();
  let chunks = [];       // 덩어리들
  let counts = [1];      // 덩어리마다 쪽수
  let starts = [0];      // 덩어리마다 첫 쪽 번호
  let shown = -1;        // 지금 화면에 그린 덩어리
  let bookKey = '';

  // 쪽수 재는 곳: 화면에 안 보이게, 리더 글과 같은 크기·글꼴로
  const ruler = document.createElement('div');
  ruler.className = 'rd-flow';
  ruler.setAttribute('aria-hidden', 'true');
  ruler.style.cssText = 'position:absolute;inset:0;visibility:hidden;pointer-events:none;transition:none;';
  viewport.appendChild(ruler);

  function applySize() {
    flow.style.setProperty('--rd-fs', `${SIZES[size]}px`);
    ruler.style.setProperty('--rd-fs', `${SIZES[size]}px`);
    smaller.disabled = size === 0;
    bigger.disabled = size === SIZES.length - 1;
  }

  // 덩어리 하나가 몇 쪽인지: 맨 끝에 붙인 표시가 몇 번째 단에 놓이는지로 셈
  function countPages(el, w, scale) {
    const mark = document.createElement('span');
    el.appendChild(mark);
    const left = (mark.getBoundingClientRect().left - el.getBoundingClientRect().left) / scale;
    mark.remove();
    return Math.max(1, Math.floor((left + 1) / step) + 1);
  }

  function measure() {
    // 소수점 너비(예: 277.5px) 그대로: 반올림하면 쪽마다 조금씩 밀려 뒤쪽에서 글이 잘려 보여요 (열리는 동안 크기 애니메이션의 영향도 받지 않게)
    const w = parseFloat(getComputedStyle(viewport).width) || viewport.clientWidth;
    const h = parseFloat(getComputedStyle(viewport).height) || viewport.clientHeight;
    step = w + GAP;
    for (const el of [flow, ruler]) {
      el.style.columnWidth = `${w}px`;
      el.style.columnGap = `${GAP}px`;
    }
    const key = `2|${bookKey}|${w.toFixed(1)}|${h.toFixed(1)}|${SIZES[size]}`;
    const saved = loadPageCache()[key];
    if (Array.isArray(saved) && saved.length === chunks.length) {
      counts = saved;
    } else {
      const rr = ruler.getBoundingClientRect();
      const scale = rr.width / (parseFloat(getComputedStyle(ruler).width) || rr.width) || 1;   // 열리는 애니메이션 중이면 화면 크기를 되돌려 계산
      ruler.lang = flow.lang;
      counts = chunks.map(c => {
        ruler.replaceChildren(...nodesOf(c));
        return countPages(ruler, w, scale);
      });
      ruler.replaceChildren();
      savePageCache(key, counts);
    }
    starts = [];
    let n = 0;
    for (const c of counts) { starts.push(n); n += c; }
    pages = Math.max(1, n);
    shown = -1;   // 크기가 바뀌었으니 다시 그려요
  }

  // 책 전체 쪽 번호 → 몇 번째 덩어리의 몇 쪽
  function locate(g) {
    let c = 0;
    while (c < counts.length - 1 && g >= starts[c + 1]) c++;
    return [c, g - starts[c]];
  }

  function show(animate = true) {
    page = Math.max(0, Math.min(pages - 1, page));
    const [c, local] = locate(page);
    if (c !== shown) {   // 다른 덩어리로 넘어가면 그 덩어리를 그려서 바로 그 쪽을 보여 줘요
      flow.replaceChildren(...nodesOf(chunks[c]));
      shown = c;
      animate = false;
    }
    if (!animate) flow.style.transition = 'none';
    flow.style.transform = `translateX(${-local * step}px)`;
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
  // 배경(창·객실)을 탭하면 책이 오른쪽으로 비켜서 창밖을 보여 주고, 아무 데나 다시 탭하면 돌아와요
  dlg.addEventListener('click', e => {
    if (e.target.closest('.rd-bar')) return;
    if (dlg.classList.contains('is-peek')) {
      e.stopPropagation();
      dlg.classList.remove('is-peek');
      return;
    }
    if (!e.target.closest('.rd-paper')) dlg.classList.add('is-peek');
  }, true);

  let rt;
  addEventListener('resize', () => {
    if (!dlg.open) return;
    clearTimeout(rt);
    rt = setTimeout(repaginate, 120);
  });

  function fill(book, data, key) {
    chunks = chunksOf(data);
    bookKey = key;
    shown = -1;
    flow.replaceChildren();
    $('rd-title').textContent = book.title;
    $('rd-kicker').textContent = data.trans
      ? `${book.author} · 한국어 번역`
      : data.via ? `${book.author} · ${data.via.label}`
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
    fill(book, data, `${v === 'ko' ? `${book.id}-ko` : book.id}:${data.chars || ''}`);
    applySize();
    if (!dlg.open) {
      dlg.dataset.scene = pickScene();
      dlg.classList.remove('is-peek');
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
