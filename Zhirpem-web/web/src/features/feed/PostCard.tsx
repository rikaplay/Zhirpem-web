"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { increment } from "firebase/firestore";
import { arrayRemove, arrayUnion, collection, deleteDoc, doc, getDocs, query, runTransaction, serverTimestamp, updateDoc, addDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl, feedImage } from "@/lib/cloudinary";
import { addPoints, reducePoints } from "@/lib/reputation";
import { trackInteraction } from "@/lib/recommendation";
import { notifyFollowed, notifyPostLiked } from "@/lib/notify";
import { toast } from "@/lib/toast";
import { usePref, vibrate } from "@/lib/prefs";
import { parseAndroidColor, type Post } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { VerifiedBadge } from "@/components/ui/Badges";
import { PresenceDot } from "@/components/ui/PresenceDot";

export interface PostCardProps {
  post: Post; me: string;
  onUserClick: (username: string) => void;
  onHashtagClick?: (tag: string) => void;
  /** Слоты следующих частей этапа 4: опрос, аудио, комментарии, доски, «поделиться» */
  renderPoll?: (post: Post, expanded: boolean) => React.ReactNode;
  renderAudio?: (post: Post) => React.ReactNode;
  renderComments?: (post: Post) => React.ReactNode;
  onShare?: (post: Post) => void;
  onAddToBoard?: (post: Post) => void;
  onProfileCard?: (post: Post) => void;
}

const HASHTAG = /#[a-zA-Zа-яА-Я0-9_]+/g;
const likeColor = "#E91E63";

function RichText({ text, onHashtag }: { text: string; onHashtag?: (t: string) => void }) {
  const parts = useMemo(() => {
    const out: React.ReactNode[] = []; let last = 0; let m: RegExpExecArray | null; HASHTAG.lastIndex = 0;
    while ((m = HASHTAG.exec(text))) {
      out.push(text.slice(last, m.index));
      const tag = m[0];
      out.push(<span key={m.index} className="cursor-pointer font-bold" style={{ color: "#4CAF50" }}
        onClick={(e) => { e.stopPropagation(); onHashtag?.(tag); }}>{tag}</span>);
      last = m.index + tag.length;
    }
    out.push(text.slice(last));
    return out;
  }, [text, onHashtag]);
  return <>{parts}</>;
}

function Gallery({ urls, types }: { urls: string[]; types: string[] }) {
  const [i, setI] = useState(0);
  return (
    <div className="relative h-80 overflow-hidden rounded-xl bg-black/20">
      <div className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {urls.map((u, k) => (
          <div key={k} className="h-full w-full shrink-0 snap-center">
            {types[k] === "VIDEO"
              ? <video src={u} controls playsInline preload="metadata" className="h-full w-full object-contain" />
              /* eslint-disable-next-line @next/next/no-img-element */
              : <img src={(types[k] === "GIF" ? u : feedImage(u)) ?? u} alt="" className="h-full w-full object-cover" loading="lazy" />}
          </div>
        ))}
      </div>
      <div className="absolute right-2 top-2 rounded-xl bg-black/50 px-2 py-0.5 text-xs text-white">{i + 1}/{urls.length}</div>
      <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
        {urls.map((_, k) => <span key={k} className="rounded-full bg-white transition-all" style={{ width: k === i ? 8 : 6, height: k === i ? 8 : 6, opacity: k === i ? 1 : 0.5 }} />)}
      </div>
    </div>
  );
}

