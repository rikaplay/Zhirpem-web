"use client";
import { Icon } from "@/components/ui/Icon";
import { useGlassAlpha, usePref } from "@/lib/prefs";

/** GlassFloatingActionButton: круг 56dp, внизу справа (bottom 96, end 20), иконка + 24dp */
export function Fab({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  const [glass] = usePref("glass_enabled");
  const alpha = useGlassAlpha();
  return (
    <button
      onClick={onClick}
      aria-label="Создать"
      tabIndex={visible ? 0 : -1}
      className="absolute z-30 flex h-14 w-14 items-center justify-center rounded-full text-primary active:scale-90"
      style={{
        right: 20, bottom: "calc(96px + env(safe-area-inset-bottom))",
        transform: visible ? "scale(1)" : "scale(.6)", opacity: visible ? 1 : 0, pointerEvents: visible ? "auto" : "none",
        transition: "transform .3s cubic-bezier(.34,1.4,.5,1), opacity .25s ease",
        background: glass ? `rgb(var(--primary) / ${alpha * 0.65})` : "rgb(var(--primary) / .25)",
        border: "1px solid rgb(255 255 255 / .15)",
        backdropFilter: glass ? "blur(12px)" : undefined, WebkitBackdropFilter: glass ? "blur(12px)" : undefined,
        boxShadow: "0 6px 20px rgb(0 0 0 / .3)",
      }}>
      <Icon name="plus" size={24} />
    </button>
  );
}
