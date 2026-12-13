"use client";
import { Icon } from "./Icon";
import { Button } from "./Button";
import { cn } from "@/lib/cn";

/** Единое пустое состояние: иконка, заголовок, пояснение, необязательное действие */
export function EmptyState({ icon = "folder", title, text, actionLabel, onAction, className }:
  { icon?: string; title: string; text?: string; actionLabel?: string; onAction?: () => void; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-8 py-14 text-center animate-fade-in", className)}>
      <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-primary/12 text-primary"><Icon name={icon} size={30} /></span>
      <h3 className="text-lg font-bold">{title}</h3>
      {text && <p className="max-w-xs text-sm text-fg/60">{text}</p>}
      {actionLabel && onAction && <Button variant="tonal" className="mt-3" onClick={onAction}>{actionLabel}</Button>}
    </div>
  );
}

/** Ошибка загрузки с повтором */
export function ErrorState({ text = "Не удалось загрузить", onRetry, className }:
  { text?: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center gap-2 px-8 py-14 text-center animate-fade-in", className)}>
      <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-danger/15 text-danger"><Icon name="refresh" size={30} /></span>
      <h3 className="text-lg font-bold">Что-то пошло не так</h3>
      <p className="max-w-xs text-sm text-fg/60">{text}</p>
      {onRetry && <Button variant="tonal" className="mt-3" onClick={onRetry}>Повторить</Button>}
    </div>
  );
}
