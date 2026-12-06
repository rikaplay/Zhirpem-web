"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useGlassAlpha, usePref, vibrate } from "@/lib/prefs";
import type { MainTab } from "./NavContext";

// Порт FluidSwipeBottomBar: 5 иконок, «пузырь»-линза едет за пальцем (spring), при нажатии растёт 46→52
const ITEMS: { icon: string; label: string; tab: MainTab }[] = [
  { icon: "home", label: "Главная", tab: "feed" },
  { icon: "search", label: "Поиск", tab: "search" },
  { icon: "shorts", label: "Shorts", tab: "shorts" },
  { icon: "bell", label: "Уведомления", tab: "notifications" },
  { icon: "chat", label: "Сообщения", tab: "chats_list" },
];
const SPRING_SLOW = "cubic-bezier(.34,1.35,.5,1)";

export function BottomBar({ selected, onSelect }: { selected: MainTab | null; onSelect: (t: MainTab) => void }) {
  const [glass] = usePref("glass_enabled");
  const alpha = useGlassAlpha();
  const ref = useRef<HTMLDivElement>(null);
  const [dragX, setDragX] = useState<number | null>(null);
  const [pressing, setPressing] = useState(false);
  const lastIdx = useRef(-1);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const selIdx = ITEMS.findIndex((i) => i.tab === selected);
  const idxAt = (x: number) => {
    const w = ref.current?.clientWidth ?? 1;
    return Math.max(0, Math.min(ITEMS.length - 1, Math.floor((x / w) * ITEMS.length)));
  };
  const active = dragX !== null ? idxAt(dragX) : selIdx;
  const segPx = w / ITEMS.length;
  const size = pressing ? 52 : 46;
  // центр пузыря: за пальцем во время перетаскивания, иначе по центру выбранной вкладки
  const centerX = dragX !== null ? Math.max(segPx / 2, Math.min(w - segPx / 2, dragX)) : (active + 0.5) * segPx;

  const onDown = (e: React.PointerEvent) => {
    ref.current?.setPointerCapture(e.pointerId);
    const x = e.clientX - ref.current!.getBoundingClientRect().left;
    setPressing(true); setDragX(x); lastIdx.current = idxAt(x);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pressing) return;
    const x = e.clientX - ref.current!.getBoundingClientRect().left;
    setDragX(x);
    const i = idxAt(x);
    if (i !== lastIdx.current) { vibrate(6); lastIdx.current = i; } // haptic TextHandleMove
  };
  const onUp = () => {
    if (dragX !== null) onSelect(ITEMS[idxAt(dragX)].tab);
    setPressing(false); setDragX(null);
  };

  const bg = glass ? `rgb(var(--surface) / ${Math.min(1, alpha + 0.15)})` : "rgb(var(--surface))";

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-4 pb-[calc(12px+env(safe-area-inset-bottom))]">
      <div
        ref={ref}
        className="pointer-events-auto relative mx-auto h-16 max-w-xl touch-none select-none rounded-full"
        style={{
          background: bg,
          border: glass ? "1px solid rgb(var(--glass) / .15)" : undefined,
          backdropFilter: glass ? "blur(20px) saturate(1.5)" : undefined,
          WebkitBackdropFilter: glass ? "blur(20px) saturate(1.5)" : undefined,
          boxShadow: "0 8px 30px rgb(0 0 0 / .25)",
        }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { setPressing(false); setDragX(null); }}
      >
        {active !== -1 && w > 0 && (
          <div className="absolute top-1/2 rounded-full"
            style={{
              width: size, height: size, marginTop: -size / 2, left: centerX - size / 2,
              transition: `left ${dragX !== null ? ".18s" : ".55s"} ${SPRING_SLOW}, width .4s ${SPRING_SLOW}, height .4s ${SPRING_SLOW}, margin-top .4s ${SPRING_SLOW}`,
              border: "2px solid transparent",
              background: "radial-gradient(circle, transparent 55%, rgb(255 255 255 / .14) 100%) padding-box, linear-gradient(135deg, rgb(255 255 255 / .8), rgb(255 255 255 / .1) 50%, rgb(255 255 255 / .4)) border-box",
              backdropFilter: glass ? "blur(6px) brightness(1.15)" : undefined,
              WebkitBackdropFilter: glass ? "blur(6px) brightness(1.15)" : undefined,
            }} />
        )}
        <div className="relative flex h-full items-center justify-around">
          {ITEMS.map((it, i) => {
            const on = i === active;
            return (
              <button key={it.tab} aria-label={it.label} tabIndex={-1}
                className="flex h-full flex-1 items-center justify-center"
                style={{
                  color: on ? "rgb(var(--primary))" : "rgb(128 128 128 / .5)",
                  transform: `scale(${on ? (glass ? 1.12 : 1.25) : 1})`,
                  transition: `transform .45s ${SPRING_SLOW}, color .3s ease`,
                }}>
                <Icon name={it.icon} bold={on} size={26} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
