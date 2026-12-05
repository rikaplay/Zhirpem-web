"use client";
import { useEffect, useState } from "react";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { onDisconnect, onValue, ref, serverTimestamp as rtServerTs, set } from "firebase/database";
import { db, rtdb } from "./firebase";

/** Порт updateOnlineStatus: Firestore isOnline + RTDB status/{user} с onDisconnect */
export function setOnline(username: string, online: boolean) {
  if (!username) return;
  updateDoc(doc(db, "users", username), { isOnline: online }).catch(() => {});
  if (!rtdb) return;
  const r = ref(rtdb, `status/${username}`);
  if (online) {
    set(r, { state: "online", last_changed: rtServerTs() }).catch(() => {});
    onDisconnect(r).set({ state: "offline", last_changed: rtServerTs() }).catch(() => {});
  } else set(r, { state: "offline", last_changed: rtServerTs() }).catch(() => {});
}

/** Зелёная точка «в сети» (PresenceIndicator): RTDB status/{user}/state + приватность privacyLastSeen */
export function useIsOnline(username: string): boolean {
  const [online, setOnlineState] = useState(false);
  const [priv, setPriv] = useState("all");
  const clean = username.replace(/@/g, "").trim();
  useEffect(() => {
    if (!clean || !rtdb) return;
    const off = onValue(ref(rtdb, `status/${clean}/state`), (s) => setOnlineState(s.val() === "online"));
    getDoc(doc(db, "users", clean)).then((d) => d.exists() && setPriv(d.data().privacyLastSeen ?? "all")).catch(() => {});
    return () => off();
  }, [clean]);
  return online && priv !== "none";
}

export function formatLastSeen(ts: number): string {
  if (!ts || ts <= 0) return "был(а) недавно";
  const now = new Date(); const d = new Date(ts); const diff = now.getTime() - ts;
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const hm = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  if (diff < 60000) return "был(а) только что";
  if (same(d, now)) return `был(а) сегодня в ${hm}`;
  if (same(d, y)) return `был(а) вчера в ${hm}`;
  return `был(а) ${d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" })} в ${hm}`;
}

/** Порт PresenceText: «В сети» / «был(а) …», скрыто при privacyLastSeen == none */
export function usePresenceText(username: string): { text: string; online: boolean } {
  const [state, setState] = useState("offline");
  const [changed, setChanged] = useState(0);
  const [priv, setPriv] = useState("all");
  const clean = username.replace(/@/g, "").trim();
  useEffect(() => {
    if (!clean) return;
    getDoc(doc(db, "users", clean)).then((d) => d.exists() && setPriv(d.data().privacyLastSeen ?? "all")).catch(() => {});
    if (!rtdb) return;
    const off = onValue(ref(rtdb, `status/${clean}`), (s) => { setState(s.child("state").val() ?? "offline"); setChanged(s.child("last_changed").val() ?? 0); });
    return () => off();
  }, [clean]);
  const online = state === "online";
  return { online, text: online ? "В сети" : priv === "none" ? "" : formatLastSeen(changed) };
}
