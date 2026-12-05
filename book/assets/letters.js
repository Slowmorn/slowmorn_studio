// 패턴 카드 줄: 이번 주 책 스무 권이 두 가지 색의 큼직한 무늬 카드가 되어 옆으로 살짝 겹쳐 놓여 있어요.
// 넘기면 한 장씩 옆으로 밀리고, 가운데 카드만 위로 올라와 맨 앞에 보여요.
// 카드 위에는 큰 나라 이름, 왼쪽 아래 작은 줄(글 종류 · 언어)과 책 속 구절. 표지 그림과 제목은 쓰지 않아요.
// 무늬는 그림 파일 없이 CSS로 그려요. 평면 변형(이동·크기·기울기)만 써서 아이폰 사파리에서도 가볍게 그려져요.

const SHOW = 3.5;                      // 가운데 양옆으로 그리는 카드 수
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// 카드 디자인: 무늬(pat) + 바탕 두 색(p1, p2) + 무늬 속 작은 색(p3) + 큰 글자 색(word) + 작은 글자 색(ink)
// r = 가로/세로 비율 (기본 1), lay = 큰 글자 자리 (기본 위 / bottom: 아래 / side: 오른쪽 세로)
// tw = 구절 칸의 오른쪽 여백 % (무늬가 오른쪽에 있으면 넓게)
export const KINDS = {
  bands: { pat: 'bands', p1: '#f05a28', p2: '#f47ea6', word: '#56c2e6', ink: '#3b1d4a' },
  sun: { pat: 'circle', p1: '#f4e9cc', p2: '#f7dd55', p3: '#f4e9cc', word: '#2aa6d6', ink: '#2b2a3a', r: 0.8 },
  cocoa: { pat: 'checker', p1: '#7a3c1c', p2: '#a8693c', word: '#4cc1e8', ink: '#fbe9d6' },
  sea: { pat: 'rows', p1: '#2f55d4', p2: '#8db6f3', word: '#f7dd55', ink: '#0f1f5c', r: 1.25 },
  leaf: { pat: 'arch', p1: '#1f7a4d', p2: '#a6dcbb', word: '#f6a3c3', ink: '#0d3b24', r: 0.8 },
  cherry: { pat: 'split', p1: '#d93a2b', p2: '#f6e6d2', word: '#1f2f6b', ink: '#fbe9e4', lay: 'bottom' },
  plum: { pat: 'rings', p1: '#7d5cc6', p2: '#bba6e6', word: '#f7dd55', ink: '#241446', r: 1.25 },
  sand: { pat: 'band', p1: '#ead9b2', p2: '#1d8a8a', word: '#f3c64e', ink: '#123d3d' },
  rose: { pat: 'diag', p1: '#f6c9d6', p2: '#ef8fae', word: '#c2272d', ink: '#4a1325', lay: 'side', r: 0.8 },
  mint: { pat: 'frame', p1: '#c9ecd9', p2: '#2f9e6a', word: '#2f55d4', ink: '#123d2a' },
  window: { pat: 'grid', p1: '#f3eee2', p2: '#3c6fd8', word: '#3c6fd8', ink: '#1b2a55', r: 1.25 },
  corner: { pat: 'corner', p1: '#f7c843', p2: '#f29a2e', word: '#2b3f9e', ink: '#4a1d0b' },
  dome: { pat: 'dome', p1: '#f7d3dc', p2: '#e2483b', word: '#fff3e6', ink: '#5a1a22', r: 0.8 },
  duo: { pat: 'halves', p1: '#9cb58a', p2: '#d9653b', word: '#fff6e8', ink: '#1f2a17', lay: 'bottom', r: 1.25 },
  plaid: { pat: 'plaid', p1: '#fbf3e4', p2: 'rgba(214, 52, 52, .32)', word: '#2c7a4b', ink: '#3a1616' },
  pill: { pat: 'pill', p1: '#c9b8ec', p2: '#f28a3b', word: '#3b2577', ink: '#2a1a55', tw: 50, r: 0.8 },
  diamond: { pat: 'diamond', p1: '#17807c', p2: '#f7d64a', word: '#f7d64a', ink: '#e9fbf7', tw: 48 },
  moon: { pat: 'moon', p1: '#1f2f6b', p2: '#f4e9cc', word: '#f7d64a', ink: '#e9ecfb', tw: 48, r: 1.25 },
  awning: { pat: 'awning', p1: '#fdf1dc', p2: '#2a9ad6', word: '#fdf1dc', ink: '#173b55' },
  stamp: { pat: 'block', p1: '#ef7d57', p2: '#2b2350', word: '#ffd9c7', ink: '#2b2350', lay: 'side', r: 0.8 },
};

