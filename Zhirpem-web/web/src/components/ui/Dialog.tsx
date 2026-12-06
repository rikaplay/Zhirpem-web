"use client";
import { cn } from "@/lib/cn";

// AlertDialog: затемнение + карточка с анимацией pop
export function Dialog({ title, children, actions, onDismiss }:
  { title: string; children: React.ReactNode; actions: React.ReactNode; onDismiss: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={onDismiss}
      style={{ background: "rgba(0,0,0,.55)" }}>
      <div className={cn("w-full max-w-sm rounded-[28px] bg-surface p-6 animate-pop")} onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-2xl font-normal">{title}</h2>
        <div className="flex flex-col gap-3">{children}</div>
        <div className="mt-6 flex justify-end gap-2">{actions}</div>
      </div>
    </div>
  );
}
