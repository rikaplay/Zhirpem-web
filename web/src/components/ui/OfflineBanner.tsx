"use client";
import { useEffect, useState } from "react";

/** Плашка «нет сети»: появляется сразу, исчезает после восстановления связи */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 top-0 z-[70] flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+8px)] animate-slide-up">
      <span className="rounded-full bg-warning px-4 py-1.5 text-xs font-bold text-ink shadow-e2">Нет подключения. Показаны сохранённые данные</span>
    </div>
  );
}
