"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { fmtTime } from "@/lib/audio";

// Только один трек играет одновременно (AudioPlaybackCoordinator)
let stopCurrent: (() => void) | null = null;
/** Запускает трек, останавливая другой играющий (голосовые в чате и аудиопосты) */
export function playExclusive(a: HTMLAudioElement) { stopCurrent?.(); stopCurrent = () => a.pause(); void a.play(); }

export function WaveformBars({ peaks, progress }: { peaks: number[]; progress: number }) {
  return (
    <div className="flex h-10 w-full items-center gap-[2px]">
      {peaks.map((p, i) => (
        <span key={i} className="flex-1 rounded-full bg-primary transition-opacity"
          style={{ height: `${Math.max(8, p)}%`, opacity: i / peaks.length < progress ? 1 : 0.28 }} />
      ))}
    </div>
  );
}

/** Порт AudioPostPlayer: кнопка play/pause 48, название, волна с перемоткой, время */
export function AudioPlayer({ url, peaks, title, durationHintMs }: { url: string; peaks: number[]; title: string; durationHintMs: number }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(durationHintMs);
  const bars = peaks.length ? peaks : Array.from({ length: 64 }, (_, i) => 30 + ((i * 37) % 60));

  useEffect(() => () => { audio.current?.pause(); if (stopCurrent && audio.current) stopCurrent = null; }, []);
  const ensure = () => {
    if (audio.current) return audio.current;
    const a = new Audio(url); a.preload = "metadata";
    a.ontimeupdate = () => setPos(a.currentTime * 1000);
    a.onloadedmetadata = () => Number.isFinite(a.duration) && setDur(a.duration * 1000);
    a.onplay = () => setPlaying(true); a.onpause = () => setPlaying(false);
    a.onended = () => { setPlaying(false); setPos(0); };
    return (audio.current = a);
  };
  const toggle = () => {
    const a = ensure();
    if (a.paused) { stopCurrent?.(); stopCurrent = () => a.pause(); void a.play(); } else a.pause();
  };
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const a = ensure(); if (dur > 0) { a.currentTime = (f * dur) / 1000; setPos(f * dur); }
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-primary/[.08] p-3">
      <button onClick={toggle} aria-label={playing ? "Пауза" : "Играть"} className="tap flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-onprimary">
        <Icon name={playing ? "pause" : "play"} bold size={28} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-[13px] text-primary"><Icon name="music" size={14} /><span className="truncate">{title || "Аудио"}</span></div>
        <div className="mt-1.5 touch-none" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); }}
          onPointerMove={(e) => e.buttons && seek(e)}>
          <WaveformBars peaks={bars} progress={dur > 0 ? pos / dur : 0} />
        </div>
        <div className="mt-1 text-[11px] text-fg/60">{dur > 0 ? `${fmtTime(pos)} / ${fmtTime(dur)}` : fmtTime(pos)}</div>
      </div>
    </div>
  );
}
