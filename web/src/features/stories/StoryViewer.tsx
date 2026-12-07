"use client";
import { useEffect, useRef, useState } from "react";
import { avatarUrl, feedImage } from "@/lib/cloudinary";
import { deleteStory, markStoryViewed, type StoryGroup } from "@/lib/stories";
import { toast } from "@/lib/toast";
import { Portal } from "@/components/ui/Portal";
import { Icon } from "@/components/ui/Icon";

const IMG_MS = 5000;
const ago = (ts: number) => { const m = Math.floor((Date.now() - ts) / 60000); return m < 1 ? "только что" : m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч`; };

/** Полноэкранный просмотр: сегменты прогресса, тап слева/справа, удержание — пауза, свайп вниз — закрыть */
export function StoryViewer({ groups, startGroup, me, onClose }: { groups: StoryGroup[]; startGroup: number; me: string; onClose: () => void }) {
  const [gi, setGi] = useState(startGroup);
  const [si, setSi] = useState(() => { const i = groups[startGroup]?.stories.findIndex((s) => !s.viewers.includes(me)) ?? 0; return i < 0 ? 0 : i; });
  const [paused, setPaused] = useState(false); const [sheet, setSheet] = useState(false);
  const [progress, setProgress] = useState(0); const [confirmDel, setConfirmDel] = useState(false);
  const elapsed = useRef(0); const video = useRef<HTMLVideoElement>(null);
  const g = groups[gi]; const idx = g ? Math.min(si, g.stories.length - 1) : 0; const story = g?.stories[idx];
  const mine = !!g?.isMe;

  const next = () => { if (!g) return onClose(); if (idx < g.stories.length - 1) setSi(idx + 1); else if (gi < groups.length - 1) { setGi(gi + 1); setSi(0); } else onClose(); };
  const prev = () => { if (idx > 0) setSi(idx - 1); else if (gi > 0) { setGi(gi - 1); setSi(groups[gi - 1].stories.length - 1); } else { elapsed.current = 0; setProgress(0); if (video.current) video.current.currentTime = 0; } };
  const nextRef = useRef(next); nextRef.current = next;

  // если истории исчезли (удалили/истекли) — закрываем
  useEffect(() => { if (!g || !story) onClose(); }, [g, story]); // eslint-disable-line
  // новая история: сброс прогресса + отметка просмотра
  useEffect(() => {
    elapsed.current = 0; setProgress(0); setConfirmDel(false);
    if (story && !mine) void markStoryViewed(story.id, me);
  }, [story?.id]); // eslint-disable-line
  // таймер для картинок
  useEffect(() => {
    if (!story || story.mediaType !== "IMAGE" || paused || sheet) return;
    let raf = 0, last = performance.now();
    const tick = (t: number) => {
      elapsed.current += t - last; last = t;
      const p = Math.min(1, elapsed.current / IMG_MS); setProgress(p);
      if (p >= 1) { nextRef.current(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [story?.id, paused, sheet]); // eslint-disable-line
  // пауза видео
  useEffect(() => { const v = video.current; if (!v) return; if (paused || sheet) v.pause(); else void v.play().catch(() => {}); }, [paused, sheet, story?.id]);
  // клавиатура
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); else if (e.key === "ArrowRight") nextRef.current(); else if (e.key === "ArrowLeft") prev(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line

  const press = useRef<{ x: number; y: number; t: number; held: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const down = (e: React.PointerEvent) => {
    const p = { x: e.clientX, y: e.clientY, t: Date.now(), held: false, timer: setTimeout(() => { if (press.current) { press.current.held = true; setPaused(true); } }, 180) };
    press.current = p;
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current; press.current = null; if (!p) return; clearTimeout(p.timer);
    const dy = e.clientY - p.y;
    if (p.held) { setPaused(false); if (dy > 120) onClose(); return; }
    if (dy > 90) return onClose();
    const w = (e.currentTarget as HTMLElement).clientWidth; (e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left) < w * 0.3 ? prev() : next();
  };

  if (!g || !story) return null;
  return (
    <Portal>
      <div className="fixed inset-0 z-[90] flex select-none items-center justify-center bg-black animate-fade-in" style={{ touchAction: "none" }}>
        <div className="relative h-full w-full max-w-[480px] overflow-hidden bg-black" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { if (press.current) clearTimeout(press.current.timer); press.current = null; setPaused(false); }}>
          {story.mediaType === "VIDEO"
            ? <video ref={video} key={story.id} src={story.mediaUrl} autoPlay playsInline className="h-full w-full object-contain"
                onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProgress(v.currentTime / v.duration); }} onEnded={next} />
            // eslint-disable-next-line @next/next/no-img-element
            : <img key={story.id} src={feedImage(story.mediaUrl, 1080) ?? story.mediaUrl} alt="" decoding="async" className="h-full w-full object-contain" draggable={false} />}

          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
          <div className="absolute inset-x-0 top-0 flex gap-1 px-2 pt-[calc(env(safe-area-inset-top)+8px)]">
            {g.stories.map((s, i) => (
              <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                <span className="block h-full bg-white" style={{ width: i < idx ? "100%" : i === idx ? `${progress * 100}%` : "0%" }} />
              </span>
            ))}
          </div>
          <div className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+20px)] flex items-center gap-2.5 px-3 text-white" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-white/20 font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {g.avatarUrl ? <img src={avatarUrl(g.avatarUrl, 80) ?? ""} alt="" className="h-full w-full object-cover" /> : g.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-bold">{g.isMe ? "Ваша история" : g.name}</div><div className="text-xs text-white/70">{ago(story.timestamp)}</div></div>
            {mine && (
              <button aria-label="Удалить историю" className="flex h-9 items-center gap-1 rounded-full px-2.5 text-xs" style={{ background: confirmDel ? "rgb(var(--error))" : "rgba(255,255,255,.18)" }}
                onClick={async () => { if (!confirmDel) { setConfirmDel(true); setTimeout(() => setConfirmDel(false), 3000); return; } try { await deleteStory(story.id); toast("История удалена"); } catch { toast("Не удалось удалить"); } }}>
                <Icon name="trash" size={16} />{confirmDel ? "Удалить?" : null}
              </button>
            )}
            <button aria-label="Закрыть" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15" onClick={onClose}><Icon name="close" size={18} /></button>
          </div>

          {(story.caption || mine) && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-16 text-white">
              {story.caption && <p className="whitespace-pre-wrap text-[15px]">{story.caption}</p>}
              {mine && (
                <button className="mt-2 rounded-full bg-white/20 px-3 py-1.5 text-sm" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={() => setSheet(true)}>
                  👁 {story.viewers.filter((v) => v.toLowerCase() !== me.toLowerCase()).length}
                </button>
              )}
            </div>
          )}

          {sheet && (
            <div className="absolute inset-0 z-10 flex items-end bg-black/50" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => { e.stopPropagation(); setSheet(false); }}>
              <div className="max-h-[60%] w-full overflow-y-auto rounded-t-3xl bg-surface p-5 text-fg" onPointerUp={(e) => e.stopPropagation()}>
                <div className="mb-3 text-lg font-bold">Просмотры</div>
                {story.viewers.filter((v) => v.toLowerCase() !== me.toLowerCase()).length === 0
                  ? <p className="text-fg/60">Пока никто не посмотрел</p>
                  : story.viewers.filter((v) => v.toLowerCase() !== me.toLowerCase()).map((v) => <div key={v} className="py-1.5">@{v}</div>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}
