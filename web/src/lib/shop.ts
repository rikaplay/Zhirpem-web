import { arrayUnion, doc, runTransaction, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { POINTS_PER_LEVEL } from "./reputation";
import { bannerById, frameById } from "./shopData";

export type PurchaseResult = "OK" | "NEGATIVE_REPUTATION" | "NOT_ENOUGH" | "ALREADY_OWNED" | "UNKNOWN_ITEM" | "ERROR";
export const PURCHASE_MESSAGE: Record<Exclude<PurchaseResult, "OK">, string> = {
  NEGATIVE_REPUTATION: "С отрицательной репутацией покупки недоступны", NOT_ENOUGH: "Недостаточно очков репутации",
  ALREADY_OWNED: "Этот предмет у вас уже есть", UNKNOWN_ITEM: "Предмет не найден", ERROR: "Не удалось совершить покупку, попробуйте ещё раз",
};
const clean = (u: string) => u.replace(/@/g, "").trim();

/** Порт ShopManager: покупка в транзакции — списывает очки, пересчитывает уровень, сразу надевает предмет */
async function buy(kind: "frame" | "banner", username: string, itemId: string): Promise<PurchaseResult> {
  const item = kind === "frame" ? frameById(itemId) : bannerById(itemId);
  if (!item) return "UNKNOWN_ITEM";
  const ref = doc(db, "users", clean(username)); const ownedKey = kind === "frame" ? "ownedFrames" : "ownedBanners"; const equipKey = kind === "frame" ? "equippedFrame" : "equippedBanner";
  try {
    return await runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data() ?? {};
      const points: number = d.reputationPoints ?? (d.reputation ?? 0) * POINTS_PER_LEVEL;
      const owned: string[] = d[ownedKey] ?? [];
      if (points < 0) return "NEGATIVE_REPUTATION" as PurchaseResult;
      if (owned.includes(itemId)) return "ALREADY_OWNED" as PurchaseResult;
      if (points < item.price) return "NOT_ENOUGH" as PurchaseResult;
      const next = points - item.price;
      tx.update(ref, { reputationPoints: next, reputation: Math.max(-10, Math.min(10, Math.trunc(next / POINTS_PER_LEVEL))), [ownedKey]: arrayUnion(itemId), [equipKey]: itemId });
      return "OK" as PurchaseResult;
    });
  } catch { return "ERROR"; }
}
export const buyFrame = (u: string, id: string) => buy("frame", u, id);
export const buyBanner = (u: string, id: string) => buy("banner", u, id);
export const equipFrame = (u: string, id: string | null) => updateDoc(doc(db, "users", clean(u)), { equippedFrame: id ?? "" });
export const equipBanner = (u: string, id: string | null) => updateDoc(doc(db, "users", clean(u)), { equippedBanner: id ?? "" });
