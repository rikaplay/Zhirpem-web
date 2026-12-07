import { doc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

export const POST_REPORT_REASONS = ["Спам или реклама", "Оскорбления или травля", "Неприемлемый контент", "Мошенничество", "Другое"] as const;

/** Жалоба на пост → очередь модерации (вкладка «Жалобы» в админке). Один пользователь — одна жалоба на пост. */
export async function reportPost(post: { id: string; handle: string; text?: string }, me: string, reason: string): Promise<boolean> {
  const author = post.handle.replace(/@/g, "").trim();
  if (!post.id || !author || !me) return false;
  const id = `post_${post.id}_${me}`;
  try {
    await setDoc(doc(db, "moderation_reports", id), {
      id, type: "POST", userId: author, reporter: me, postId: post.id, reason,
      triggerMessage: (post.text ?? "").slice(0, 400) || "Пост без текста", timestamp: Date.now(), status: "PENDING",
    });
    return true;
  } catch { return false; }
}
