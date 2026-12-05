// 읽던 책 보관함: 읽기 시작한 책은 책 정보 · 표지 · 원문을 이 기기(IndexedDB)에 한 부 보관해요.
// (꺼내서 탑승권만 본 책은 보관하지 않아요)
// 사이트에는 지난주·이번 주 책만 올라가 있어서, 책장에서 내려간 뒤에도 그 기기에서는 끝까지 읽을 수 있게.
// 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)에서는 조용히 넘어가고, 사이트에 있는 동안은 그대로 읽혀요.

const DB = 'slowmorn-classics';
const STORE = 'books';
let dbP = null;

function db() {
  if (!dbP) {
    dbP = new Promise((res, rej) => {
      if (!('indexedDB' in self)) { rej(new Error('no idb')); return; }
      const q = indexedDB.open(DB, 1);
      q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'id' });
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    dbP.catch(() => {});
  }
  return dbP;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => res(r?.result);
    t.onerror = t.onabort = () => rej(t.error);
  });
}

export const getKept = id => tx('readonly', s => s.get(id)).catch(() => undefined);
export const getAllKept = () => tx('readonly', s => s.getAll()).then(a => a || []).catch(() => []);
const put = rec => tx('readwrite', s => s.put(rec)).catch(() => {});

export const removeKept = id => tx('readwrite', s => s.delete(id)).catch(() => {});

// 읽기 시작할 때: 정보와 원문(리더가 이미 받아 둔 것)은 바로, 표지는 아직 없으면 받아서 채워요
export async function keepBook(book, text = null, takenAt = Date.now()) {
  const meta = { ...book };
  for (const k of Object.keys(meta)) if (k.startsWith('_')) delete meta[k];
  const old = await getKept(book.id);
  const rec = { id: book.id, takenAt: old?.takenAt || takenAt, ...old, meta };
  if (text && !rec.text) rec.text = text;
  await put(rec);
  if (!old) dispatchEvent(new Event('slowmorn:kept'));   // 새로 담긴 책 → History 목록 새로
  const [cover, got] = await Promise.all([
    rec.cover || fetch(`assets/covers/${book.id}.webp`).then(r => (r.ok ? r.blob() : null)).catch(() => null),
    rec.text || fetch(`assets/texts/${book.id}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  if ((cover && !rec.cover) || (got && !rec.text)) {
    const now = await getKept(book.id);
    await put({ ...now, cover: now?.cover || cover, text: now?.text || got });
  }
}

// 번역본을 열었을 때: 이미 보관된 책이면 번역본도 함께 보관 (원문을 연 적 없으면 정보만 먼저)
export async function keepTrans(id, trans) {
  const old = await getKept(id);
  if (old && !old.trans) await put({ ...old, trans });
}
