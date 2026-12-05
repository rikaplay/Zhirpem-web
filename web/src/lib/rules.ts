import { collection, doc, getDoc, getDocs, limit, onSnapshot, query, setDoc, updateDoc, addDoc } from "firebase/firestore";
import { db } from "./firebase";
import { reducePoints } from "./reputation";

// Порт CommunityRulesManager.kt
export const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;
export const WARNING_TEXT: Record<number, string> = {
  1: "вы нарушили правило сообщества Жирпем:вам выдано 1 предупреждение. Вы можете продолжать пользоваться приложением так, как вы им и пользовались. Но при повторном нарушении на этой неделе, вы лишитесь возможности писать людям, с которыми вы еще не общались. При третьем нарушении на этой неделе вам будет ограничен доступ в Жирпем, и ваша переписка с тремя нарушениями отправится на рассмотрение модерации, где они решат: давать ли вам бан на срок от 7 до 30 дней, или отменить нарушение, если вы не нарушали правило и/или нарушение было ошибочным. Не нарушайте правила!",
  2: "вы нарушили правило сообщества Жирпем:вам выдано 2 предупреждение. Вы лишились возможности писать людям, с которыми вы еще не общались. При третьем нарушении на этой неделе вам будет ограничен доступ в Жирпем, и ваша переписка с тремя нарушениями отправится на рассмотрение модерации, где они решат: давать ли вам бан на срок от 7 до 30 дней, или отменить нарушение. Не нарушайте правила!",
  3: "вы нарушили правило сообщества Жирпем:вам выдано 3 предупреждение. Вам ограничен доступ в Жирпем, и ваша переписка с тремя нарушениями отправлена на рассмотрение модерации, где они решат: давать ли вам бан на срок от 7 до 30 дней, или отменить нарушение, если вы не нарушали правило и/или нарушение было ошибочным. Не нарушайте правила!",
};
export const warningText = (n: number) => WARNING_TEXT[n] ?? WARNING_TEXT[3];

export const DEFAULT_WORDS = ["хуй", "пидор", "блядь", "сука", "ебать", "сучка", "заебал", "уебок", "пизда", "гандон", "презерватив", "долбоеб", "мудак", "шлюха", "пидорас", "блять", "ебаный", "нахуй", "похуй", "охуеть", "хуйня", "пиздец", "fuck", "bitch", "shit", "cunt", "nigger", "dick", "pussy", "asshole"];
let words = DEFAULT_WORDS;
const PATTERNS = [/\b[хx][уu][йjяеёиыюаоe]\w*/i, /\b[пp][иi][дd][оoаaеe][рr]\w*/i, /\b[бb][лl][яa]([тt][ьd]?)?\w*/i, /\b[сs][уu][кk][аaiоe]?\w*/i,
  /\b[еeё][бb][аaпpтtлlйj]\w*/i, /\b[мm][аa][тt][еeпp]?\w*/i, /\b[гg][оo][вv][нn][оoаae]?\w*/i, /\b[чc][лl][eе][нn]\w*/i,
  /\bfuck\w*/i, /\bbitch\w*/i, /\bshit\w*/i, /\basshole\w*/i, /\bcunt\w*/i, /\bdick\w*/i, /\bpussy\w*/i];

/** Слушатель app_config/censorship: актуальный список слов (создаёт документ при первом запуске) */
export function initDynamicRules() {
  const ref = doc(db, "app_config", "censorship");
  return onSnapshot(ref, (s) => {
    if (s.exists()) { const w = ((s.data().words as unknown[]) ?? []).map((x) => String(x).trim()).filter(Boolean); words = w; }
    else void setDoc(ref, { words: DEFAULT_WORDS }).catch(() => {});
  }, () => {});
}
export function containsProhibitedContent(text: string): boolean {
  if (!text.trim()) return false;
  const l = text.toLowerCase();
  return words.some((w) => l.includes(w.toLowerCase())) || PATTERNS.some((p) => p.test(text));
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function censorText(text: string): string {
  if (!text.trim()) return text;
  let c = text;
  for (const w of words) {
    c = c.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${esc(w)}(?![\\p{L}\\p{N}_])`, "giu"), "***");
    if (c.toLowerCase().includes(w.toLowerCase())) c = c.replace(new RegExp(esc(w), "gi"), "***");
  }
  for (const p of PATTERNS) c = c.replace(new RegExp(p.source, "gi"), (m) => "*".repeat(Math.max(3, m.length)));
  return c;
}

export interface WarningStatus { count: number; weekStart: number; isRestrictedNewChats: boolean; isAccessRestricted: boolean; bannedUntil: number | null }
export function calculateWeeklyStatus(count: number, weekStart: number, bannedUntil: number | null = null): WarningStatus {
  const now = Date.now(); const expired = now - weekStart > ONE_WEEK; const eff = expired ? 0 : count;
  return { count: eff, weekStart: expired ? now : weekStart, isRestrictedNewChats: eff >= 2, isAccessRestricted: eff >= 3 || (bannedUntil != null && bannedUntil > now), bannedUntil };
}
export async function getWarningStatus(username: string): Promise<WarningStatus> {
  const d = (await getDoc(doc(db, "users", username))).data() ?? {};
  return calculateWeeklyStatus(d.warningsCount ?? 0, d.warningsWeekStart ?? Date.now(), d.bannedUntil ?? null);
}

/** Нарушение в чате: предупреждение, штраф репутации (−75/−200/−1000), запись в violations, на 3-м — отчёт модераторам */
export async function processViolation(userId: string, chatId: string, messageText: string): Promise<{ count: number; text: string }> {
  try {
    const ref = doc(db, "users", userId); const d = (await getDoc(ref)).data() ?? {}; const now = Date.now();
    const cur = calculateWeeklyStatus(d.warningsCount ?? 0, d.warningsWeekStart ?? now, d.bannedUntil ?? null);
    const n = cur.count + 1;
    const upd: Record<string, any> = { warningsCount: n, warningsWeekStart: cur.count === 0 ? now : cur.weekStart, lastWarningTimestamp: now, isRestrictedNewChats: n >= 2, isAccessRestricted: n >= 3 };
    if (n >= 3) upd.isBanned = true;
    void reducePoints(userId, n === 1 ? 75 : n === 2 ? 200 : 1000);
    await updateDoc(ref, upd);
    await addDoc(collection(ref, "violations"), { userId, chatId, messageText, timestamp: now, violationNumber: n });
    if (n >= 3) {
      const id = `rep_${userId}_${now}`; const report: Record<string, any> = { id, userId, chatId, triggerMessage: messageText, timestamp: now, warningsCount: n, status: "PENDING" };
      try {
        const s = await getDocs(query(collection(db, "chats", chatId, "messages"), limit(20)));
        report.chatHistory = s.docs.map((m) => (m.data().text ? `${m.data().senderId ?? ""}: ${m.data().text}` : null)).filter(Boolean);
      } catch {}
      await setDoc(doc(db, "moderation_reports", id), report);
    }
    return { count: n, text: warningText(n) };
  } catch { return { count: 1, text: warningText(1) }; }
}
