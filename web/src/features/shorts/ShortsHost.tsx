"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { consumeShortLink, loadFollowing, loadForYou, toShort, usePendingShort, type ShortSound, type ShortVideo } from "@/lib/shorts";
import { useNav } from "@/features/nav/NavContext";
import { Icon } from "@/components/ui/Icon";
import { ShortsPager } from "./ShortsPager";
import { ShortsProfile } from "./ShortsProfile";
import { ShortsCreate } from "./ShortsCreate";
import { SoundDetail, SoundLibrary } from "./SoundsUi";
import { cn } from "@/lib/cn";

type Route = { t: "profile"; username: string } | { t: "sound"; id: string } | { t: "viewer"; videos: ShortVideo[]; index: number } | { t: "create"; sound: ShortSound | null } | { t: "library" };

/** Порт ShortsHost: две ленты («Рекомендации» / «Подписки»), стек экранов поверх, вход через «+» и по ссылке из чата */
export function ShortsHost({ me }: { me: string }) {
  const nav = useNav(); const pendingId = usePendingShort();
  const [tab, setTab] = useState(0); const [stack, setStack] = useState<Route[]>([]);
  const [forYou, setForYou] = useState<ShortVideo[]>([]); const [following, setFollowing] = useState<ShortVideo[] | null>(null); const [loading, setLoading] = useState(true);
  const [patches, setPatches] = useState<Record<string, ShortVideo>>({}); const [deleted, setDeleted] = useState<Set<string>>(new Set()); const seen = useRef(new Set<string>()); const busy = useRef(false);

  const patch = useCallback((v: ShortVideo) => patches[v.id] ?? v, [patches]);
  const update = useCallback((v: ShortVideo) => setPatches((p) => ({ ...p, [v.id]: v })), []);
  const remove = useCallback((id: string) => setDeleted((d) => new Set(d).add(id)), []);
  const more = useCallback(async (refresh = false) => {
    if (busy.current) return; busy.current = true; setLoading(true);
    const l = await loadForYou(me, refresh, seen.current); setForYou((cur) => (refresh ? l : [...cur, ...l])); setLoading(false); busy.current = false;
  }, [me]);
  useEffect(() => { void more(true); }, [more]);
  useEffect(() => { if (tab === 1 && following === null) loadFollowing(me).then(setFollowing).catch(() => setFollowing([])); }, [tab, following, me]);
  // «+» на вкладке Shorts → съёмка
  useEffect(() => { if (nav.cameraOpen) { nav.setCameraOpen(false); setStack((s) => [...s, { t: "create", sound: null }]); } }, [nav.cameraOpen]); // eslint-disable-line
  // ссылка на видео из чата
  useEffect(() => { if (!pendingId) return; const id = consumeShortLink(); if (id) getDoc(doc(db, "shorts", id)).then((d) => d.exists() && setStack((s) => [...s, { t: "viewer", videos: [toShort(d.id, d.data())], index: 0 }])).catch(() => {}); }, [pendingId]);
  const top = stack[stack.length - 1];
  useEffect(() => { nav.setShortsFullscreen(top?.t === "create"); return () => nav.setShortsFullscreen(false); }, [top?.t]); // eslint-disable-line
  const push = (r: Route) => setStack((s) => [...s, r]); const pop = () => setStack((s) => s.slice(0, -1));
  const list = (tab === 0 ? forYou : following ?? []).filter((v) => !deleted.has(v.id));
  const pagerProps = { me, patch, update, remove, onOpenProfile: (u: string) => push({ t: "profile", username: u }), onOpenSound: (id: string) => push({ t: "sound", id }) };

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <ShortsPager {...pagerProps} videos={list} screenActive={stack.length === 0} isLoading={tab === 0 ? loading : following === null} onLoadMore={() => tab === 0 && void more(false)}
        emptyText={tab === 0 ? "Видео пока нет. Нажмите «+» и снимите первое!" : "Здесь появятся видео авторов, на которых вы подписаны"} key={tab} />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-3 pt-[calc(10px+env(safe-area-inset-top))]">
        <button onClick={() => push({ t: "library" })} className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-2 text-[13px] font-semibold text-white"><Icon name="music" size={16} />Звуки</button>
        <div className="pointer-events-auto flex gap-5">{["Рекомендации", "Подписки"].map((t, i) => <button key={t} onClick={() => setTab(i)} className={cn("text-[17px] transition-colors", tab === i ? "font-bold text-white" : "font-semibold text-white/60")} style={{ textShadow: "0 1px 4px rgb(0 0 0 / .7)" }}>{t}</button>)}</div>
        <button onClick={() => push({ t: "profile", username: me })} aria-label="Мой профиль" className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white"><Icon name="user" size={24} /></button>
      </div>
      {stack.map((r, i) => (
        <div key={i} className="absolute inset-0 z-20 bg-bg animate-slide-in-right">
          {r.t === "profile" && <ShortsProfile username={r.username} me={me} onBack={pop} onOpenViewer={(v, k) => push({ t: "viewer", videos: v, index: k })} onCreate={() => push({ t: "create", sound: null })} onOpenLibrary={() => push({ t: "library" })} onOpenSound={(id) => push({ t: "sound", id })} />}
          {r.t === "sound" && <SoundDetail id={r.id} me={me} onBack={pop} onCreate={(s) => push({ t: "create", sound: s })} onOpenViewer={(v, k) => push({ t: "viewer", videos: v, index: k })} />}
          {r.t === "library" && <SoundLibrary me={me} onBack={pop} onOpenSound={(id) => push({ t: "sound", id })} />}
          {r.t === "viewer" && (
            <div className="relative h-full bg-black"><ShortsPager {...pagerProps} videos={r.videos.filter((v) => !deleted.has(v.id))} startIndex={r.index} screenActive={i === stack.length - 1} />
              <button onClick={pop} aria-label="Назад" className="absolute left-3 top-[calc(10px+env(safe-area-inset-top))] z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white"><Icon name="back" size={24} /></button></div>)}
          {r.t === "create" && <ShortsCreate me={me} initialSound={r.sound} onClose={pop} onPublished={(v) => { setForYou((l) => [v, ...l]); setPatches((p) => ({ ...p, [v.id]: v })); setStack([]); }} />}
        </div>
      ))}
    </div>
  );
}