export function PostCard(p: PostCardProps) {
  const { post, me } = p;
  const isMine = post.handle.replace(/@/g, "").toLowerCase() === me.toLowerCase();
  const [likes, setLikes] = useState(post.likes);
  const [liked, setLiked] = useState(post.likedBy.includes(me));
  const [bookmarked, setBookmarked] = useState(post.bookmarkedBy.includes(me));
  const [reposted, setReposted] = useState(post.repostedBy.includes(me));
  const [expanded, setExpanded] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [del, setDel] = useState(false);
  const [edit, setEdit] = useState(false);
  const [editText, setEditText] = useState(post.text);
  const [imgOpen, setImgOpen] = useState(false);
  const [heart, setHeart] = useState(false);
  const [low] = usePref("low_perf_mode");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => setLikes(post.likes), [post.likes]);
  useEffect(() => setLiked(post.likedBy.includes(me)), [post.likedBy, me]);
  useEffect(() => setBookmarked(post.bookmarkedBy.includes(me)), [post.bookmarkedBy, me]);
  useEffect(() => setReposted(post.repostedBy.includes(me)), [post.repostedBy, me]);
  // счётчик просмотров: один раз на устройство, когда пост пробыл на экране больше секунды (чужие посты)
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current; if (!el || !post.id || isMine) return;
    let seenIds: string[] = []; try { seenIds = JSON.parse(localStorage.getItem("viewed_posts") || "[]"); } catch {}
    if (seenIds.includes(post.id)) return;
    let t: ReturnType<typeof setTimeout>;
    const io = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e.isIntersecting) t = setTimeout(() => {
        io.disconnect(); localStorage.setItem("viewed_posts", JSON.stringify([...seenIds, post.id].slice(-500)));
        void updateDoc(doc(db, "zhirpem_posts", post.id), { views: increment(1) }).catch(() => {});
      }, 1000);
    }, { threshold: 0.6 });
    io.observe(el); return () => { clearTimeout(t); io.disconnect(); };
  }, [post.id, isMine]);
  // просмотр поста для рекомендаций (вес 1)
  useEffect(() => { if (me && post.tags.length) void trackInteraction(me, post.tags, 1); }, [post.id]); // eslint-disable-line

  const ref = () => doc(db, "zhirpem_posts", post.id);
  const ok = !!post.id && !!me;

  const toggleLike = async () => {
    if (!ok) return;
    vibrate(20);
    const will = !liked;
    setLiked(will); setLikes((n) => (will ? n + 1 : Math.max(0, n - 1)));
    if (will) { setHeart(true); setTimeout(() => setHeart(false), 400); }
    try {
      await runTransaction(db, async (tx) => {
        const s = await tx.get(ref());
        const cur: number = s.data()?.likes ?? 0;
        const by: string[] = s.data()?.likedBy ?? [];
        if (by.includes(me)) tx.update(ref(), { likedBy: arrayRemove(me), likes: Math.max(0, cur - 1) });
        else { tx.update(ref(), { likedBy: arrayUnion(me), likes: cur + 1 }); void trackInteraction(me, post.tags, 2); }
      });
      // Репутация: лайкнувшему +10, автору +5 (при снятии лайка наоборот)
      if (will) { notifyPostLiked(post, me); void addPoints(me, 10); if (post.handle.trim()) void addPoints(post.handle, 5); }
      else { void reducePoints(me, 10); if (post.handle.trim()) void reducePoints(post.handle, 5); }
    } catch { setLiked(!will); setLikes((n) => (will ? Math.max(0, n - 1) : n + 1)); }
  };
  const toggleArray = (field: "bookmarkedBy" | "repostedBy", cur: boolean, set: (v: boolean) => void) => {
    if (!ok) return; vibrate(20);
    set(!cur);
    updateDoc(ref(), { [field]: cur ? arrayRemove(me) : arrayUnion(me) }).catch(() => set(cur));
  };

  const onLongPressStart = (e: React.PointerEvent) => {
    const { clientX: x, clientY: y } = e;
    timer.current = setTimeout(() => { vibrate(25); setMenu({ x, y }); }, 450);
  };
  const cancelLong = () => clearTimeout(timer.current);

  const nameColor = parseAndroidColor(post.authorNameColor);
  const isLong = post.text.length > 150;
  const hasGallery = post.mediaUrls.length > 1;
  const media = hasGallery ? null : post.mediaUrl || post.imageUrl || null;

  return (
    <article
      ref={root}
      className={cn("rounded-3xl bg-surface transition-[height] duration-300", post.awarded && "rgb-border")}
      onPointerDown={onLongPressStart} onPointerUp={cancelLong} onPointerLeave={cancelLong} onPointerMove={cancelLong}
      onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
      <div className="p-5">
        {/* ШАПКА */}
        <div className="flex gap-3">
          <div className="relative">
            <button className="flex h-[46px] w-[46px] items-center justify-center overflow-hidden rounded-full bg-primary/20 text-lg font-extrabold text-primary"
              onClick={() => (p.onProfileCard ? p.onProfileCard(post) : p.onUserClick(post.handle.replace(/@/g, "")))}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {post.authorAvatarUrl ? <img src={avatarUrl(post.authorAvatarUrl) ?? ""} alt="Аватар автора" className="h-full w-full object-cover" /> : post.author.slice(0, 1).toUpperCase()}
            </button>
            <PresenceDot username={post.handle} className="absolute -bottom-0.5 -right-0.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <button className="flex min-w-0 flex-1 flex-col text-left" onClick={() => (p.onProfileCard ? p.onProfileCard(post) : p.onUserClick(post.handle.replace(/@/g, "")))}>
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-base font-bold" style={{ color: nameColor }}>{post.author}</span>
                  <VerifiedBadge blue={post.blueBadge} yellow={post.yellowBadge} />
                  <span className="truncate text-sm text-fg/50">{post.handle}</span>
                </span>
                {post.authorStatus && <span className="text-xs text-primary">{post.authorStatus}</span>}
              </button>
              {!isMine && <FollowButton me={me} target={post.handle.replace(/@/g, "")} />}
            </div>
            {(post.time || post.date) && <div className="mt-0.5 text-xs text-fg/40">{post.date} в {post.time}</div>}
          </div>
        </div>

        {/* ТЕКСТ */}
        {post.text && (
          <div className="mt-3">
            <p className="whitespace-pre-wrap break-words text-[15px] leading-[22px]"
              style={!expanded && isLong ? { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" } : undefined}>
              <RichText text={post.text} onHashtag={p.onHashtagClick} />
            </p>
            {isLong && !expanded && <button className="mt-1 text-sm text-primary" onClick={() => setExpanded(true)}>Читать далее...</button>}
          </div>
        )}

        {/* МЕДИА */}
        {hasGallery && <div className="mt-2"><Gallery urls={post.mediaUrls} types={post.mediaTypes} /></div>}
        {media && (
          <div className="mt-2 overflow-hidden rounded-xl">
            {post.mediaType === "AUDIO" ? p.renderAudio?.(post)
              : post.mediaType === "VIDEO" ? <video src={media} controls playsInline preload="metadata" className="max-h-[480px] w-full bg-black" />
              : post.mediaType === "GIF"
                /* eslint-disable-next-line @next/next/no-img-element */
                ? <img src={media} alt="GIF" className="h-80 w-full object-cover" />
                /* eslint-disable-next-line @next/next/no-img-element */
                : <img src={feedImage(media) ?? media} alt="Фото поста" className="max-h-[480px] w-full cursor-zoom-in object-cover" loading="lazy" onClick={() => setImgOpen(true)} />}
          </div>
        )}
        {p.renderPoll?.(post, expanded)}

        {/* ДЕЙСТВИЯ */}
        <div className="mt-4 flex items-center">
          <button className="tap rounded-xl px-2 py-1.5 text-sm font-medium"
            style={{ color: post.commentsCount > 0 ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .7)" }}
            onClick={() => { vibrate(20); setCommentsOpen((v) => !v); }}>
            {post.commentsCount > 0 ? `Ответить(${post.commentsCount})` : "Ответить"}
          </button>
          <button className="tap ml-4 flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm" onClick={toggleLike}
            style={{ color: liked ? likeColor : "rgb(var(--on-surface) / .7)" }}>
            <span style={{ display: "inline-flex", transform: heart && !low ? "scale(1.35)" : "scale(1)", transition: "transform .35s cubic-bezier(.34,1.8,.5,1)" }}>
              <Icon name="heart" bold={liked} size={18} />
            </span>
            {likes}
          </button>
        </div>
        <div className="mt-2 flex items-center">
          <button className="tap flex h-9 items-center gap-1 px-2 text-[13px]" style={{ color: bookmarked ? "rgb(var(--primary))" : "gray" }}
            onClick={() => toggleArray("bookmarkedBy", bookmarked, setBookmarked)}>
            <Icon name="bookmark" bold={bookmarked} size={20} />В закладки
          </button>
          <button className="tap flex h-9 items-center gap-1 px-2 text-[13px]" style={{ color: reposted ? "#00E676" : "gray" }}
            onClick={() => toggleArray("repostedBy", reposted, setReposted)}>
            <Icon name="repost" size={20} />Репост
          </button>
          <div className="flex-1" />
          <button className="tap flex h-10 w-10 items-center justify-center text-fg/70" aria-label="Поделиться" onClick={() => p.onShare?.(post)}>
            <Icon name="share" size={24} />
          </button>
        </div>

        {/* КОММЕНТАРИИ (expandVertically + fadeIn) */}
        <div className="grid transition-all duration-300" style={{ gridTemplateRows: commentsOpen ? "1fr" : "0fr", opacity: commentsOpen ? 1 : 0 }}>
          <div className="overflow-hidden">
            {commentsOpen && (<><hr className="my-4 border-fg/10" />{p.renderComments?.(post)}</>)}
          </div>
        </div>
      </div>

      {/* Контекстное меню (долгое нажатие) */}
      {menu && (<>
        <div className="fixed inset-0 z-[60]" onPointerDown={(e) => { e.stopPropagation(); setMenu(null); }} />
        <div className="fixed z-[61] min-w-[220px] overflow-hidden rounded-xl bg-surface py-2 shadow-2xl animate-pop"
          style={{ left: Math.min(menu.x, (typeof window !== "undefined" ? window.innerWidth : 400) - 240), top: Math.min(menu.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 200) }}
          onPointerDown={(e) => e.stopPropagation()}>
          {me && p.onAddToBoard && <MenuItem icon="folder" text="Сохранить в доску" onClick={() => { setMenu(null); p.onAddToBoard!(post); }} />}
          {isMine ? (<>
            <MenuItem icon="edit" text="Редактировать" onClick={() => { setMenu(null); setEditText(post.text); setEdit(true); }} />
            <MenuItem icon="trash" text="Удалить" danger onClick={() => { setMenu(null); setDel(true); }} />
          </>) : (
            <MenuItem icon="flag" text="Пожаловаться" danger onClick={() => {
              setMenu(null); updateDoc(ref(), { status: "на рассмотрении" }).catch(() => {}); toast("Жалоба отправлена на рассмотрение");
            }} />
          )}
        </div>
      </>)}

      {edit && (
        <Dialog title="Редактировать публикацию" onDismiss={() => setEdit(false)}
          actions={<><Button variant="text" onClick={() => setEdit(false)}>Отмена</Button>
            <Button variant="tonal" onClick={() => { updateDoc(ref(), { text: editText }).catch(() => {}); setEdit(false); }}>Сохранить</Button></>}>
          <textarea value={editText} onChange={(e) => setEditText(e.target.value)} placeholder="Введите новый текст..."
            className="min-h-[100px] w-full rounded-xl border border-fg/30 bg-transparent p-3 outline-none focus:border-primary" />
        </Dialog>
      )}
      {del && (
        <Dialog title="Удалить пост?" onDismiss={() => setDel(false)}
          actions={<><Button variant="text" onClick={() => setDel(false)}>Нет</Button>
            <Button variant="text" className="!text-danger" onClick={() => { deleteDoc(ref()).catch(() => {}); setDel(false); }}>Да, удалить</Button></>}>
          <p className="text-fg/80">Это действие нельзя будет отменить. Вы уверены?</p>
        </Dialog>
      )}
      {imgOpen && media && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black animate-fade-in" onClick={() => setImgOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.imageUrl || media} alt="" className="max-h-full max-w-full object-contain" />
          <button aria-label="Закрыть" className="absolute right-5 top-10 text-white"><Icon name="close" size={28} /></button>
        </div>
      )}
    </article>
  );
}

function MenuItem({ icon, text, danger, onClick }: { icon: string; text: string; danger?: boolean; onClick: () => void }) {
  return (
    <button className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-fg/10", danger && "text-danger")} onClick={onClick}>
      <Icon name={icon} size={20} className={danger ? "" : "text-primary"} />{text}
    </button>
  );
}

/** Кнопка «Читать / Читаю»: подписка через коллекцию follows {follower, following, timestamp} */
function FollowButton({ me, target }: { me: string; target: string }) {
  const [following, setFollowing] = useState(false);
  useEffect(() => {
    if (!me || !target) return;
    let alive = true;
    getDocs(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", target)))
      .then((s) => alive && setFollowing(!s.empty)).catch(() => {});
    return () => { alive = false; };
  }, [me, target]);
  const click = async () => {
    if (!me || !target) return;
    vibrate(20);
    if (following) {
      setFollowing(false);
      const s = await getDocs(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", target)));
      s.forEach((d) => void deleteDoc(d.ref));
    } else {
      setFollowing(true);
      await addDoc(collection(db, "follows"), { follower: me, following: target, timestamp: serverTimestamp() });
      notifyFollowed(me, target);
    }
  };
  return (
    <button onClick={click} className="tap h-8 rounded-xl px-3 text-[13px] font-medium"
      style={{ color: following ? "rgb(var(--on-surface) / .5)" : "rgb(var(--primary))" }}>
      {following ? "Читаю" : "Читать"}
    </button>
  );
}
