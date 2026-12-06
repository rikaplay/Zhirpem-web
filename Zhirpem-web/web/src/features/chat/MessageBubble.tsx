"use client";
import { useRef, useState } from "react";
import { doc, updateDoc, deleteDoc, deleteField } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { vibrate } from "@/lib/prefs";
import type { Message } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

const THEME_COLOR: Record<string, string> = { BLUE: "#2196F3", GREEN: "#4CAF50", PURPLE: "#9C27B0", ORANGE: "#FF9800" };
const fmt = (ts: number) => new Date(ts).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

export function DateHeader({ ts }: { ts: number }) {
  const d = new Date(ts), now = new Date(), y = new Date(); y.setDate(y.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const text = same(d, now) ? "Сегодня" : same(d, y) ? "Вчера" : d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  return (
    <div className="relative my-3 flex justify-center">
      <hr className="absolute top-1/2 w-full border-fg/10" />
      <span className="relative rounded-xl bg-surface/80 px-3 py-1 text-[11px] text-fg/70">{text}</span>
    </div>
  );
}

export interface BubbleProps {
  m: Message; me: string; chatId: string; theme: string; forwardedName?: string;
  renderMedia?: (m: Message) => React.ReactNode;
  onLongPress: (m: Message) => void; onReply: (m: Message) => void; onReplyClick: (id: string) => void; onOpenForwarded: (postId: string) => void;
}

/** Порт MessageBubble: свайп вправо — ответ, долгое нажатие — меню, реакции, ✓/✓✓ у своих */
export function MessageBubble({ m, me, chatId, theme, forwardedName, renderMedia, onLongPress, onReply, onReplyClick, onOpenForwarded }: BubbleProps) {
  const mine = m.senderId === me;
  const [dx, setDx] = useState(0); const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null); const haptic = useRef(false); const timer = useRef<ReturnType<typeof setTimeout>>(); const decided = useRef<"h" | "v" | null>(null);
  const TH = 50;
  const bubble = mine ? THEME_COLOR[theme] ?? "rgb(var(--primary))" : "rgb(var(--surface))";
  const fg = mine ? "#fff" : "rgb(var(--on-surface))";

  const down = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY }; decided.current = null;
    timer.current = setTimeout(() => { if (start.current) { vibrate(25); onLongPress(m); start.current = null; setDx(0); } }, 450);
  };
  const move = (e: React.PointerEvent) => {
    if (!start.current) return;
    const ax = e.clientX - start.current.x, ay = e.clientY - start.current.y;
    if (!decided.current && (Math.abs(ax) > 8 || Math.abs(ay) > 8)) { decided.current = Math.abs(ax) > Math.abs(ay) ? "h" : "v"; clearTimeout(timer.current); }
    if (decided.current === "h") {
      setDragging(true); const v = Math.max(0, Math.min(TH * 1.5, ax)); setDx(v);
      if (v >= TH && !haptic.current) { vibrate(20); haptic.current = true; } else if (v < TH) haptic.current = false;
    }
  };
  const end = () => { clearTimeout(timer.current); if (dx >= TH) onReply(m); start.current = null; setDragging(false); setDx(0); haptic.current = false; };

  const reactions = Object.values(m.reactions).reduce<Record<string, string[]>>((a, e) => ((a[e] = a[e] || []), a), {});
  const grouped = Object.entries(m.reactions).reduce<Record<string, string[]>>((a, [u, e]) => { (a[e] = a[e] || []).push(u); return a; }, {});
  void reactions;
  const toggle = (emoji: string) => {
    const ref = doc(db, "chats", chatId, "messages", m.id);
    void updateDoc(ref, { [`reactions.${me}`]: m.reactions[me] === emoji ? deleteField() : emoji });
  };
  const isShortLink = (m.forwardedPostId ?? "").startsWith("short:");

  return (
    <div id={`msg-${m.id}`} className={cn("relative flex", mine ? "justify-end" : "justify-start")}>
      {dx > 0 && <span className="absolute left-2 top-1/2 -translate-y-1/2 text-primary" style={{ opacity: Math.min(1, dx / TH) }}><Icon name="reply" size={24} /></span>}
      <div className={cn("flex max-w-[85%] flex-col", mine ? "items-end" : "items-start")} style={{ transform: `translateX(${dx}px)`, transition: dragging ? "none" : "transform .25s cubic-bezier(.34,1.4,.5,1)", touchAction: "pan-y" }}
        onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => { e.preventDefault(); onLongPress(m); }}>
        <div className="max-w-[300px] select-none rounded-2xl p-2" style={{ background: bubble, color: fg, borderBottomRightRadius: mine ? 4 : 16, borderBottomLeftRadius: mine ? 16 : 4 }}>
          {m.replyToId && m.replyToText && (
            <button className="mb-1.5 flex w-full overflow-hidden rounded-lg bg-gray-500/10 text-left" onClick={() => onReplyClick(m.replyToId!)}>
              <span className="w-1 bg-primary" />
              <span className="min-w-0 p-2"><span className="block text-xs font-bold text-primary">Ответ</span>
                <span className="line-clamp-2 block text-[13px]" style={{ opacity: 0.7 }}>{m.replyToText}</span></span>
            </button>
          )}
          {m.forwardedFrom && <div className="mb-1 text-xs" style={{ opacity: 0.7, color: mine ? "#fff" : "rgb(var(--primary))" }}>Переслано от {forwardedName || m.forwardedFrom}</div>}
          {m.forwardedPostId && (
            <button className="mb-1.5 block w-full rounded-lg p-2 text-left text-sm font-medium" style={{ background: mine ? "rgb(255 255 255 / .2)" : "rgb(var(--primary) / .1)", color: mine ? "#fff" : "rgb(var(--primary))" }}
              onClick={() => onOpenForwarded(m.forwardedPostId!)}>{isShortLink ? "🎬 Видео ZHIRPEM Shorts" : "🔗 Пересланный пост"}</button>
          )}
          {m.mediaUrl && <div className={cn("overflow-hidden rounded-xl", m.text && "mb-2")}>{renderMedia?.(m)}</div>}
          {m.text && <p className="whitespace-pre-wrap break-words px-1 py-0.5 text-base">{m.text}</p>}
          {Object.keys(grouped).length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {Object.entries(grouped).map(([emoji, users]) => (
                <button key={emoji} onClick={(e) => { e.stopPropagation(); toggle(emoji); }} onPointerDown={(e) => e.stopPropagation()}
                  className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs" style={{ background: users.includes(me) ? "rgb(var(--primary) / .3)" : mine ? "rgb(255 255 255 / .2)" : "rgb(var(--on-surface) / .1)" }}>
                  {emoji}{users.length > 1 && <span>{users.length}</span>}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-end gap-1 px-1 pt-0.5 text-[10px]" style={{ opacity: 0.7 }}>
            {fmt(m.timestamp)}
            {mine && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {m.isRead ? <><path d="M2 12.5 6.5 17 15 7.5" /><path d="M10 14.5 12.5 17 21 7.5" /></> : <path d="M5 12.5 10 17.5 19 7" />}
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
export { deleteDoc };
