"use client";
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc, startAfter, updateDoc, where, writeBatch, type DocumentSnapshot, type Timestamp } from "firebase/firestore";
import { useSyncExternalStore } from "react";
import { db } from "./firebase";
import { trackInteraction } from "./recommendation";
import { sendNotification } from "./notify";
import { readSession } from "./session";
import { uploadToCloudinary } from "./upload";

export const SHORT_MAX_MS = 3 * 60_000;
export const SHORT_MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export interface ShortVideo { id: string; authorUsername: string; authorName: string; authorAvatarUrl: string | null; videoUrl: string; caption: string; soundId: string | null; soundTitle: string; soundAuthor: string;
  muteOriginal: boolean; tags: string[]; likes: number; likedBy: string[]; commentsCount: number; repostsCount: number; repostedBy: string[]; views: number; durationMs: number; timestamp: Timestamp | null }
export interface ShortSound { id: string; title: string; authorUsername: string; audioUrl: string; durationMs: number; uses: number; favoritedBy: string[]; isOriginal: boolean; timestamp: Timestamp | null }
export interface ShortComment { id: string; shortId: string; authorUsername: string; author: string; text: string; timestamp: Timestamp | null }

export const toShort = (id: string, d: Record<string, any>): ShortVideo => ({ id, authorUsername: d.authorUsername ?? "", authorName: d.authorName ?? "", authorAvatarUrl: d.authorAvatarUrl ?? null, videoUrl: d.videoUrl ?? "",
  caption: d.caption ?? "", soundId: d.soundId ?? null, soundTitle: d.soundTitle ?? "", soundAuthor: d.soundAuthor ?? "", muteOriginal: !!d.muteOriginal, tags: d.tags ?? [], likes: d.likes ?? 0, likedBy: d.likedBy ?? [],
  commentsCount: d.commentsCount ?? 0, repostsCount: d.repostsCount ?? 0, repostedBy: d.repostedBy ?? [], views: d.views ?? 0, durationMs: d.durationMs ?? 0, timestamp: d.timestamp ?? null });
export const toSound = (id: string, d: Record<string, any>): ShortSound => ({ id, title: d.title ?? "", authorUsername: d.authorUsername ?? "", audioUrl: d.audioUrl ?? "", durationMs: d.durationMs ?? 0, uses: d.uses ?? 0,
  favoritedBy: d.favoritedBy ?? [], isOriginal: !!d.isOriginal, timestamp: d.timestamp ?? null });

export const shortThumbUrl = (u: string, w = 360) => (u.includes("/upload/") ? u.replace("/upload/", `/upload/so_0,w_${w},c_limit,q_auto/`).replace(/\.[^./]+$/, ".jpg") : u);
export const shortPlayUrl = (u: string) => (u.includes("/upload/") ? u.replace("/upload/", "/upload/q_auto:good/") : u);
export const soundUrlFromVideo = (u: string) => (u.includes("/upload/") ? u.replace(/\.[^./]+$/, ".mp3") : null);
export const compactCount = (n: number) => { const f = (v: number, d: number, s: string) => `${Math.floor(v / d)},${Math.floor((v % d) / (d / 10))}${s}`.replace(",0", ""); return n >= 10_000_000 ? `${Math.floor(n / 1e6)}M` : n >= 1e6 ? f(n, 1e6, "M") : n >= 10_000 ? `${Math.floor(n / 1000)}K` : n >= 1000 ? f(n, 1000, "K") : String(n); };
export const formatDuration = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };

// --- ссылка на конкретное видео (из чата) ---
let pending: string | null = null; const subs = new Set<() => void>();
export const openShortLink = (id: string) => { pending = id; subs.forEach((f) => f()); };
export const consumeShortLink = () => { const p = pending; pending = null; return p; };
export const usePendingShort = () => useSyncExternalStore((cb) => { subs.add(cb); return () => void subs.delete(cb); }, () => pending, () => null);

