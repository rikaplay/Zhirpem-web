import { doc, runTransaction } from "firebase/firestore";
import { db } from "./firebase";

/** Порт RecommendationManager: вес 1 просмотр, 2 лайк, 3 репост/сохранение; хранится топ-50 тегов */
export async function trackInteraction(username: string, tags: string[] | null | undefined, weight: number) {
  if (!username || !tags?.length) return;
  const ref = doc(db, "user_interests", username);
  try {
    await runTransaction(db, async (tx) => {
      const s = await tx.get(ref);
      const cur: Record<string, number> = s.data()?.scores ?? {};
      const next = { ...cur };
      tags.forEach((t) => { next[t] = (next[t] ?? 0) + weight; });
      const top = Object.entries(next).sort((a, b) => b[1] - a[1]).slice(0, 50);
      tx.set(ref, { scores: Object.fromEntries(top) });
    });
  } catch (e) { console.error("RecommendationManager", e); }
}
