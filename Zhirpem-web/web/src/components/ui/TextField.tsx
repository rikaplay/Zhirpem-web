"use client";
import { useId } from "react";
import { cn } from "@/lib/cn";

// Material3 TextField (filled): подпись всплывает над текстом
export function TextField({ label, className, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return (
    <div className={cn("relative", className)}>
      <input
        id={id}
        placeholder=" "
        {...p}
        className="peer h-14 w-full rounded-t-xl border-b-2 border-fg/30 bg-fg/[.07] px-4 pt-5 text-base text-fg outline-none transition-colors focus:border-primary"
      />
      <label
        htmlFor={id}
        className="pointer-events-none absolute left-4 top-1 text-xs text-fg/60 transition-all
          peer-placeholder-shown:top-4 peer-placeholder-shown:text-base
          peer-focus:top-1 peer-focus:text-xs peer-focus:text-primary"
      >
        {label}
      </label>
    </div>
  );
}
