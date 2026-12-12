import { sendNotification } from "./notify";
import { readSession } from "./session";

/** @ник: буквы/цифры/_/. (ники в базе в нижнем регистре), 2–30 символов; перед @ не должно быть слова (почта) */
export const MENTION = /@[\p{L}\p{N}_.]{2,30}/gu; // без lookbehind: старые Safari его не поддерживают
/** @ — начало упоминания, если перед ним не буква/цифра (иначе это почта вроде a@b.ru) */
export const mentionStarts = (text: string, i: number) => i === 0 || !/[\p{L}\p{N}_.]/u.test(text[i - 1]);
export const MAX_MENTIONS = 5;

export function extractMentions(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(MENTION)) {
    if (!mentionStarts(text, m.index ?? 0)) continue;
    const n = m[0].slice(1).replace(/\.+$/, "").toLowerCase();
    if (n.length >= 2) out.add(n);
    if (out.size >= MAX_MENTIONS) break;
  }
  return [...out];
}

/** Уведомление MENTION каждому упомянутому (кроме себя и тех, кто уже получил COMMENT по этому тексту — см. skip) */
export function notifyMentions(me: string, text: string, postId: string, skip: string[] = []) {
  const s = readSession();
  const base = { senderId: me, senderName: s?.name || "Аноним", senderAvatar: localStorage.getItem("my_avatar_url") || "", type: "MENTION", text: text.slice(0, 200), postId, targetText: text.slice(0, 80) };
  const skipSet = new Set(skip.map((x) => x.toLowerCase()));
  for (const r of extractMentions(text)) if (r !== me.toLowerCase() && !skipSet.has(r)) void sendNotification({ ...base, receiverId: r });
}
