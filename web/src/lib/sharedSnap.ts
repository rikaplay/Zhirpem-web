import { onSnapshot, type DocumentReference, type DocumentSnapshot, type Query, type QuerySnapshot, type Unsubscribe } from "firebase/firestore";

/**
 * Общий мультиплексор подписок Firestore: одинаковые запросы (users/{я}, чаты, подписки) используют
 * ОДИН сетевой listener на всех потребителей. Новый подписчик сразу получает последний снимок.
 * После ухода последнего подписчика listener живёт ещё GRACE мс, чтобы переключение экранов не
 * пересоздавало его (и не стоило повторных чтений).
 */
const GRACE = 4000;
interface Entry { cbs: Set<(s: any) => void>; last?: any; has: boolean; off: Unsubscribe; timer?: ReturnType<typeof setTimeout> }
const entries = new Map<string, Entry>();

function subscribe<S>(key: string, start: (next: (s: S) => void, err: () => void) => Unsubscribe, cb: (s: S) => void): Unsubscribe {
  let e = entries.get(key);
  if (!e) {
    const created: Entry = { cbs: new Set(), has: false, off: () => {} };
    created.off = start(
      (s) => { created.last = s; created.has = true; created.cbs.forEach((f) => f(s)); },
      () => { if (entries.get(key) === created) { entries.delete(key); created.off(); } }, // при ошибке следующий подписчик создаст listener заново
    );
    entries.set(key, created); e = created;
  }
  if (e.timer) { clearTimeout(e.timer); e.timer = undefined; }
  e.cbs.add(cb);
  if (e.has) cb(e.last);
  const entry = e;
  return () => {
    entry.cbs.delete(cb);
    if (!entry.cbs.size) entry.timer = setTimeout(() => {
      if (!entry.cbs.size && entries.get(key) === entry) { entries.delete(key); entry.off(); }
    }, GRACE);
  };
}

/** Замена onSnapshot(doc) — третий аргумент (onError) оставлен для совместимости и игнорируется */
export function onDocShared(ref: DocumentReference, cb: (s: DocumentSnapshot) => void, _onError?: () => void): Unsubscribe {
  return subscribe<DocumentSnapshot>("d:" + ref.path, (next, err) => onSnapshot(ref, next, err), cb);
}
/** Замена onSnapshot(query): key должен однозначно описывать запрос (например `chats:${me}`) */
export function onQueryShared(key: string, q: Query, cb: (s: QuerySnapshot) => void, _onError?: () => void): Unsubscribe {
  return subscribe<QuerySnapshot>("q:" + key, (next, err) => onSnapshot(q, next, err), cb);
}
