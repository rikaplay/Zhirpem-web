"use client";
import { Icon } from "@/components/ui/Icon";

/** Временная заглушка экрана: заменяется настоящим экраном на указанном этапе (см. PORTING.md) */
export function ScreenStub({ title, stage, onBack }: { title: string; stage: number; onBack?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-bg">
      {onBack && (
        <header className="flex h-14 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]">
          <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
          <h1 className="text-xl font-bold">{title}</h1>
        </header>
      )}
      <div className="flex flex-1 items-center justify-center p-8 text-center text-fg/50">
        {title}: экран появится на этапе {stage}
      </div>
    </div>
  );
}
