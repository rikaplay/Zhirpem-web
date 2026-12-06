"use client";
import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useGlassAlpha, usePref } from "@/lib/prefs";
import { useRecordingActive } from "@/lib/recording";
import type { UserDoc } from "@/lib/types";

interface Props {
  open: boolean; onOpen: () => void; onClose: () => void;
  username: string; name: string; profile: UserDoc | null;
  onProfile: () => void; onSettings: () => void; onBookmarks: () => void; onCommunities: () => void;
  onStats: () => void; onLeaderboard: () => void; onSwitchAccount: () => void; onLogout: () => void;
}
const W = 320;

/** Порт ModalNavigationDrawer: ширина 320, отступы 16, радиус 32, жест свайпа от левого края (выключен при записи) */
export function Drawer(p: Props) {
  const [glass] = usePref("glass_enabled");
  const alpha = useGlassAlpha();
  const recording = useRecordingActive();
  const [dx, setDx] = useState<number | null>(null); // смещение панели при перетаскивании (px, 0 = открыта, -W = закрыта)
  const start = useRef<{ x: number; open: boolean } | null>(null);

  const offset = dx ?? (p.open ? 0 : -(W + 16));
  const progress = Math.max(0, Math.min(1, 1 + offset / (W + 16)));

  const down = (e: React.PointerEvent, wasOpen: boolean) => {
    if (recording && !wasOpen) return;
    start.current = { x: e.clientX, open: wasOpen };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (!start.current) return;
    const d = e.clientX - start.current.x;
    setDx(Math.max(-(W + 16), Math.min(0, (start.current.open ? 0 : -(W + 16)) + d)));
  };
  const up = () => {
    if (!start.current) return;
    const o = dx ?? offset;
    start.current = null; setDx(null);
    (o > -(W + 16) / 2 ? p.onOpen : p.onClose)();
  };

  const items: [string, string, () => void][] = [
    ["user", "Мой Профиль", p.onProfile], ["settings", "Настройки", p.onSettings], ["bookmark", "Закладки", p.onBookmarks],
    ["group", "Сообщества", p.onCommunities], ["stats", "Статистика", p.onStats], ["trophy", "Рейтинг", p.onLeaderboard],
  ];
  const dragging = dx !== null;

  return (<>
    {/* зона жеста у левого края */}
    {!p.open && <div className="absolute inset-y-0 left-0 z-40 w-5 touch-pan-y" onPointerDown={(e) => down(e, false)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />}
    {/* затемнение */}
    <div className="absolute inset-0 z-40 bg-black" onClick={p.onClose}
      style={{ opacity: progress * 0.5, pointerEvents: p.open || dragging ? "auto" : "none", transition: dragging ? "none" : "opacity .3s ease" }} />
    <aside
      className="absolute bottom-4 left-4 top-4 z-50 flex flex-col overflow-hidden rounded-[32px] p-6"
      style={{
        width: W, transform: `translateX(${offset}px)`, transition: dragging ? "none" : "transform .35s cubic-bezier(.2,.8,.2,1)",
        background: glass ? `rgb(var(--surface) / ${alpha})` : "rgb(var(--surface))",
        border: "1px solid rgb(var(--glass) / .15)",
        backdropFilter: glass ? "blur(20px) saturate(1.5)" : undefined, WebkitBackdropFilter: glass ? "blur(20px) saturate(1.5)" : undefined,
        touchAction: "pan-y",
      }}
      onPointerDown={(e) => p.open && down(e, true)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="flex h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-2xl bg-primary/20 text-2xl font-bold text-primary">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.profile?.avatarUrl ? <img src={p.profile.avatarUrl} alt="Аватар" className="h-full w-full object-cover" /> : (p.profile?.name || p.name).slice(0, 1).toUpperCase()}
      </div>
      <div className="mt-4 text-[22px] font-extrabold">{p.profile?.name || p.name}</div>
      <div className="text-[15px] text-fg/60">@{p.username}</div>
      <hr className="my-4 border-fg/10" />
      <nav className="flex flex-col gap-2">
        {items.map(([icon, label, fn]) => (
          <button key={label} className="tap flex items-center gap-4 rounded-2xl px-4 py-3.5 text-left hover:bg-fg/5"
            onClick={() => { p.onClose(); fn(); }}>
            <Icon name={icon} size={24} className="text-fg/80" />
            <span className="text-[17px] font-medium">{label}</span>
          </button>
        ))}
      </nav>
      <div className="flex-1" />
      <button className="tap h-[50px] rounded-2xl border border-fg/25 font-bold text-primary" onClick={() => { p.onClose(); p.onSwitchAccount(); }}>
        Сменить аккаунт
      </button>
      <button className="tap mt-2.5 h-[50px] rounded-2xl font-bold"
        style={{ background: "var(--error-container, rgb(147 0 10))", color: "rgb(var(--error))" }} onClick={p.onLogout}>
        Выйти из аккаунта
      </button>
    </aside>
  </>);
}
