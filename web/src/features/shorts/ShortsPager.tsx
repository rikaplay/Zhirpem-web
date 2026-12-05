"use client";
import { useEffect, useRef, useState } from "react";
import { addDoc, collection, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, where, deleteDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { addShortComment, compactCount, deleteShort, markViewed, shortPlayUrl, toggleFavoriteSound, toggleLike, toggleRepost, type ShortComment, type ShortSound, type ShortVideo, toSound } from "@/lib/shorts";
import { notifyFollowed } from "@/lib/notify";
import { vibrate } from "@/lib/prefs";
import { toast } from "@/lib/toast";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { SharePostDialog } from "@/features/share/SharePostDialog";
import { cn } from "@/lib/cn";
import type { Post } from "@/lib/types";

interface PagerProps { videos: ShortVideo[]; startIndex?: number; me: string; screenActive: boolean; emptyText?: string; isLoading?: boolean; onLoadMore?: () => void;
  onOpenProfile: (u: string) => void; onOpenSound: (id: string) => void; patch: (v: ShortVideo) => ShortVideo; update: (v: ShortVideo) => void; remove: (id: string) => void }

/** Порт ShortsPager: вертикальная лента на всю высоту со «снап»-прокруткой, играет только видимое видео */
export function ShortsPager(p: PagerProps) {
  const [cur, setCur] = useState(p.startIndex ?? 0); const [comments, setComments] = useState<ShortVideo | null>(null); const [share, setShare] = useState<ShortVideo | null>(null); const [del, setDel] = useState<ShortVideo | null>(null);
  const box = useRef<HTMLDivElement>(null); const list = p.videos.map(p.patch);
  useEffect(() => { if (p.startIndex) box.current?.scrollTo({ top: p.startIndex * box.current.clientHeight }); }, []); // eslint-disable-line
  useEffect(() => { if (cur >= list.length - 3) p.onLoadMore?.(); }, [cur, list.length]); // eslint-disable-line
  if (list.length === 0) return <div className="flex h-full items-center justify-center px-10 text-center text-white/70">{p.isLoading ? "Загрузка…" : p.emptyText ?? "Пока нет видео"}</div>;
  const fakePost = (v: ShortVideo) => ({ id: `short:${v.id}`, text: v.caption } as unknown as Post);
  return (
    <div ref={box} className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto bg-black" onScroll={(e) => setCur(Math.round(e.currentTarget.scrollTop / e.currentTarget.clientHeight))}>
      {list.map((v, i) => Math.abs(i - cur) <= 1 ? (
        <ShortPage key={v.id} v={v} me={p.me} current={i === cur && p.screenActive && !comments && !share} onComments={() => setComments(v)} onShare={() => setShare(v)}
          onOpenProfile={p.onOpenProfile} onOpenSound={p.onOpenSound} onLongPress={() => v.authorUsername === p.me && setDel(v)} update={p.update} />
      ) : <div key={v.id} className="h-full snap-start" />)}
      {comments && <CommentsSheet v={comments} me={p.me} onClose={() => setComments(null)} />}
      {share && <SharePostDialog post={fakePost(share)} me={p.me} onDismiss={() => setShare(null)} />}
      {del && <Dialog title="Удалить видео?" onDismiss={() => setDel(null)} actions={<><Button variant="text" onClick={() => setDel(null)}>Отмена</Button>
        <Button variant="text" className="!text-danger" onClick={() => { void deleteShort(del); p.remove(del.id); toast("Видео удалено"); setDel(null); }}>Удалить</Button></>}>
        <p>Видео и все комментарии к нему будут удалены. Это действие нельзя отменить.</p></Dialog>}
    </div>
  );
}

function Action({ icon, color = "#fff", label, bold, onClick, filled }: { icon: string; color?: string; label: string; bold?: boolean; onClick: () => void; filled?: boolean }) {
  const [pop, setPop] = useState(false);
  return (
    <button onClick={() => { vibrate(15); setPop(true); setTimeout(() => setPop(false), 250); onClick(); }} className="flex flex-col items-center gap-0.5">
      <span style={{ color, display: "inline-flex", transform: pop ? "scale(1.3)" : "scale(1)", transition: "transform .25s cubic-bezier(.34,1.8,.5,1)", filter: "drop-shadow(0 1px 3px rgb(0 0 0 / .6))" }}><Icon name={icon} bold={bold || filled} size={36} /></span>
      <span className="text-xs font-semibold text-white" style={{ textShadow: "0 1px 3px rgb(0 0 0 / .8)" }}>{label}</span>
    </button>
  );
}

function ShortPage({ v, me, current, onComments, onShare, onOpenProfile, onOpenSound, onLongPress, update }: { v: ShortVideo; me: string; current: boolean; onComments: () => void; onShare: () => void; onOpenProfile: (u: string) => void; onOpenSound: (id: string) => void; onLongPress: () => void; update: (v: ShortVideo) => void }) {
  const vid = useRef<HTMLVideoElement>(null); const snd = useRef<HTMLAudioElement | null>(null);
  const [paused, setPaused] = useState(false); const [progress, setProgress] = useState(0); const [burst, setBurst] = useState<{ k: number; x: number; y: number } | null>(null);
  const [soundDoc, setSoundDoc] = useState<ShortSound | null>(null); const [capOpen, setCapOpen] = useState(false); const lastTap = useRef(0); const tapTimer = useRef<ReturnType<typeof setTimeout>>(); const hold = useRef<ReturnType<typeof setTimeout>>();
  const liked = v.likedBy.includes(me), reposted = v.repostedBy.includes(me); const replace = v.muteOriginal && !!v.soundId;

  useEffect(() => { if (!v.soundId) return; return onSnapshot(doc(db, "sounds", v.soundId), (s) => setSoundDoc(s.exists() ? toSound(s.id, s.data()) : null), () => {}); }, [v.soundId]);
  useEffect(() => { const el = vid.current; if (!el) return; if (current && !paused) { void el.play().catch(() => {}); } else el.pause(); }, [current, paused]);
  useEffect(() => { if (current) { markViewed(v, me); setPaused(false); } }, [current]); // eslint-disable-line
  // замена оригинального звука выбранным: отдельный <audio> идёт синхронно с видео
  useEffect(() => {
    const url = replace ? soundDoc?.audioUrl : null; if (!url) { snd.current?.pause(); return; }
    if (!snd.current) { snd.current = new Audio(url); snd.current.loop = true; }
    if (current && !paused) void snd.current.play().catch(() => {}); else snd.current.pause();
    return undefined;
  }, [current, paused, replace, soundDoc?.audioUrl]);
  useEffect(() => () => { snd.current?.pause(); snd.current = null; }, []);

  const like = () => { void toggleLike(v, me).catch(() => {}); update({ ...v, likedBy: liked ? v.likedBy.filter((x) => x !== me) : [...v.likedBy, me], likes: v.likes + (liked ? -1 : 1) }); };
  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    clearTimeout(hold.current); const now = Date.now(); const r = e.currentTarget.getBoundingClientRect();
    if (now - lastTap.current < 300) { clearTimeout(tapTimer.current); lastTap.current = 0; if (!liked) like(); setBurst({ k: now, x: e.clientX - r.left, y: e.clientY - r.top }); vibrate(20); }
    else { lastTap.current = now; tapTimer.current = setTimeout(() => setPaused((p) => !p), 280); }
  };

  return (
    <section className="relative h-full w-full snap-start snap-always overflow-hidden bg-black">
      <div className="absolute inset-0" onPointerDown={() => { hold.current = setTimeout(onLongPress, 600); }} onPointerUp={tap} onPointerLeave={() => clearTimeout(hold.current)} onPointerMove={() => clearTimeout(hold.current)}>
        <video ref={vid} src={shortPlayUrl(v.videoUrl)} loop playsInline preload="auto" muted={replace} className="h-full w-full object-contain"
          onTimeUpdate={(e) => { const el = e.currentTarget; setProgress(el.duration ? el.currentTime / el.duration : 0); if (snd.current && el.currentTime < 0.2) snd.current.currentTime = 0; }} />
      </div>
      {paused && <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white animate-pop" style={{ opacity: 0.8 }}><Icon name="play" bold size={84} /></span>}
      {burst && <span key={burst.k} className="pointer-events-none absolute text-[#FF2D55]" style={{ left: burst.x - 48, top: burst.y - 48, animation: "heart-burst .65s ease-out forwards" }}><Icon name="heart" bold size={96} /></span>}

      <div className="absolute bottom-[calc(24px+env(safe-area-inset-bottom))] right-3 flex flex-col items-center gap-5" style={{ marginBottom: 80 }}>
        <Action icon="heart" bold={liked} color={liked ? "#FF2D55" : "#fff"} label={compactCount(v.likes)} onClick={like} />
        <Action icon="chat" label={compactCount(v.commentsCount)} onClick={onComments} />
        <Action icon="repost" bold={reposted} color={reposted ? "#00E676" : "#fff"} label={compactCount(v.repostsCount)} onClick={() => { void toggleRepost(v, me); update({ ...v, repostedBy: reposted ? v.repostedBy.filter((x) => x !== me) : [...v.repostedBy, me], repostsCount: v.repostsCount + (reposted ? -1 : 1) }); }} />
        <Action icon="share" label="Поделиться" onClick={onShare} />
        <SoundRail v={v} me={me} sound={soundDoc} playing={current && !paused} onOpen={() => v.soundId && onOpenSound(v.soundId)} />
      </div>

      <div className="absolute bottom-[calc(16px+env(safe-area-inset-bottom))] left-3 right-24 text-white" style={{ marginBottom: 80, textShadow: "0 1px 4px rgb(0 0 0 / .8)" }}>
        <Author v={v} me={me} onOpenProfile={onOpenProfile} />
        {v.caption && <p className={cn("mt-2 text-sm", !capOpen && "line-clamp-3")} onClick={() => setCapOpen(!capOpen)}>{v.caption}</p>}
        <button className="mt-2 flex max-w-full items-center gap-1.5 text-[13px]" onClick={() => v.soundId && onOpenSound(v.soundId)}><Icon name="music" size={14} /><span className="truncate">{v.soundTitle || `Оригинальный звук — @${v.authorUsername}`}</span></button>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25"><div className="h-full bg-white" style={{ width: `${progress * 100}%` }} /></div>
    </section>
  );
}

function SoundRail({ v, me, sound, playing, onOpen }: { v: ShortVideo; me: string; sound: ShortSound | null; playing: boolean; onOpen: () => void }) {
  const fav = !!sound?.favoritedBy.includes(me);
  return (
    <div className="flex flex-col items-center gap-2">
      {sound && <button aria-label="Добавить звук в избранное" onClick={() => { void toggleFavoriteSound(sound, me, !fav); toast(fav ? "Убрано из избранного" : "Звук в избранном"); }} className="text-white" style={{ color: fav ? "#FFD700" : "#fff" }}><Icon name="star" bold={fav} size={30} /></button>}
      <button onClick={onOpen} aria-label="Звук" className="flex h-11 w-11 items-center justify-center rounded-full border-[6px] border-[#222] bg-gradient-to-br from-[#444] to-[#111] text-white" style={{ animation: "frame-spin 4s linear infinite", animationPlayState: playing ? "running" : "paused" }}><Icon name="music" size={20} /></button>
    </div>
  );
}

function Author({ v, me, onOpenProfile }: { v: ShortVideo; me: string; onOpenProfile: (u: string) => void }) {
  const [following, setFollowing] = useState<boolean | null>(null);
  useEffect(() => { if (v.authorUsername === me) { setFollowing(true); return; } getDocs(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", v.authorUsername))).then((s) => setFollowing(!s.empty)).catch(() => setFollowing(false)); }, [v.authorUsername, me]);
  return (
    <div className="flex items-center gap-2.5">
      <button onClick={() => onOpenProfile(v.authorUsername)} className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-white/70 bg-white/20 font-bold">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.authorAvatarUrl ? <img src={avatarUrl(v.authorAvatarUrl, 90) ?? ""} alt="" className="h-full w-full object-cover" /> : (v.authorName || v.authorUsername).slice(0, 1).toUpperCase()}</button>
      <button onClick={() => onOpenProfile(v.authorUsername)} className="max-w-[40%] truncate text-[15px] font-bold">@{v.authorUsername}</button>
      {following === false && <button className="rounded-lg border border-white/80 px-2.5 py-1 text-xs font-semibold" onClick={async () => { setFollowing(true); await addDoc(collection(db, "follows"), { follower: me, following: v.authorUsername, timestamp: serverTimestamp() }); notifyFollowed(me, v.authorUsername); }}>Подписаться</button>}
    </div>
  );
}

function CommentsSheet({ v, me, onClose }: { v: ShortVideo; me: string; onClose: () => void }) {
  const [list, setList] = useState<ShortComment[] | null>(null); const [text, setText] = useState("");
  useEffect(() => onSnapshot(query(collection(db, "shorts_comments"), where("shortId", "==", v.id), orderBy("timestamp")), (s) => setList(s.docs.map((d) => ({ id: d.id, shortId: v.id, authorUsername: d.data().authorUsername ?? "", author: d.data().author ?? "", text: d.data().text ?? "", timestamp: d.data().timestamp ?? null }))), () => setList([])), [v.id]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end bg-black/50 animate-fade-in" onClick={onClose}>
      <div className="flex max-h-[80dvh] min-h-[50dvh] w-full flex-col rounded-t-[28px] bg-surface animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4"><span className="font-bold">Комментарии · {compactCount(v.commentsCount)}</span><button onClick={onClose} aria-label="Закрыть"><Icon name="close" size={22} /></button></div>
        <div className="flex-1 space-y-3 overflow-y-auto px-5">
          {list === null ? <div className="flex justify-center py-8"><Spinner className="h-7 w-7" /></div> : list.length === 0 ? <p className="py-8 text-center text-fg/50">Комментариев пока нет. Напишите первым!</p>
            : list.map((c) => (<div key={c.id} className="flex gap-2.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/20 font-bold text-primary">{c.author.slice(0, 1).toUpperCase()}</span>
              <div><div className="text-xs"><b>{c.author}</b> <span className="text-fg/50">{c.authorUsername}</span></div><p className="text-sm">{c.text}</p></div></div>))}
        </div>
        <div className="flex items-end gap-2 p-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Добавить комментарий…" className="max-h-24 flex-1 resize-none rounded-[20px] bg-fg/[.07] px-4 py-3 text-sm outline-none" />
          <button aria-label="Отправить" disabled={!text.trim()} onClick={() => { void addShortComment(v, me, text); setText(""); }} className="tap flex h-11 w-11 items-center justify-center rounded-full bg-primary text-onprimary disabled:opacity-40"><Icon name="send" size={20} /></button>
        </div>
      </div>
    </div>
  );
}
export { deleteDoc };
