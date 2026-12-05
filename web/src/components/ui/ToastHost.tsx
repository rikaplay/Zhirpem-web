"use client";
import { useEffect, useState } from "react";
import { onToast } from "@/lib/toast";

export function ToastHost() {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  useEffect(() => onToast((msg) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, msg }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 2500);
  }), []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[100] flex flex-col items-center gap-2 px-6">
      {items.map((t) => (
        <div key={t.id} className="animate-pop rounded-full bg-fg/90 px-5 py-2.5 text-sm text-bg shadow-lg">{t.msg}</div>
      ))}
    </div>
  );
}
