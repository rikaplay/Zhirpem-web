import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

// Порт ReputationManager.kt: 1000 очков = 1 уровень, диапазон -10..+10
export const POINTS_PER_LEVEL = 1000, MAX_POINTS = 10000, MIN_POINTS = -10000, POST_AWARD_POINTS = 500;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

async function changePoints(userId: string, delta: number) {
  const id = userId.replace(/@/g, "").trim();
  if (!id || delta === 0) return;
  const ref = doc(db, "users", id);
  try {
    await runTransaction(db, async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists()) return;
      const d = s.data();
      const cur = d.reputationPoints ?? (d.reputation ?? 0) * POINTS_PER_LEVEL;
      const next = clamp(cur + delta, MIN_POINTS, MAX_POINTS);
      tx.update(ref, { reputationPoints: next, reputation: clamp(Math.trunc(next / POINTS_PER_LEVEL), -10, 10) });
    });
  } catch (e) { console.error(`Не удалось изменить репутацию @${id} на ${delta}`, e); }
}
export const addPoints = (u: string, n: number) => (n > 0 ? changePoints(u, n) : Promise.resolve());
export const reducePoints = (u: string, n: number) => (n > 0 ? changePoints(u, -n) : Promise.resolve());

export type AwardResult = "OK" | "ALREADY_AWARDED" | "ERROR";
export async function awardPost(postId: string, authorHandle: string): Promise<AwardResult> {
  if (!postId || !authorHandle) return "ERROR";
  const ref = doc(db, "zhirpem_posts", postId);
  try {
    const r = await runTransaction(db, async (tx) => {
      const s = await tx.get(ref);
      if (s.data()?.awarded === true) return "ALREADY_AWARDED" as AwardResult;
      tx.update(ref, { awarded: true, awardedBy: "admin", awardedAt: serverTimestamp() });
      return "OK" as AwardResult;
    });
    if (r === "OK") await addPoints(authorHandle, POST_AWARD_POINTS);
    return r;
  } catch { return "ERROR"; }
}

/** +100 за первый вход за день */
export function checkDailyLogin(username: string) {
  const u = username.replace(/@/g, "").trim();
  if (!u) return;
  const today = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem("last_daily_reputation_date") !== today) {
    localStorage.setItem("last_daily_reputation_date", today);
    void addPoints(u, 100);
  }
}
