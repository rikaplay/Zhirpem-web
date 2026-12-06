"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { vibrate } from "@/lib/prefs";
import type { Recorder } from "./useRecorder";

const LOCK_PX = 72, CANCEL_PX = 96, HOLD_MS = 350;
export const fmtTimer = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** Кнопка записи как в Telegram: тап — переключить «голосовое / видео», удержание — запись, вверх — замок, влево — отмена */
export function RecordButton({ rec }: { rec: Recorder }) {
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const st = useRef<{ x: number; y: number; timer?: ReturnType<typeof setTimeout>; started: boolean; id: number } | null>(null);
  const recording = rec.state !== "IDLE";
  const lockProgress = Math.min(1, Math.max(0, -drag.y / LOCK_PX));

  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (rec.state === "LOCKED") { rec.finish(true); return; }
    st.current = { x: e.clientX, y: e.clientY, started: false, id: e.pointerId };
    st.current.timer = setTimeout(async () => { if (!st.current) return; st.current.started = true; vibrate(25); const ok = await rec.start(); if (!ok) st.current = null; }, HOLD_MS);
  };
  const move = (e: React.PointerEvent) => {
    const s = st.current; if (!s?.started || rec.state !== "HOLDING") return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y; setDrag({ x: dx, y: dy });
    if (-dy > LOCK_PX) { vibrate(25); rec.lock(); setDrag({ x: 0, y: 0 }); }
    else if (-dx > CANCEL_PX) { vibrate(25); rec.finish(false); st.current = null; setDrag({ x: 0, y: 0 }); }
  };
  const up = () => {
    const s = st.current; st.current = null; setDrag({ x: 0, y: 0 });
    if (!s) return; clearTimeout(s.timer);
    if (!s.started) { rec.setMode(rec.mode === "AUDIO" ? "VIDEO" : "AUDIO"); return; } // короткое нажатие
    if (rec.state === "HOLDING") rec.finish(true);
  };
  useEffect(() => () => clearTimeout(st.current?.timer), []);

  return (
    <div className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center">
      {rec.state === "HOLDING" && (
        <div className="absolute left-1/2 flex h-[88px] w-11 -translate-x-1/2 flex-col items-center justify-center rounded-[22px] bg-surface shadow-lg" style={{ top: -92, transform: `translate(-50%, ${Math.max(-LOCK_PX, Math.min(0, drag.y)) * 0.6}px)` }}>
          <Icon name="lock" size={22} className={lockProgress > 0.6 ? "text-primary" : ""} />
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" style={{ opacity: 0.5 * (1 - lockProgress) }}><path d="m6 15 6-6 6 6" /></svg>
        </div>
      )}
      <button aria-label={rec.mode === "AUDIO" ? "Голосовое сообщение" : "Видеосообщение"} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="flex touch-none select-none items-center justify-center rounded-full text-white transition-all duration-200"
        style={{ width: recording ? 68 : 48, height: recording ? 68 : 48, background: recording ? "rgb(var(--error))" : "rgb(var(--primary))", color: recording ? "#fff" : "rgb(var(--on-primary))", transform: `translate(${Math.min(0, drag.x) * 0.3}px, ${Math.min(0, drag.y) * 0.3}px)` }}>
        <Icon name={rec.state === "LOCKED" ? "send" : rec.mode === "AUDIO" ? "mic" : "video"} size={recording ? 30 : 24} bold />
      </button>
    </div>
  );
}

/** Строка записи вместо поля ввода: пульсирующая точка, таймер, подсказка / живая волна */
export function RecordingStrip({ rec }: { rec: Recorder }) {
  return (
    <div className="flex h-14 flex-1 items-center gap-2 rounded-3xl bg-fg/[.07] px-3 animate-fade-in">
      {rec.state === "LOCKED" && <button onClick={() => rec.finish(false)} aria-label="Удалить запись" className="tap text-danger"><Icon name="trash" size={22} /></button>}
      <span className="h-2.5 w-2.5 rounded-full bg-danger" style={{ animation: "rec-dot 1s ease-in-out infinite" }} />
      <span className="text-base font-bold tabular-nums">{fmtTimer(rec.elapsed)}</span>
      {rec.state === "HOLDING" ? <span className="ml-1 truncate text-sm text-fg/60">‹  Влево — отмена</span>
        : rec.mode === "AUDIO" ? <div className="flex h-7 min-w-0 flex-1 items-center gap-[2px]">{rec.live.map((p, i) => <span key={i} className="flex-1 rounded-full bg-primary" style={{ height: `${Math.max(10, p)}%` }} />)}</div>
        : <span className="truncate text-xs text-fg/60">Видеосообщение · можно переключить камеру</span>}
    </div>
  );
}

/** Предпросмотр записи видеосообщения (VideoRecordOverlay): квадрат 250, таймер, пауза, смена камеры */
export function VideoRecordOverlay({ rec }: { rec: Recorder }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (v.current && rec.previewStream) { v.current.srcObject = rec.previewStream; void v.current.play().catch(() => {}); } }, [rec.previewStream]);
  return (
    <div className="pointer-events-none fixed inset-0 z-[65] flex flex-col items-center justify-center bg-black/30 animate-fade-in" style={{ backdropFilter: "blur(4px)" }}>
      <div className="relative h-[250px] w-[250px] overflow-hidden rounded-[32px] bg-black shadow-2xl animate-pop">
        <video ref={v} muted playsInline className="h-full w-full object-cover" />
        <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-1.5 rounded-xl bg-black/50 px-2.5 py-1 text-sm text-white">
          <span className="h-2 w-2 rounded-full" style={{ background: rec.paused ? "gray" : "red" }} />{fmtTimer(rec.elapsed)}
        </div>
      </div>
      <div className="pointer-events-auto mt-4 flex gap-4">
        <button onClick={rec.togglePause} aria-label={rec.paused ? "Продолжить" : "Пауза"} className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white"><Icon name={rec.paused ? "play" : "pause"} bold size={26} /></button>
        <button onClick={() => void rec.flip()} aria-label="Сменить камеру" className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white"><Icon name="flip" size={26} /></button>
      </div>
    </div>
  );
}
