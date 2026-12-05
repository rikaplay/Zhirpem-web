"use client";
import { useEffect, useState } from "react";

// Аналог SharedPreferences("user_session")
export interface Session { username: string; name: string; blueBadge: boolean }
const KEY = "user_session";
const listeners = new Set<() => void>();

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(window.localStorage.getItem(KEY) || "null");
    return s && s.is_logged_in && s.username ? { username: s.username, name: s.name || "", blueBadge: !!s.blueBadge } : null;
  } catch { return null; }
}
export function saveSession(s: Session) {
  window.localStorage.setItem(KEY, JSON.stringify({ is_logged_in: true, ...s }));
  listeners.forEach((l) => l());
}
export function clearSession() {
  window.localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}
/** undefined = ещё не прочитано (SSR/гидратация), null = не вошёл */
export function useSession(): Session | null | undefined {
  const [s, setS] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const sync = () => setS(readSession());
    sync();
    listeners.add(sync);
    return () => void listeners.delete(sync);
  }, []);
  return s;
}
