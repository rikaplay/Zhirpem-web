"use client";
import { useEffect, useRef, useState } from "react";
import { fallbackWave, fmtTime } from "@/lib/audio";
import { Icon } from "@/components/ui/Icon";
import { WaveformBars, playExclusive } from "@/features/feed/AudioPlayer";
import type { Message } from "@/lib/types";
import { feedImage } from "@/lib/cloudinary";

/** Порт VoiceMessageBubble: кнопка, волна с перемоткой, «текущее / всего» */
export function VoiceMessage({ m, mine }: { m: Message; mine: boolean }) {
  const a = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false); const [pos, setPos] = useState(0); const [dur, setDur] = useState(m.durationMs);
  const bars = m.audioPeaks.length ? m.audioPeaks : fallbackWave(m.mediaUrl).peaks;
  const accent = mine ? "#fff" : "rgb(var(--primary))";
  useEffect(() => () => { a.current?.pause(); }, []);
  const ensure = () => {
    if (a.current) return a.current;
    const el = new Audio(m.mediaUrl); el.preload = "metadata";
    el.ontimeupdate = () => setPos(el.currentTime * 1000);
    el.onloadedmetadata = () => Number.isFinite(el.duration) && el.duration > 0 && setDur(el.duration * 1000);
    el.onplay = () => setPlaying(true); el.onpause = () => setPlaying(false); el.onended = () => { el.currentTime = 0; setPlaying(false); setPos(0); };
    return (a.current = el);
  };
  const seek = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); const el = ensure(); if (dur > 0) { el.currentTime = (f * dur) / 1000; setPos(f * dur); } };
  return (
    <div className="flex items-center gap-2.5 rounded-[20px] px-3 py-2.5" style={{ background: mine ? "rgb(255 255 255 / .18)" : "rgb(var(--primary) / .10)", color: accent }} onPointerDown={(e) => e.stopPropagation()}>
      <button aria-label={playing ? "Пауза" : "Играть"} className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: accent, color: mine ? "rgb(var(--primary))" : "rgb(var(--on-primary))" }}
        onClick={() => { const el = ensure(); if (el.paused) playExclusive(el); else el.pause(); }}><Icon name={playing ? "pause" : "play"} bold size={26} /></button>
      <div>
        <div className="w-[170px] touch-none" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); }} onPointerMove={(e) => e.buttons && seek(e)}>
          <div style={{ color: accent }}><WaveformBars peaks={bars} progress={dur > 0 ? pos / dur : 0} /></div>
        </div>
        <div className="mt-0.5 text-[11px]" style={{ opacity: 0.7 }}>{playing || pos > 0 ? `${fmtTime(pos)} / ${fmtTime(dur)}` : fmtTime(dur)}</div>
      </div>
    </div>
  );
}

/** Порт VideoMessageBubble: квадрат 180 со скруглением 32, нажатие — играть/пауза, таймер остатка */
export function VideoMessage({ m }: { m: Message }) {
  const v = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false); const [pos, setPos] = useState(0); const [dur, setDur] = useState(m.durationMs);
  return (
    <div className="relative h-[180px] w-[180px] cursor-pointer overflow-hidden rounded-[32px] bg-black" onPointerDown={(e) => e.stopPropagation()}
      onClick={() => { const el = v.current; if (!el) return; if (el.paused) { document.querySelectorAll("video[data-circle]").forEach((x) => (x as HTMLVideoElement).pause()); void el.play(); } else el.pause(); }}>
      <video ref={v} data-circle src={m.mediaUrl} playsInline preload="metadata" className="h-full w-full object-cover"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setPos(0); }}
        onTimeUpdate={(e) => setPos(e.currentTarget.currentTime * 1000)} onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDur(e.currentTarget.duration * 1000)} />
      {!playing && <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white"><Icon name="play" bold size={32} /></span>}
      {dur > 0 && <span className="absolute bottom-2.5 left-2.5 rounded-lg bg-black/50 px-1.5 py-0.5 text-xs text-white">{fmtTime(playing ? Math.max(0, dur - pos) : dur)}</span>}
    </div>
  );
}

/** Выбор вида медиа в пузыре: голосовое / видеокружок / видео / GIF / фото */
export function renderChatMedia(m: Message, mine: boolean) {
  const isVoice = m.kind === "voice" || m.replyToId === "voice" || m.mediaUrl.includes("audio_") || m.mediaUrl.includes(".m4a") || m.mediaType === "AUDIO";
  if (isVoice) return <VoiceMessage m={m} mine={mine} />;
  if (m.mediaType === "VIDEO") return m.kind === "video_square" || m.mediaUrl.includes("video_circle") ? <VideoMessage m={m} /> : <video src={m.mediaUrl} controls playsInline preload="metadata" className="max-h-[400px] w-full bg-black" />;
  /* eslint-disable-next-line @next/next/no-img-element */
  return <img src={m.mediaType === "GIF" ? m.mediaUrl : feedImage(m.mediaUrl, 700) ?? m.mediaUrl} alt="" className="max-h-[400px] w-full object-cover" loading="lazy" />;
}
