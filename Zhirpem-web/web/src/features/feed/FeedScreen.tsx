"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { getNum, useGlassAlpha, usePref, vibrate } from "@/lib/prefs";
import type { Post, UserDoc } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { ShimmerPostItem } from "@/components/ui/Shimmer";
import { useFeed } from "./useFeed";
import { PostCard } from "./PostCard";
import { usePostCardProps } from "./PostActions";
import { FallingLeaves } from "@/components/FallingLeaves";

const TABS = ["Для вас", "Вы читаете", "Популярное", "Медиа"] as const;
type Tab = (typeof TABS)[number];
const SPRING = "cubic-bezier(.34,1.35,.5,1)";

interface Props {
  me: string; name: string; profile: UserDoc | null;
  onMenu: () => void; onUserClick: (u: string) => void; onHashtagClick: (t: string) => void;
  onShop: () => void; onWhatsNew: () => void; onAdminAccess: () => void; onSecurity: () => void;
}

export function FeedScreen(p: Props) {
  const { posts, forYou, loading, refreshing, error, fetchPosts, fetchForYou } = useFeed(p.me);
  const card = usePostCardProps();
  const [tab, setTab] = useState<Tab>("Для вас");
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [newsVersion, setNewsVersion] = useState("");
  const [logoClicks, setLogoClicks] = useState(0);
  const [backupDismissed, setBackupDismissed] = useState(true);
  useEffect(() => setBackupDismissed(localStorage.getItem("backup_warning_dismissed") === "1"), []);
  const showBackup = !!p.profile && !p.profile.backupCode && !backupDismissed;
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  // Подписки: follows где follower == me
  useEffect(() => {
    if (!p.me) return;
    return onSnapshot(query(collection(db, "follows"), where("follower", "==", p.me.toLowerCase())),
      (s) => setFollowing(new Set(s.docs.map((d) => String(d.data().following).toLowerCase()))), () => {});
  }, [p.me]);

  // Последняя версия новостей → значок «Что нового» прыгает, если не прочитана
  useEffect(() => {
    getDocs(query(collection(db, "update_news"), orderBy("timestamp", "desc"), limit(1)))
      .then((s) => !s.empty && setNewsVersion(String(s.docs[0].data().version ?? ""))).catch(() => {});
  }, []);
  const newsUnread = !!newsVersion && newsVersion !== (typeof window !== "undefined" ? localStorage.getItem("last_read_news_version") ?? "" : "");

  useEffect(() => { scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); if (tab === "Для вас" && !forYou.length && p.me) void fetchForYou(true); }, [tab]); // eslint-disable-line
  useEffect(() => { if (p.me) void fetchForYou(true); }, [p.me]); // eslint-disable-line

  const filtered = useMemo(() => {
    const ok = (x: Post) => !x.isAuthorBanned && !x.communityId;
    const uniq = posts.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
    switch (tab) {
      case "Для вас": return forYou.filter(ok);
      case "Медиа": return uniq.filter((x) => (x.isMedia || !!x.imageUrl) && ok(x));
      case "Вы читаете": return uniq.filter((x) => following.has(x.handle.replace(/@/g, "").toLowerCase()) && ok(x));
      case "Популярное": return uniq.filter(ok).sort((a, b) => b.likes - a.likes);
    }
  }, [tab, posts, forYou, following]);

  const loadMore = () => (tab === "Для вас" ? fetchForYou() : fetchPosts());
  const loadMoreRef = useRef(loadMore); loadMoreRef.current = loadMore;
  useEffect(() => {
    const el = sentinel.current; if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && loadMoreRef.current(), { root: scroller.current, rootMargin: "400px" });
    io.observe(el); return () => io.disconnect();
  }, [filtered.length]);

  // Pull-to-refresh
  const [pull, setPull] = useState(0); const startY = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { if ((scroller.current?.scrollTop ?? 1) <= 0) startY.current = e.touches[0].clientY; };
  const onTouchMove = (e: React.TouchEvent) => { if (startY.current !== null) { const d = e.touches[0].clientY - startY.current; if (d > 0) setPull(Math.min(90, d * 0.5)); } };
  const onTouchEnd = () => { if (pull > 60) { vibrate(10); tab === "Для вас" ? fetchForYou(true) : fetchPosts(true); } setPull(0); startY.current = null; };

  const showShimmer = (refreshing || loading) && posts.length === 0 && forYou.length === 0;

  return (
    <div className="relative flex h-full flex-col bg-bg">
      <FallingLeaves />
      {/* Верхняя панель */}
      <header className="relative flex h-16 shrink-0 items-center justify-between px-3 pt-[env(safe-area-inset-top)]" style={{ height: "calc(64px + env(safe-area-inset-top))" }}>
        <button onClick={p.onMenu} aria-label="Меню" className="tap flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-surface font-bold text-primary">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.profile?.avatarUrl ? <img src={avatarUrl(p.profile.avatarUrl) ?? ""} alt="Аватар" className="h-full w-full rounded-xl object-cover" /> : (p.profile?.name || p.name).slice(0, 1).toUpperCase()}
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/jirpem_logo.png" alt="Лого" className="absolute left-1/2 h-[30px] -translate-x-1/2 select-none"
          onClick={() => { const n = logoClicks + 1; if (n >= 15) { setLogoClicks(0); p.onAdminAccess(); } else setLogoClicks(n); }} />
        <div className="flex items-center gap-2">
          <button onClick={p.onShop} aria-label="Магазин" className="tap flex h-8 w-8 items-center justify-center rounded-[10px] bg-fg/10 text-primary"><Icon name="shop" size={18} /></button>
          <button onClick={p.onWhatsNew} aria-label="Что нового" className={"tap flex h-8 w-8 items-center justify-center rounded-[10px] bg-fg/10 text-primary " + (newsUnread ? "jumping" : "")}><Icon name="refresh" size={18} /></button>
        </div>
      </header>

      {showBackup && (
        <div className="mx-4 mb-2 rounded-2xl bg-[var(--error-container)] p-3.5 animate-slide-up">
          <div className="font-bold" style={{ color: "rgb(var(--error))" }}>Важная защита</div>
          <p className="mt-1 text-sm">Ваш аккаунт не имеет кода восстановления. Без него вы не сможете вернуть доступ к профилю, если забудете пароль.</p>
          <div className="mt-2 flex justify-end gap-2">
            <button className="px-3 py-1.5 text-sm" onClick={() => { localStorage.setItem("backup_warning_dismissed", "1"); setBackupDismissed(true); }}>Ок</button>
            <button className="rounded-xl bg-danger/20 px-3 py-1.5 text-sm font-bold" style={{ color: "rgb(var(--error))" }} onClick={() => { setBackupDismissed(true); p.onSecurity(); }}>Создать код</button>
          </div>
        </div>
      )}
      <TabsBar tab={tab} onChange={(t) => { vibrate(8); if (t === tab) scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); else setTab(t); }} />

      {/* Список */}
      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center" style={{ height: pull, opacity: pull > 8 || refreshing ? 1 : 0, transition: pull ? "none" : "height .2s, opacity .2s" }}>
          <Spinner className="mt-2 h-6 w-6" />
        </div>
        <div style={{ transform: `translateY(${pull}px)`, transition: pull ? "none" : "transform .25s ease" }} className="flex flex-col gap-4 pb-[140px] pt-1">
          {showShimmer && Array.from({ length: 5 }, (_, i) => <ShimmerPostItem key={i} />)}
          {!showShimmer && error && <p className="p-4 text-center text-danger">{error}</p>}
          {!showShimmer && !error && filtered.length === 0 && !loading && !refreshing && (
            <div className="flex min-h-[50dvh] flex-col items-center justify-center px-8 text-center text-fg/60">
              <div className="text-5xl">📭</div>
              <p className="mt-4">{tab === "Вы читаете" ? "Здесь пока нет постов от тех, на кого вы подписаны." : "Здесь пока нет постов."}</p>
            </div>
          )}
          {filtered.map((post) => (
            <PostWrapper key={post.id}>
              <PostCard post={post} me={p.me} {...card} />
            </PostWrapper>
          ))}
          <div ref={sentinel} className="flex h-6 justify-center">{loading && <Spinner className="h-6 w-6" />}</div>
        </div>
      </div>
    </div>
  );
}