// --- загрузка лент ---
const uniq = (l: ShortVideo[]) => { const s = new Set<string>(); return l.filter((v) => !s.has(v.id) && !!s.add(v.id)); };
let recentCursor: DocumentSnapshot | null = null;
/** «Рекомендации»: по интересам (tags), затем по времени */
export async function loadForYou(me: string, refresh: boolean, seen: Set<string>): Promise<ShortVideo[]> {
  if (refresh) { recentCursor = null; seen.clear(); }
  const out: ShortVideo[] = [];
  try {
    if (refresh && me) {
      const top = Object.entries((await getDoc(doc(db, "user_interests", me))).data()?.scores ?? {} as Record<string, number>).sort((a, b) => (b[1] as number) - (a[1] as number)).slice(0, 10).map((e) => e[0]);
      if (top.length) { const s = await getDocs(query(collection(db, "shorts"), where("tags", "array-contains-any", top), limit(20))).catch(() => null); s?.docs.forEach((d) => out.push(toShort(d.id, d.data()))); }
    }
    const q = query(collection(db, "shorts"), orderBy("timestamp", "desc"), ...(recentCursor ? [startAfter(recentCursor)] : []), limit(15));
    const s = await getDocs(q); if (s.docs.length) recentCursor = s.docs[s.docs.length - 1]; s.docs.forEach((d) => out.push(toShort(d.id, d.data())));
  } catch (e) { console.error("shorts", e); }
  return uniq(out).filter((v) => !seen.has(v.id) && !!v.videoUrl).map((v) => (seen.add(v.id), v));
}
export async function loadFollowing(me: string): Promise<ShortVideo[]> {
  const f = await getDocs(query(collection(db, "follows"), where("follower", "==", me))); const names = [...new Set(f.docs.map((d) => String(d.data().following)))];
  const out: ShortVideo[] = [];
  for (let i = 0; i < names.length; i += 10) { const s = await getDocs(query(collection(db, "shorts"), where("authorUsername", "in", names.slice(i, i + 10)), limit(40))).catch(() => null); s?.docs.forEach((d) => out.push(toShort(d.id, d.data()))); }
  return out.sort((a, b) => (b.timestamp?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (a.timestamp?.toMillis() ?? Number.MAX_SAFE_INTEGER));
}

// --- действия ---
async function notifyAuthor(v: ShortVideo, me: string, type: "LIKE" | "COMMENT", text: string) {
  if (v.authorUsername === me) return; const base = { senderId: me, senderName: readSession()?.name || me, senderAvatar: localStorage.getItem("my_avatar_url") || "", receiverId: v.authorUsername, type, text, postId: `short:${v.id}`, targetText: v.caption.slice(0, 80) };
  if (type === "LIKE") { const e = await getDocs(query(collection(db, "notifications"), where("senderId", "==", me), where("type", "==", "LIKE"), where("postId", "==", `short:${v.id}`), limit(1))).catch(() => null); if (e && !e.empty) return; }
  void sendNotification(base);
}
export async function toggleLike(v: ShortVideo, me: string) {
  const liked = v.likedBy.includes(me);
  await updateDoc(doc(db, "shorts", v.id), { likedBy: liked ? arrayRemove(me) : arrayUnion(me), likes: increment(liked ? -1 : 1) });
  if (!liked) { void trackInteraction(me, v.tags, 2); void notifyAuthor(v, me, "LIKE", ""); }
}
export async function toggleRepost(v: ShortVideo, me: string) {
  const r = v.repostedBy.includes(me);
  await updateDoc(doc(db, "shorts", v.id), { repostedBy: r ? arrayRemove(me) : arrayUnion(me), repostsCount: increment(r ? -1 : 1) });
  if (!r) void trackInteraction(me, v.tags, 3);
}
const viewed = new Set<string>();
export function markViewed(v: ShortVideo, me: string) { if (viewed.has(v.id)) return; viewed.add(v.id); void updateDoc(doc(db, "shorts", v.id), { views: increment(1) }).catch(() => {}); if (me) void trackInteraction(me, v.tags, 1); }
export async function addShortComment(v: ShortVideo, me: string, text: string) {
  const t = text.trim(); if (!t) return;
  await addDoc(collection(db, "shorts_comments"), { shortId: v.id, authorUsername: `@${me}`, author: readSession()?.name || me, text: t, timestamp: serverTimestamp() });
  void updateDoc(doc(db, "shorts", v.id), { commentsCount: increment(1) }); void notifyAuthor(v, me, "COMMENT", t);
}
export async function deleteShort(v: ShortVideo) {
  await deleteDoc(doc(db, "shorts", v.id));
  const c = await getDocs(query(collection(db, "shorts_comments"), where("shortId", "==", v.id))).catch(() => null);
  if (c) for (let i = 0; i < c.docs.length; i += 400) { const b = writeBatch(db); c.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref)); await b.commit(); }
  if (v.soundId) void updateDoc(doc(db, "sounds", v.soundId), { uses: increment(-1) }).catch(() => {});
}
export const deleteSound = (s: ShortSound) => deleteDoc(doc(db, "sounds", s.id));
export const toggleFavoriteSound = (s: ShortSound, me: string, now: boolean) => updateDoc(doc(db, "sounds", s.id), { favoritedBy: now ? arrayUnion(me) : arrayRemove(me) });

