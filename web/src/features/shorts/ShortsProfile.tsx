"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getCountFromServer, getDocs, onSnapshot, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { compactCount, formatDuration, toShort, toSound, type ShortSound, type ShortVideo } from "@/lib/shorts";
import { notifyFollowed } from "@/lib/notify";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { ShortThumb, SoundDisc, TopBar } from "./SoundsUi";

/** Порт ShortsProfileScreen: профиль автора Shorts, его видео, лайкнутые (у себя) и избранные звуки */
export function ShortsProfile({ username, me, onBack, onOpenViewer, onCreate, onOpenLibrary, onOpenSound }: { username: string; me: string; onBack: () => void; onOpenViewer: (v: ShortVideo[], i: number) => void; onCreate: () => void; onOpenLibrary: () => void; onOpenSound: (id: string) => void }) {
  const isMe = username === me; const [u, setU] = useState<{ name: string; avatarUrl: string | null; bio: string }>({ name: username, avatarUrl: null, bio: "" });
  const [videos, setVideos] = useState<ShortVideo[] | null>(null); const [liked, setLiked] = useState<ShortVideo[] | null>(null); const [sounds, setSounds] = useState<ShortSound[] | null>(null);
  const [followers, setFollowers] = useState(0); const [following, setFollowing] = useState(0); const [isF, setIsF] = useState(false); const [tab, setTab] = useState(0);
  useEffect(() => {
    const off = onSnapshot(doc(db, "users", username), (d) => d.exists() && setU({ name: d.data().name ?? username, avatarUrl: d.data().avatarUrl ?? null, bio: d.data().bio ?? "" }), () => {});
    getCountFromServer(query(collection(db, "follows"), where("following", "==", username))).then((c) => setFollowers(c.data().count)).catch(() => {});
    getCountFromServer(query(collection(db, "follows"), where("follower", "==", username))).then((c) => setFollowing(c.data().count)).catch(() => {});
    if (!isMe) getDocs(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", username))).then((s) => setIsF(!s.empty)).catch(() => {});
    getDocs(query(collection(db, "shorts"), where("authorUsername", "==", username))).then((s) => setVideos(s.docs.map((d) => toShort(d.id, d.data())).sort((a, b) => (b.timestamp?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (a.timestamp?.toMillis() ?? Number.MAX_SAFE_INTEGER)))).catch(() => setVideos([]));
    if (isMe) {
      getDocs(query(collection(db, "shorts"), where("likedBy", "array-contains", me))).then((s) => setLiked(s.docs.map((d) => toShort(d.id, d.data())))).catch(() => setLiked([]));
      getDocs(query(collection(db, "sounds"), where("favoritedBy", "array-contains", me))).then((s) => setSounds(s.docs.map((d) => toSound(d.id, d.data())))).catch(() => setSounds([]));
    }
    return off;
  }, [username, me, isMe]);
  const totalLikes = (videos ?? []).reduce((s, v) => s + v.likes, 0);
  const toggle = async () => {
    if (isF) { setIsF(false); const s = await getDocs(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", username))); s.forEach((d) => void deleteDoc(d.ref)); }
    else { setIsF(true); await addDoc(collection(db, "follows"), { follower: me, following: username, timestamp: serverTimestamp() }); notifyFollowed(me, username); }
  };
  const tabs = isMe ? ["Видео", "Лайки", "Звуки"] : ["Видео"]; const grid = (l: ShortVideo[] | null, empty: string) => l === null ? <div className="flex justify-center py-10"><Spinner className="h-7 w-7" /></div> : l.length === 0 ? <p className="px-8 py-12 text-center text-fg/55">{empty}</p> : <div className="grid grid-cols-3 gap-1.5 p-1.5">{l.map((v, i) => <ShortThumb key={v.id} v={v} onClick={() => onOpenViewer(l, i)} />)}</div>;
  return (
    <div className="flex h-full flex-col bg-bg">
      <TopBar title={u.name} onBack={onBack} />
      <div className="flex-1 overflow-y-auto pb-24">
        <div className="flex flex-col items-center px-6 pt-2">
          <span className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-primary/20 text-4xl font-bold text-primary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {u.avatarUrl ? <img src={avatarUrl(u.avatarUrl, 200) ?? ""} alt="" className="h-full w-full object-cover" /> : u.name.slice(0, 1).toUpperCase()}</span>
          <div className="mt-2 text-sm text-fg/60">@{username}</div>
          <div className="mt-4 flex gap-8">{[[following, "Подписки"], [followers, "Подписчики"], [totalLikes, "Лайки"]].map(([n, l]) => <div key={l as string} className="text-center"><div className="text-lg font-extrabold">{compactCount(n as number)}</div><div className="text-xs text-fg/55">{l}</div></div>)}</div>
          <div className="mt-4 flex w-full max-w-sm gap-2">
            {isMe ? (<><button onClick={onCreate} className="tap h-11 flex-1 rounded-xl bg-primary font-bold text-onprimary">Снять видео</button><button onClick={onOpenLibrary} className="tap h-11 flex-1 rounded-xl bg-fg/10 font-bold">Звуки</button></>)
              : <button onClick={toggle} className={cn("tap h-11 flex-1 rounded-xl font-bold", isF ? "bg-fg/10" : "bg-primary text-onprimary")}>{isF ? "Вы подписаны" : "Подписаться"}</button>}
          </div>
        </div>
        <div className="mt-4 flex border-b border-fg/10">{tabs.map((t, i) => <button key={t} onClick={() => setTab(i)} className={cn("flex-1 py-3 text-sm", tab === i ? "border-b-2 border-primary font-bold text-primary" : "text-fg/60")}>{t}</button>)}</div>
        {tab === 0 && grid(videos, "Здесь будут видео")}{tab === 1 && grid(liked, "Видео, которые вы лайкнули, появятся здесь")}
        {tab === 2 && (sounds === null ? <div className="flex justify-center py-10"><Spinner className="h-7 w-7" /></div> : sounds.length === 0 ? <p className="px-8 py-12 text-center text-fg/55">Добавляйте звуки в избранное звездой, чтобы потом снимать под них видео</p>
          : sounds.map((s) => <button key={s.id} onClick={() => onOpenSound(s.id)} className="flex w-full items-center gap-3 px-4 py-2 text-left"><SoundDisc size={44} /><span className="min-w-0"><span className="block truncate font-bold">{s.title}</span><span className="text-xs text-fg/55">{formatDuration(s.durationMs)} · {compactCount(s.uses)} видео</span></span></button>))}
      </div>
    </div>
  );
}
