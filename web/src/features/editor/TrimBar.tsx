"use client";
import { useEffect, useRef, useState } from "react";

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const MIN = 1; // минимальная длина отрывка, секунды

/** Кадры для полосы обрезки: отдельный video, чтобы не дёргать превью */
function useThumbs(url: string, duration: number) {
  const [thumbs, setThumbs] = useState<string[]>([]);
  useEffect(() => {
    let dead = false;
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    const c = document.createElement("canvas");
    (async () => {
      await new Promise((ok) => { v.onloadeddata = ok; setTimeout(ok, 3000); });
      const out: string[] = [];
      for (let i = 0; i < 8 && !dead && v.videoWidth; i++) {
        await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 1500); v.currentTime = (duration * (i + .5)) / 8; });
        c.height = 96; c.width = (96 * v.videoWidth) / v.videoHeight;
        c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
        out.push(c.toDataURL("image/jpeg", .6));
        if (!dead) setThumbs([...out]);
      }
    })();
    return () => { dead = true; v.removeAttribute("src"); v.load(); };
  }, [url, duration]);
  return thumbs;
}

export function TrimBar({ url, duration, value, time, onChange, onSeek }: { url: string; duration: number; value: [number, number]; time: number; onChange: (v: [number, number]) => void; onSeek: (t: number) => void }) {
  const bar = useRef<HTMLDivElement>(null); const drag = useRef<0 | 1 | null>(null);
  const thumbs = useThumbs(url, duration);
  const [a, b] = value; const pct = (t: number) => `${(t / duration) * 100}%`;
  const at = (x: number) => { const r = bar.current!.getBoundingClientRect(); return Math.min(1, Math.max(0, (x - r.left) / r.width)) * duration; };
  const move = (x: number) => {
    if (drag.current === null) return;
    const t = at(x);
    const next: [number, number] = drag.current === 0 ? [Math.min(t, b - MIN), b] : [a, Math.max(t, a + MIN)];
    onChange(next); onSeek(next[drag.current]);
  };
  return (
    <div className="px-6">
      <div ref={bar} className="relative h-12 touch-none select-none"
        onPointerDown={(e) => { const t = at(e.clientX); drag.current = Math.abs(t - a) < Math.abs(t - b) ? 0 : 1; e.currentTarget.setPointerCapture(e.pointerId); move(e.clientX); }}
        onPointerMove={(e) => move(e.clientX)} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <div className="flex h-full overflow-hidden rounded-md bg-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {thumbs.map((s, i) => <img key={i} src={s} alt="" draggable={false} className="h-full min-w-0 flex-1 object-cover" />)}
        </div>
        <div className="absolute inset-y-0 left-0 bg-black/70" style={{ width: pct(a) }} />
        <div className="absolute inset-y-0 right-0 bg-black/70" style={{ width: pct(duration - b) }} />
        <div className="absolute inset-y-0 border-y-2 border-primary" style={{ left: pct(a), width: pct(b - a) }}>
          <span className="absolute inset-y-[-2px] -left-3 w-3 rounded-l-md bg-primary" />
          <span className="absolute inset-y-[-2px] -right-3 w-3 rounded-r-md bg-primary" />
        </div>
        <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: pct(Math.min(b, Math.max(a, time))) }} />
      </div>
      <p className="mt-1 text-center text-xs text-white/70">{fmt(a)} – {fmt(b)}, длина {fmt(b - a)}</p>
    </div>
  );
}