/** AnimatedPostWrapper: плавное появление поста (отключается в режиме низкой нагрузки) */
function PostWrapper({ children }: { children: React.ReactNode }) {
  const [low] = usePref("low_perf_mode");
  return <div className={"px-4 " + (low ? "" : "post-in")}>{children}</div>;
}

/** Вкладки ленты: стеклянная капсула, активная — заливка primary, при перетаскивании пальцем появляется «линза» */
function TabsBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const [glass] = usePref("glass_enabled");
  const alpha = useGlassAlpha();
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [dragX, setDragX] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect();
  }, []);
  const seg = w / TABS.length;
  const idxAt = (x: number) => Math.max(0, Math.min(TABS.length - 1, Math.floor(x / (seg || 1))));
  const sel = TABS.indexOf(tab);
  const active = dragX !== null ? idxAt(dragX) : sel;
  const x = (e: React.PointerEvent) => e.clientX - ref.current!.getBoundingClientRect().left;
  const down = (e: React.PointerEvent) => { ref.current?.setPointerCapture(e.pointerId); setDragX(x(e)); };
  const move = (e: React.PointerEvent) => { if (dragX !== null) setDragX(x(e)); };
  const up = () => { if (dragX !== null) onChange(TABS[idxAt(dragX)]); setDragX(null); };
  void getNum;

  return (
    <div className="shrink-0 px-4 pb-2">
      <div ref={ref} className="relative flex h-11 touch-none select-none rounded-full p-1"
        style={{
          background: glass ? `rgb(var(--surface) / ${Math.max(alpha, .4)})` : "rgb(var(--surface))",
          backdropFilter: glass ? "blur(25px)" : undefined, WebkitBackdropFilter: glass ? "blur(25px)" : undefined,
          transition: "background .4s ease",
        }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDragX(null)}>
        {/* «линза» под пальцем */}
        <div className="absolute top-0.5 rounded-full bg-primary/30" style={{
          height: dragX !== null ? 40 : 0, width: dragX !== null ? Math.max(0, seg - 16) : 0,
          left: (dragX !== null ? Math.max(0, Math.min(w - seg, dragX - seg / 2)) : sel * seg) + (dragX !== null ? 8 : seg / 2),
          opacity: dragX !== null ? 1 : 0, transition: `left .3s ${SPRING}, width .35s ${SPRING}, height .35s ${SPRING}, opacity .2s`, backdropFilter: "blur(6px)",
        }} />
        {TABS.map((t, i) => {
          const on = tab === t;
          return (
            <div key={t} className="relative z-10 flex flex-1 items-center justify-center rounded-full text-xs font-medium"
              style={{
                background: on ? "rgb(var(--primary))" : "transparent",
                color: on ? "rgb(var(--on-primary))" : "rgb(var(--on-surface) / .6)",
                transform: `scale(${i === active ? 1.15 : 1})`, transition: `transform .4s ${SPRING}, background .25s, color .25s`,
              }}>{t}</div>
          );
        })}
      </div>
    </div>
  );
}
