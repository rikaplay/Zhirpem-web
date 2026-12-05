import { collection, doc, getDocs, query, where, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { putUserAvatar } from "./useUserAvatar";

/** Порт AvatarSync.onAvatarChanged: кэш, сессия и аватарка во всех старых постах автора (пакеты по 400) */
export async function onAvatarChanged(username: string, newUrl: string) {
  const u = username.replace(/@/g, "").trim();
  if (!u) return;
  putUserAvatar(u, newUrl);
  localStorage.setItem(`avatar_sync:${u}`, newUrl);
  if (JSON.parse(localStorage.getItem("user_session") || "{}").username === u) localStorage.setItem("my_avatar_url", newUrl);
  try {
    const s = await getDocs(query(collection(db, "zhirpem_posts"), where("handle", "==", `@${u}`)));
    for (let i = 0; i < s.docs.length; i += 400) {
      const b = writeBatch(db);
      s.docs.slice(i, i + 400).forEach((d) => b.update(doc(db, "zhirpem_posts", d.id), { authorAvatarUrl: newUrl }));
      await b.commit();
    }
  } catch (e) { console.error("AvatarSync", e); }
}
/** Разовая синхронизация при входе (syncOnce) */
export function syncAvatarOnce(username: string, url?: string | null) {
  if (!username || !url || localStorage.getItem(`avatar_sync:${username}`) === url) return;
  void onAvatarChanged(username, url);
}
