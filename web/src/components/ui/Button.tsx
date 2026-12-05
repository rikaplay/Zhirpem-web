"use client";
import { cn } from "@/lib/cn";

type Variant = "filled" | "text" | "tonal";
export function Button({ variant = "filled", className, loading, children, ...p }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || loading}
      className={cn(
        "tap inline-flex items-center justify-center font-bold transition-opacity disabled:opacity-40",
        variant === "filled" && "h-[54px] w-full rounded-2xl bg-primary text-onprimary text-base",
        variant === "tonal" && "h-11 rounded-2xl bg-primary/15 px-5 text-primary",
        variant === "text" && "h-10 rounded-xl px-3 text-primary font-medium",
        className
      )}
    >
      {loading ? <Spinner className="h-5 w-5" /> : children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("animate-spin text-primary", className)} fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity=".25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