// 나라 → 큰 글자 (영문)
const WORD = { 한국: 'KOREA', 영국: 'ENGLAND', 미국: 'AMERICA', 러시아: 'RUSSIA', '체코·독일어': 'PRAHA', 독일: 'GERMANY', 프랑스: 'FRANCE', 중국: 'CHINA', 일본: 'JAPAN', 노르웨이: 'NORWAY' };

const LANG = { ko: '한국어', en: 'English', de: 'Deutsch' };

export function envelope(book, look, no, kind, tilt) {
  const k = KINDS[kind];
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `lt pat-${k.pat}${k.lay ? ` lay-${k.lay}` : ''}`;
  for (const v of ['p1', 'p2', 'p3', 'word', 'ink']) if (k[v]) b.style.setProperty(`--${v}`, k[v]);
  const r = k.r || 1;
  b.style.setProperty('--rw', Math.sqrt(r).toFixed(4));
  b.style.setProperty('--rh', (1 / Math.sqrt(r)).toFixed(4));
  if (k.tw) b.style.setProperty('--tw', `${k.tw}%`);
  b.dataset.id = book.id;
  b._book = book;
  b._look = look;
  b._shelfNo = no;
  b._tilt = tilt;
  b.innerHTML = `
    <span class="lt-word"></span>
    <span class="lt-text"><span class="lt-meta"></span><span class="lt-q"></span></span>
    <span class="lt-lang"></span>
    <span class="lt-mark" aria-hidden="true"></span>
    <span class="lt-shade" aria-hidden="true"></span>`;
  const code = book.orig?.lang || 'ko';
  b.querySelector('.lt-word').textContent = WORD[book.country] || 'KOREA';
  b.querySelector('.lt-meta').textContent = book.form || '';   // 글 종류만 (연도는 탑승권에서)
  b.querySelector('.lt-q').textContent = book.quote || book.line || '';
  b.querySelector('.lt-lang').textContent = (LANG[code] || code) + (book.trans && code !== 'ko' ? ' · 한국어' : '');   // 번역본이 있으면 두 언어 모두
  return b;
}

// 꺼내 본 카드에는 작은 체크 스티커가 붙어요
export function setStamped(b, on) {
  b.classList.toggle('is-read', on);
  b.setAttribute('aria-label', on ? `${b._book.title} · 꺼내 본 책` : `카드 글귀: ${b._book.quote || b._book.hint || b._book.line}`);
}

