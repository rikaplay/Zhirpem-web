import { collection, doc, getDoc, setDoc, writeBatch, arrayUnion, addDoc, Timestamp } from "firebase/firestore";
import { db } from "./firebase";
import { sendNotification } from "./notify";
import { readSession } from "./session";
import { uploadToCloudinary } from "./upload";
import type { MediaType } from "./types";

/** Второй участник чата: из id «a_b» (как ChatPeerCache) */
export const peerOf = (chatId: string, me: string) => { const p = chatId.split("_"); return p.length === 2 ? (p[0] === me ? p[1] : p[1] === me ? p[0] : "") : ""; };
const me = () => readSession();

async function notifyRecipient(senderId: string, receiverId: string, chatId: string, text: string) {
  try {
    const r = (await getDoc(doc(db, "users", receiverId))).data() ?? {};
    if (r.isOnlyVerifiedMessages) { const s = (await getDoc(doc(db, "users", senderId))).data() ?? {}; if (!(s.blueBadge || s.yellowBadge)) return; }
    const base = { senderId, senderName: me()?.name || "Аноним", senderAvatar: localStorage.getItem("my_avatar_url") || "", receiverId };
    await sendNotification({ ...base, type: "CHAT_MESSAGE", text });
    if ((r.status ?? "offline") === "offline" || (r.currentScreen ?? "") !== `ChatScreen_${senderId}`)
      await addDoc(collection(db, "notifications"), { senderId, senderName: base.senderName, senderAvatarUrl: base.senderAvatar, receiverId, type: "CHAT_MESSAGE", text, timestamp: Timestamp.now(), chatId });
  } catch (e) { console.error("notifyRecipient", e); }
}

interface Reply { id: string; text: string }
export async function sendTextMessage(chatId: string, senderId: string, text: string, opts: { reply?: Reply | null; expiresAt?: number | null } = {}) {
  const chatRef = doc(db, "chats", chatId); const msgRef = doc(collection(chatRef, "messages")); const now = Date.now(); const peer = peerOf(chatId, senderId);
  const chatUpdate: Record<string, any> = { id: chatId, lastMessage: text, lastMessageTimestamp: now };
  if (peer && chatId === [senderId, peer].sort().join("_")) chatUpdate.participants = arrayUnion(senderId, peer);
  const b = writeBatch(db);
  b.set(msgRef, { senderId, text, timestamp: now, mediaUrl: "", mediaType: "NONE", forwardedPostId: null, replyToId: opts.reply?.id ?? null, replyToText: opts.reply?.text ?? null, isRead: false, expiresAt: opts.expiresAt ?? null });
  b.set(chatRef, chatUpdate, { merge: true });
  await b.commit();
  if (peer) void notifyRecipient(senderId, peer, chatId, text);
}

const PREVIEW: Record<string, string> = { voice: "🎤 Голосовое сообщение", video_square: "🎥 Видеосообщение", image: "📷 Фото" };
/** Загрузка файла в Cloudinary и публикация сообщения: voice / video_square / image */
export async function sendMediaMessage(p: { chatId: string; senderId: string; file: Blob | File; kind: "voice" | "video_square" | "image"; durationMs?: number; audioPeaks?: number[]; onProgress?: (v: number) => void }) {
  const type: MediaType = p.kind === "voice" ? "AUDIO" : p.kind === "video_square" ? "VIDEO" : "IMAGE";
  const ext = p.file.type.includes("mp4") ? "mp4" : p.file.type.includes("ogg") ? "ogg" : p.file.type.includes("jpeg") ? "jpg" : "webm";
  const file = p.file instanceof File ? p.file : new File([p.file], `${p.kind === "voice" ? "audio_voice" : p.kind === "video_square" ? "video_circle" : "image"}.${ext}`, { type: p.file.type });
  const url = await uploadToCloudinary(file, type, p.onProgress);
  const chatRef = doc(db, "chats", p.chatId); const msgRef = doc(collection(chatRef, "messages")); const now = Date.now(); const peer = peerOf(p.chatId, p.senderId);
  const chatUpdate: Record<string, any> = { id: p.chatId, lastMessage: PREVIEW[p.kind], lastMessageTimestamp: now };
  if (peer && p.chatId === [p.senderId, peer].sort().join("_")) chatUpdate.participants = arrayUnion(p.senderId, peer);
  const b = writeBatch(db);
  b.set(msgRef, { senderId: p.senderId, text: "", mediaUrl: url, mediaType: type, timestamp: now, replyToId: p.kind === "voice" ? "voice" : null, kind: p.kind, durationMs: p.durationMs ?? 0, audioPeaks: p.audioPeaks ?? [] });
  b.set(chatRef, chatUpdate, { merge: true });
  await b.commit();
  if (peer) void notifyRecipient(p.senderId, peer, p.chatId, PREVIEW[p.kind]);
}
export { setDoc };
