"use client";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/Button";
import { ScreenHeader } from "./parts";
import { cn } from "@/lib/cn";

const fmtSize = (n: number) => { if (n <= 0) return "0 Б"; const u = ["Б", "КБ", "МБ", "ГБ"]; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${n.toFixed(2)} ${u[i]}`; };
const CATS: [string, string, number, string][] = [["photo", "Фото", 0.4, "#2196F3"], ["video", "Видео", 0.3, "#E91E63"], ["text", "Текст", 0.2, "#4CAF50"], ["other", "Другое", 0.1, "#FFC107"]];

/** Порт OptimizationScreen: размер кэша браузера (Cache Storage + локальные данные), выборочная очистка */
export function OptimizationScreen({ onBack }: { onBack: () => void }) {
  const [total, setTotal] = useState(0); const [sel, setSel] = useState<Set<string>>(new Set()); const [busy, setBusy] = useState(false);
  const measure = async () => { try { setTotal((await navigator.storage?.estimate?.())?.usage ?? 0); } catch { setTotal(0); } };
  useEffect(() => { void measure(); }, []);
  const clear = async () => {
    setBusy(true);
    try {
      if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
      if (sel.has("text") || sel.has("other")) ["search_history", "viewed_posts", "hidden_notifications"].forEach((k) => localStorage.removeItem(k));
      await new Promise((r) => setTimeout(r, 900)); await measure(); toast(`Очищено элементов: ${sel.size}`); setSel(new Set());
    } catch { toast("Не удалось очистить"); }
    setBusy(false);
  };
  return (
    <div className="flex h-full flex-col bg-bg">
      <ScreenHeader title="Оптимизация" onBack={onBack} />
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-24">
        <div className="rounded-[20px] bg-fg/[.07] p-5 text-center"><div className="text-[13px] text-fg/60">Занято приложением</div><div className="text-3xl font-extrabold">{fmtSize(total)}</div>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full">{CATS.map(([id, , p, c]) => <span key={id} style={{ width: `${p * 100}%`, background: c }} />)}</div></div>
        {CATS.map(([id, name, p, c]) => (
          <button key={id} onClick={() => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; })} className="flex w-full items-center gap-4 rounded-2xl bg-surface p-4 text-left">
            <span className="h-10 w-1.5 rounded-full" style={{ background: c }} /><span className="flex-1"><span className="block font-bold">{name}</span><span className="text-xs text-fg/60">{fmtSize(total * p)}</span></span>
            <span className={cn("flex h-6 w-6 items-center justify-center rounded-md border-2 text-sm", sel.has(id) ? "border-primary bg-primary text-onprimary" : "border-fg/40")}>{sel.has(id) && "✓"}</span>
          </button>))}
        <Button loading={busy} disabled={sel.size === 0} className="!bg-danger" onClick={clear}>{`Очистить выбранное (${sel.size})`}</Button>
        <p className="text-center text-xs text-fg/50">Очистка удаляет временные данные браузера. Ваши посты и переписки не затрагиваются.</p>
      </div>
    </div>
  );
}