export function setupLetters(row, cards, { start = 0, onIndex = () => {} } = {}) {
  const stage = row.querySelector('.letters-stage');
  const n = cards.length;
  let pos = start;            // 지금 보이는 위치 (카드 번호, 소수)
  let index = start;          // 가야 할 카드
  let anim = 0;
  let xs = new Float64Array(n);   // 줄 위에서 카드마다 가운데 자리 (비율이 달라서 폭도 제각각)
  let unit = 150;                 // 끌기 한 칸 거리
  const ws = new Float64Array(n), hs = new Float64Array(n);   // 크기는 미리 재 두고 매 프레임 다시 재지 않아요

  const measure = () => {
    let x = 0;
    cards.forEach((c, i) => { ws[i] = c.offsetWidth; hs[i] = c.offsetHeight; });
    for (let i = 0; i < n; i++) {
      if (i) x += (ws[i - 1] + ws[i]) / 2 * 0.58;   // 옆 카드과 40%쯤 겹치게
      xs[i] = x;
    }
    unit = n > 1 ? xs[n - 1] / (n - 1) : 150;
  };
  // 소수 위치 → 줄 위 좌표 (사이는 이어서)
  const xAt = p => {
    const a = clamp(Math.floor(p), 0, n - 1), b = clamp(a + 1, 0, n - 1);
    const t = p - Math.floor(p);
    if (p < 0) return xs[0] + p * unit;
    if (p > n - 1) return xs[n - 1] + (p - n + 1) * unit;
    return xs[a] + (xs[b] - xs[a]) * t;
  };

  const last = new Array(n).fill(null);
  function apply() {
    const X = xAt(pos);
    for (let i = 0; i < n; i++) {
      const b = cards[i];
      const d = i - pos;
      if (Math.abs(d) > SHOW) {
        if (last[i] !== 'off') { last[i] = 'off'; b.style.visibility = 'hidden'; }
        continue;
      }
      // 가운데로 올수록(f→1) 위로 올라오고, 커지고, 반듯해져요
      const k = clamp(1 - Math.abs(d), 0, 1);
      const f = k * k * (3 - 2 * k);
      const W = ws[i], H = hs[i];
      const x = xs[i] - X + Math.sign(d) * (1 - f) * W * 0.1 * Math.min(1, Math.abs(d));
      const y = -f * H * 0.12 + (1 - f) * H * 0.04;
      const s = 0.88 + 0.12 * f;
      const r = b._tilt * (1 - f);
      const key = `${x.toFixed(1)}|${y.toFixed(1)}|${s.toFixed(3)}|${r.toFixed(2)}`;
      if (last[i] === key) continue;
      if (last[i] === 'off' || last[i] === null) b.style.visibility = '';
      last[i] = key;
      b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(3)})`;
      b.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      b.style.setProperty('--dim', (1 - f).toFixed(2));
    }
  }

  function tick() {
    const d = index - pos;
    pos += d * 0.13;
    if (Math.abs(d) < 0.002) { pos = index; apply(); anim = 0; return; }
    apply();
    anim = requestAnimationFrame(tick);
  }
  const run = () => {
    if (reduceMotion()) { cancelAnimationFrame(anim); anim = 0; pos = index; apply(); return; }
    if (!anim) anim = requestAnimationFrame(tick);
  };

  let focus = null;
  const setFocus = () => {
    const f = cards[index];
    if (f === focus) return;
    focus?.classList.remove('is-focus');
    f?.classList.add('is-focus');
    focus = f;
  };
  const goTo = i => {
    index = clamp(Math.round(i), 0, n - 1);
    onIndex(index);
    setFocus();
    run();
  };
  const step = dir => goTo(index + dir);

  // 손가락·마우스로 끌기: 끄는 동안 카드들이 따라오고, 놓으면 방향대로 한 장
  let gx = null, gy = 0, gPos = 0, gLast = 0, gT = 0, gV = 0, axis = null, dragged = false;
  const down = (x, y) => { gx = x; gy = y; gPos = pos; gLast = x; gT = performance.now(); gV = 0; axis = null; dragged = false; };
  const move = (x, y, e) => {
    if (gx == null) return;
    const dx = x - gx, dy = y - gy;
    if (!axis) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (axis !== 'x') return;
    if (e?.cancelable) e.preventDefault();
    dragged = true;
    row.classList.add('dragging');
    cancelAnimationFrame(anim); anim = 0;
    pos = clamp(gPos - dx / unit, -0.4, n - 0.6);
    apply();
    const now = performance.now();
    gV = (x - gLast) / Math.max(1, now - gT);
    gLast = x; gT = now;
  };
  const up = x => {
    if (gx == null) return;
    const dx = x - gx, wasX = axis === 'x';
    gx = null;
    row.classList.remove('dragging');
    if (!wasX) return;
    const moved = Math.round(gPos - dx / unit);
    const flick = Math.abs(gV) > 0.25;
    if (moved !== Math.round(gPos)) goTo(moved);   // 여러 통 끌었으면 놓은 자리로
    else if (dx < -16 || (flick && gV < 0)) step(1);
    else if (dx > 16 || (flick && gV > 0)) step(-1);
    else goTo(index);
  };
  stage.addEventListener('touchstart', e => { const t = e.touches[0]; down(t.clientX, t.clientY); }, { passive: true });
  stage.addEventListener('touchmove', e => { const t = e.touches[0]; move(t.clientX, t.clientY, e); }, { passive: false });
  stage.addEventListener('touchend', e => up(e.changedTouches[0].clientX), { passive: true });
  stage.addEventListener('touchcancel', () => { if (gx != null) { gx = null; goTo(index); } }, { passive: true });

  let mouse = false;
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    mouse = true; down(e.clientX, e.clientY);
  });
  addEventListener('pointermove', e => { if (mouse) move(e.clientX, e.clientY, null); });
  addEventListener('pointerup', e => { if (mouse) { mouse = false; up(e.clientX); } });
  stage.addEventListener('click', e => {
    if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; }
  }, true);

  // 휠·트랙패드: 한 번의 동작에 한 장
  let wAcc = 0, wLock = false, wLockT = 0;
  const holdWheel = () => { clearTimeout(wLockT); wLockT = setTimeout(() => { wLock = false; wAcc = 0; }, 160); };
  stage.addEventListener('wheel', e => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d) return;
    e.preventDefault();
    if (wLock) { holdWheel(); return; }
    wAcc += d;
    if (Math.abs(wAcc) > 8) { step(wAcc > 0 ? 1 : -1); wLock = true; wAcc = 0; holdWheel(); }
  }, { passive: false });

  row.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); cards[index].focus({ preventScroll: true }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); cards[index].focus({ preventScroll: true }); }
  });

  measure();
  goTo(start);
  pos = index; apply();

  return {
    step,
    goTo,
    isFocus: b => b === focus,
    centerOn: b => goTo(cards.indexOf(b)),
    refresh() { measure(); last.fill(null); apply(); },
    get index() { return index; },
  };
}
