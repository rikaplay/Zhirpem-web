"use client";
import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, query, runTransaction, setDoc, where } from "firebase/firestore";
import { db } from "./firebase";
import { toChat, type Chat } from "./types";

export const GROUP_MAX = 75;
export const isGroupId = (id: string) => id.startsWith("group-"); // без «_», чтобы не путать с личными чатами

export interface UserBrief { name: string; avatarUrl: string | null }
const cache = new Map<string, Promise<UserBrief>>();
const loadUser = (u: string): Promise<UserBrief> => {
  const hit = cache.get(u);
  if (hit) return hit;
  const p: Promise<UserBrief> = getDoc(doc(db, "users", u)).then((d) => ({ name: d.data()?.name ?? u, avatarUrl: d.data()?.avatarUrl ?? null }));
  p.catch(() => cache.delete(u));
  cache.set(u, p);
  return p;
};
/** Имя и аватарка участника (с кешем на всё приложение) */
export function useUser(username: string): UserBrief {
  const [u, setU] = useState<UserBrief>({ name: username, avatarUrl: null });
  useEffect(() => {
    let alive = true; setU({ name: username, avatarUrl: null });
    if (username) loadUser(username).then((x) => alive && setU(x)).catch(() => {});
    return () => { alive = false; };
  }, [username]);
  return u;
}

export const searchUsers = async (text: string): Promise<string[]> => {
  const s = text.trim().toLowerCase();
  if (s.length < 2) return [];
  const r = await getDocs(query(collection(db, "users"), where("username", ">=", s), where("username", "<=", s + "\uf8ff"), limit(30)));
  return r.docs.map((d) => d.id);
};

export async function createGroup(me: string, name: string, avatarUrl: string | null, members: string[]) {
  const id = `group-${crypto.randomUUID()}`;
  await setDoc(doc(db, "chats", id), { id, group: true, name: name.trim(), avatarUrl, description: "", ownerId: me, membersCanPost: false, participants: [me, ...members], lastMessage: "Группа создана", lastMessageTimestamp: Date.now() });
  return id;
}
export const addMember = (chatId: string, username: string) => runTransaction(db, async (t) => {
  const ref = doc(db, "chats", chatId);
  const next = Array.from(new Set([...((await t.get(ref)).data()?.participants ?? []), username]));
  if (next.length > GROUP_MAX) throw new Error("limit");
  t.update(ref, { participants: next });
});
/** Удаление или выход: права владельца переходят следующему, пустая группа удаляется */
export const removeMember = (chatId: string, username: string) => runTransaction(db, async (t) => {
  const ref = doc(db, "chats", chatId); const d = (await t.get(ref)).data();
  const next = ((d?.participants ?? []) as string[]).filter((p) => p !== username);
  if (!next.length) t.delete(ref);
  else t.update(ref, { participants: next, ownerId: d?.ownerId === username ? next[0] : d?.ownerId });
});

export interface GroupAuthor { id: string; name: string; avatarUrl: string | null }
/** Группы, от имени которых я могу публиковать */
export async function postingGroups(me: string): Promise<GroupAuthor[]> {
  const r = await getDocs(query(collection(db, "chats"), where("participants", "array-contains", me)));
  return r.docs.map((d) => toChat(d.id, d.data())).filter((c: Chat) => c.group && (c.ownerId === me || c.membersCanPost))
    .map((c) => ({ id: c.id, name: c.name, avatarUrl: c.avatarUrl }));
}
