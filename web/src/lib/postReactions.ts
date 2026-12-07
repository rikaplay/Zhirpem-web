import { FieldPath, deleteField, doc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";

/** Набор как в чате (ChatDialogs.EMOJIS) */
export const REACTION_EMOJIS = ["❤️", "👍", "👎", "🔥", "🥰", "👏", "😁", "😂", "😮", "😢", "🙏"];

/** Одна реакция на человека: reactions = { ник: эмодзи } — тот же формат, что у сообщений в чате.
 *  FieldPath, а не "reactions.ник", чтобы точка в нике не ломала путь. */
export function setPostReaction(postId: string, me: string, emoji: string | null) {
  return updateDoc(doc(db, "zhirpem_posts", postId), new FieldPath("reactions", me), emoji ?? deleteField());
}

export function groupReactions(r: Record<string, string>): [string, string[]][] {
  const g: Record<string, string[]> = {};
  for (const [u, e] of Object.entries(r)) (g[e] = g[e] || []).push(u);
  return Object.entries(g).sort((a, b) => b[1].length - a[1].length);
}
