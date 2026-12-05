import type { Timestamp } from "firebase/firestore";
/** Порт formatRelativeTime: только что / Nм / Nч / Nд / «d МММ» */
export function formatRelativeTime(ts?: Timestamp | null): string {
  if (!ts) return "только что";
  const sec = Math.floor((Date.now() - ts.toMillis()) / 1000), min = Math.floor(sec / 60), h = Math.floor(min / 60), d = Math.floor(h / 24);
  if (sec < 60) return "только что"; if (min < 60) return `${min}м`; if (h < 24) return `${h}ч`; if (d < 30) return `${d}д`;
  return ts.toDate().toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
}