const friendly = (m?: string) => !m ? "Не удалось загрузить файл. Проверьте интернет и попробуйте ещё раз" : /too large|size/i.test(m) ? "Файл слишком большой для загрузки. Сделайте видео короче или с меньшим размером" : `Не удалось загрузить: ${m}`;
export const extractTags = (caption: string, soundId?: string | null) => { const t = [...new Set([...caption.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase()))]; if (soundId) t.push(`sound_${soundId}`); return t.slice(0, 10); };

/** Публикация: загрузка видео, документ в shorts; если звук не выбран — создаётся «Оригинальный звук» из дорожки видео */
export async function publishShort(p: { me: string; name: string; avatar: string | null; file: Blob | File; caption: string; sound: ShortSound | null; durationMs: number; onProgress: (v: number) => void }): Promise<ShortVideo> {
  if (p.file.size > SHORT_MAX_UPLOAD_BYTES) throw new Error("Видео больше 100 МБ. Сделайте его короче или выберите файл поменьше");
  const file = p.file instanceof File ? p.file : new File([p.file], `short.${p.file.type.includes("mp4") ? "mp4" : "webm"}`, { type: p.file.type });
  let url: string; try { url = await uploadToCloudinary(file, "VIDEO", p.onProgress); } catch (e: any) { throw new Error(friendly(e?.message)); }
  let finalSound = p.sound; let mute = !!p.sound;
  if (!p.sound) {
    const audio = soundUrlFromVideo(url);
    if (audio) { const ref = doc(collection(db, "sounds")); try { await setDoc(ref, { title: `Оригинальный звук — @${p.me}`, authorUsername: p.me, audioUrl: audio, durationMs: p.durationMs, uses: 0, favoritedBy: [], isOriginal: true, timestamp: serverTimestamp() });
      finalSound = { id: ref.id, title: `Оригинальный звук — @${p.me}`, authorUsername: p.me, audioUrl: audio, durationMs: p.durationMs, uses: 0, favoritedBy: [], isOriginal: true, timestamp: null }; } catch { finalSound = null; } }
    mute = false;
  }
  const ref = doc(collection(db, "shorts"));
  const data = { authorUsername: p.me, authorName: p.name, authorAvatarUrl: p.avatar, videoUrl: url, caption: p.caption.trim(), soundId: finalSound?.id ?? null, soundTitle: finalSound?.title ?? "", soundAuthor: finalSound?.authorUsername ?? "",
    muteOriginal: mute, tags: extractTags(p.caption, finalSound?.id), likes: 0, likedBy: [], commentsCount: 0, repostsCount: 0, repostedBy: [], views: 0, durationMs: p.durationMs, timestamp: serverTimestamp() };
  await setDoc(ref, data);
  if (finalSound) void updateDoc(doc(db, "sounds", finalSound.id), { uses: increment(1) }).catch(() => {});
  return toShort(ref.id, { ...data, timestamp: null });
}
export async function uploadSoundFile(me: string, file: File, title: string, durationMs: number, onProgress: (v: number) => void): Promise<void> {
  if (durationMs > SHORT_MAX_MS) throw new Error("Звук должен быть не длиннее 3 минут");
  let url: string; try { url = await uploadToCloudinary(file, "AUDIO", onProgress); } catch (e: any) { throw new Error(friendly(e?.message)); }
  await setDoc(doc(collection(db, "sounds")), { title: title.trim() || `Звук @${me}`, authorUsername: me, audioUrl: url, durationMs, uses: 0, favoritedBy: [], isOriginal: false, timestamp: serverTimestamp() });
}
