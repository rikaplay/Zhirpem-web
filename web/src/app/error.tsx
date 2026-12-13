"use client";
import { ErrorState } from "@/components/ui/States";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <div className="flex min-h-[100dvh] items-center justify-center bg-bg text-fg"><ErrorState text="Приложение столкнулось с ошибкой" onRetry={reset} /></div>;
}
