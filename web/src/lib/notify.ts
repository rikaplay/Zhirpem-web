import { addDoc, collection, doc, getDoc, getDocs, limit, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "./firebase";
import { readSession } from "./session";
import type { Post, UserDoc } from "./types";

async function hasFollow(follower: string, following: string) {
  const s = await getDocs(query(collection(db, "follows"), where("follower", "==", follower), where("following", "==", following), limit(1)));
  return !s.empty;
}

/** Порт sendNotification: учитывает notificationSetting получателя (all / following / none) и isOnlyVerifiedMessages */
export async function sendNotification(p: {
  senderId: string; senderName: string; senderAvatar: string; receiverId: string; type: string;
  text?: string; postId?: string | null; targetText?: string;
}) {
  if (!p.receiverId || p.senderId === p.receiverId) return;
  try {
    const rs = await getDoc(doc(db, "users", p.receiverId));
    if (!rs.exists()) return;
    const r = rs.data() as UserDoc;
    const setting = r.notificationSetting ?? "all";
    if (setting === "none") return;
    if (setting === "following" && !((await hasFollow(p.receiverId, p.senderId)) && (await hasFollow(p.senderId, p.receiverId)))) return;
    if (r.isOnlyVerifiedMessages) {
      const ss = await getDoc(doc(db, "users", p.senderId));
      const s = ss.data() as UserDoc | undefined;
      if (!(s?.blueBadge || s?.yellowBadge)) return;
    }
    await addDoc(collection(db, "notifications"), {
      senderId: p.senderId, senderName: p.senderName, senderAvatarUrl: p.senderAvatar, receiverId: p.receiverId,
      type: p.type, text: p.text ?? "", targetText: p.targetText ?? "", postId: p.postId ?? null, timestamp: serverTimestamp(),
    });
  } catch (e) { console.error("sendNotification", e); }
}

const sender = (me: string) => ({ senderId: me, senderName: readSession()?.name || "Аноним", senderAvatar: localStorage.getItem("my_avatar_url") || "" });

async function once(me: string, type: string, extra: Record<string, string>, send: () => void) {
  try {
    const s = await getDocs(query(collection(db, "notifications"), where("senderId", "==", me), where("type", "==", type),
      ...Object.entries(extra).map(([k, v]) => where(k, "==", v)), limit(1)));
    if (s.empty) send();
  } catch { send(); }
}

/** Лайк поста: повторный лайк того же поста уведомление не дублирует */
export function notifyPostLiked(post: Post, me: string) {
  const receiver = post.handle.replace(/@/g, "");
  if (!receiver || receiver === me || !post.id || !me) return;
  void once(me, "LIKE", { postId: post.id }, () =>
    sendNotification({ ...sender(me), receiverId: receiver, type: "LIKE", postId: post.id, targetText: post.text.slice(0, 80) }));
}
export function notifyFollowed(me: string, target: string) {
  const receiver = target.replace(/@/g, "");
  if (!receiver || receiver === me || !me) return;
  void once(me, "FOLLOW", { receiverId: receiver }, () => sendNotification({ ...sender(me), receiverId: receiver, type: "FOLLOW" }));
}
