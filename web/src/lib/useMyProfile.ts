"use client";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { setOnline } from "./presence";
import { db } from "./firebase";
import type { UserDoc } from "./types";

/** Слушатель своего документа users/{me} (ownProfileBag в MainScreen) */
export function useMyProfile(username: string): UserDoc | null {
  const [p, setP] = useState<UserDoc | null>(null);
  useEffect(() => {
    if (!username) return;
    return onSnapshot(doc(db, "users", username), (s) => setP(s.exists() ? (s.data() as UserDoc) : null), () => {});
  }, [username]);
  return p;
}

/** Статус «в сети»: true при видимой вкладке, false при скрытии/закрытии */
export function usePresence(username: string) {
  useEffect(() => {
    if (!username) return;
    const onVis = () => setOnline(username, document.visibilityState === "visible");
    const onHide = () => setOnline(username, false);
    setOnline(username, true);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", onHide); setOnline(username, false); };
  }, [username]);
}
