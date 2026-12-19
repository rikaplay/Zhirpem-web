"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { notifyFollowed } from "@/lib/notify";
import { vibrate } from "@/lib/prefs";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { Shimmer } from "@/components/ui/Shimmer";

interface Person { username: string; name: string; avatar: string | null; status: string }
let cache: { at: number; list: Person[] } | null = null;
async function loadPeople(): Promise<Person[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.list;
  const s = await getDocs(query(collection(db, "users"), orderBy("reputationPoints", "desc"), limit(40)));
  const now = Date.now();
  const list = s.docs.map((d) => ({ d: d.data(), id: d.id }))
    .filter(({ d }) => !(d.bannedUntil > now) && (d.name || d.username))
    .map(({ d, id }) => ({ username: id, name: String(d.name || id), avatar: d.avatarUrl ?? null, status: String(d.status ?? "") }));
  cache = { at: Date.now(), list };
  return list;
}

/** Онбординг пустой ленты: популярные люди с кнопкой «Подписаться». compact — горизонтальная лента над постами */
export function SuggestedPeople({ me, following, compact, onUserClick }: { me: string; following: Set<string>; compact?: boolean; onUserClick: (u: string) => void }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [hidden, setHidden] = useState(false);
  useEffect(() => { if (compact) setHidden(localStorage.getItem("suggest_hidden") === "1"); }, [compact]);
  useEffect(() => { let on = true; loadPeople().then((l) => on && setPeople(l)).catch(() => on && setPeople([])); return () => { on = false; }; }, []);

  const follow = async (u: string) => {
    vibrate(10); setDone((s) => new Set(s).add(u));
    try { await addDoc(collection(db, "follows"), { follower: me.toLowerCase(), following: u, timestamp: serverTimestamp() }); notifyFollowed(me, u); }
    catch { setDone((s) => { const n = new Set(s); n.delete(u); return n; }); }
  };
  const list = (people ?? []).filter((p) => p.username.toLowerCase() !== me.toLowerCase() && !following.has(p.username.toLowerCase())).slice(0, compact ? 12 : 10);
  if (compact && (hidden || (people && !list.length))) return null;

  const btn = (p: Person) => {
    const on = done.has(p.username);
    return <button disabled={on} onClick={(e) => { e.stopPropagation(); void follow(p.username); }}
      className={cn("tap rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors", on ? "bg-fg/10 text-fg/50" : "bg-primary text-onprimary")}>{on ? "Вы подписаны" : "Подписаться"}</button>;
  };
  const av = (p: Person, s: number) => (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 font-bold text-primary" style={{ width: s, height: s }}>
      {p.avatar ? <img src={avatarUrl(p.avatar, s * 2) ?? ""} alt="" className="h-full w-full object-cover" loading="lazy" /> : p.name.slice(0, 1).toUpperCase()}
    </span>);

  if (compact) return (
    <section className="animate-fade-in">
      <div className="mb-2 flex items-center justify-between px-4">
        <h2 className="text-sm font-bold">Кого читать</h2>
        <button className="tap rounded-full p-1 text-fg/50" aria-label="Скрыть" onClick={() => { localStorage.setItem("suggest_hidden", "1"); setHidden(true); }}><Icon name="close" size={18} /></button>
      </div>
      <div className="flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {people === null ? Array.from({ length: 4 }, (_, i) => <Shimmer key={i} className="h-[148px] w-[132px] shrink-0 rounded-2xl" />)
          : list.map((p) => (
            <div key={p.username} role="button" tabIndex={0} onClick={() => onUserClick(p.username)} onKeyDown={(e) => e.key === "Enter" && onUserClick(p.username)}
              className="flex w-[132px] shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl bg-surface p-3 text-center">
              {av(p, 56)}
              <div className="w-full truncate text-sm font-bold">{p.name}</div>
              <div className="w-full truncate text-xs text-fg/50">@{p.username}</div>
              {btn(p)}
            </div>))}
      </div>
    </section>);

  return (
    <div className="animate-fade-in px-4 pb-4 pt-6">
      <div className="mx-auto mb-4 flex max-w-xs flex-col items-center gap-2 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/12 text-primary"><Icon name="group" size={30} /></span>
        <h3 className="text-lg font-bold">Здесь пока тихо</h3>
        <p className="text-sm text-fg/60">Подпишитесь на интересных людей, и их посты появятся здесь.</p>
      </div>
      <div className="flex flex-col gap-2">
        {people === null ? Array.from({ length: 5 }, (_, i) => <Shimmer key={i} className="h-[68px] rounded-2xl" />)
          : list.map((p) => (
            <div key={p.username} role="button" tabIndex={0} onClick={() => onUserClick(p.username)} onKeyDown={(e) => e.key === "Enter" && onUserClick(p.username)}
              className="flex cursor-pointer items-center gap-3 rounded-2xl bg-surface p-3">
              {av(p, 44)}
              <div className="min-w-0 flex-1"><div className="truncate font-bold">{p.name}</div><div className="truncate text-xs text-fg/50">{p.status || `@${p.username}`}</div></div>
              {btn(p)}
            </div>))}
      </div>
    </div>);
}
