"use client";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";

// Порт UserAvatars: кэш аватарок по нику (один запрос на пользователя за сессию)
const cache = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();
export function useUserAvatar(username: string): string | null {
  const u = username.replace(/@/g, "").trim();
  const [url, setUrl] = useState<string | null>(cache.get(u) ?? null);
  useEffect(() => {
    if (!u) return;
    if (cache.has(u)) { setUrl(cache.get(u) ?? null); return; }
    const p: Promise<string | null> = pending.get(u) ?? getDoc(doc(db, "users", u)).then((d) => (d.data()?.avatarUrl as string) ?? null).catch(() => null);
    pending.set(u, p);
    let alive = true;
    p.then((v) => { cache.set(u, v); if (alive) setUrl(v); });
    return () => { alive = false; };
  }, [u]);
  return url;
}
export const putUserAvatar = (u: string, url: string | null) => cache.set(u.replace(/@/g, "").trim(), url);
