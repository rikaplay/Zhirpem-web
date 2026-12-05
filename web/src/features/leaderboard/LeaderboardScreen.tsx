"use client";
import { useEffect, useState } from "react";
import { collection, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { POINTS_PER_LEVEL } from "@/lib/reputation";
import { parseAndroidColor } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Button, Spinner } from "@/components/ui/Button";

interface E { username: string; name: string; avatarUrl: string | null; bannerColor: string; points: number }
const level = (p: number) => Math.max(-10, Math.min(10, Math.trunc(p / POINTS_PER_LEVEL)));
const pts = (d: Record<string, any>) => d.reputationPoints ?? (d.reputation ?? 0) * POINTS_PER_LEVEL;
const MEDAL: Record<number, [string, string]> = { 1: ["🥇", "#FFD700"], 2: ["🥈", "#C0C0C0"], 3: ["🥉", "#CD7F32"] };

/** Порт LeaderboardScreen: топ-50 по очкам репутации + «Ваше место» (если вы вне топа — считается числом пользователей с большим счётом) */
export function LeaderboardScreen({ me, onBack, onUserClick }: { me: string; onBack: () => void; onUserClick: (u: string) => void }) {
  const [list, setList] = useState<E[] | null>(null); const [error, setError] = useState(false); const [myRank, setMyRank] = useState<number | null>(null); const [myPoints, setMyPoints] = useState<number | null>(null); const [key, setKey] = useState(0);
  useEffect(() => {
    let alive = true; setList(null); setError(false);
    (async () => {
      try {
        const s = await getDocs(query(collection(db, "users"), orderBy("reputationPoints", "desc"), limit(50)));
        const entries = s.docs.map((d) => ({ username: d.id, name: d.data().name ?? d.id, avatarUrl: d.data().avatarUrl ?? null, bannerColor: d.data().bannerColor ?? "#808080", points: pts(d.data()) }));
        const idx = entries.findIndex((e) => e.username === me);
        if (idx >= 0) { setMyRank(idx + 1); setMyPoints(entries[idx].points); }
        else if (me) {
          const mine = await getDoc(doc(db, "users", me)); const p = pts(mine.data() ?? {});
          const above = await getCountFromServer(query(collection(db, "users"), where("reputationPoints", ">", p)));
          if (alive) { setMyRank(above.data().count + 1); setMyPoints(p); }
        }
        if (alive) setList(entries);
      } catch { if (alive) setError(true); }
    })();
    return () => { alive = false; };
  }, [me, key]);
  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="flex shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button><h1 className="text-xl font-bold">Рейтинг 🏆</h1>
      </header>
      {error ? <div className="flex flex-1 flex-col items-center justify-center gap-3"><p>Не удалось загрузить рейтинг</p><Button className="!w-auto px-6" onClick={() => setKey(key + 1)}>Повторить</Button></div>
        : list === null ? <div className="flex flex-1 items-center justify-center"><Spinner className="h-10 w-10" /></div>
        : list.length === 0 ? <div className="flex flex-1 items-center justify-center">Пока никого нет в рейтинге</div>
        : (
          <div className="flex-1 space-y-2.5 overflow-y-auto px-4 pb-32 pt-2">
            {myRank != null && myPoints != null && (
              <div className="flex items-center justify-between rounded-[20px] bg-primary/15 p-4 animate-fade-in">
                <div><div className="text-[13px] text-fg/60">Ваше место</div><div className="text-[26px] font-extrabold">#{myRank}</div></div>
                <div className="text-right"><div className="font-bold">{myPoints} очков</div><div className="text-[13px] text-fg/60">Уровень {level(myPoints)}</div></div>
              </div>
            )}
            {list.map((e, i) => {
              const rank = i + 1; const [medal, rc] = MEDAL[rank] ?? [null, null]; const isMe = e.username === me; const tint = parseAndroidColor(e.bannerColor) ?? "#808080";
              return (
                <button key={e.username} onClick={() => onUserClick(e.username)} className="tap flex w-full items-center rounded-[20px] px-3.5 py-2.5 text-left"
                  style={{ background: `color-mix(in srgb, ${tint} 18%, rgb(var(--surface)))`, border: rc ? `1.5px solid ${rc}CC` : isMe ? "1.5px solid rgb(var(--primary) / .7)" : "none", animation: `post-in .45s cubic-bezier(.16,1,.3,1) ${Math.min(i, 10) * 40}ms both` }}>
                  <span className="flex w-10 justify-center">{medal ? <span className="text-[26px]">{medal}</span> : <b className="text-[15px] text-fg/60">#{rank}</b>}</span>
                  <span className="ml-2 flex h-14 w-14 shrink-0 items-center justify-center p-1"><span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-primary/20 font-bold text-primary">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {e.avatarUrl ? <img src={avatarUrl(e.avatarUrl, 110) ?? ""} alt="" className="h-full w-full object-cover" /> : e.name.slice(0, 1).toUpperCase()}</span></span>
                  <span className="ml-3 min-w-0 flex-1"><span className="block truncate font-bold">{e.name}</span><span className="block truncate text-xs text-fg/55">@{e.username}</span></span>
                  <span className="text-right"><span className="block text-[17px] font-extrabold">{e.points}</span><span className="block text-xs text-fg/55">Ур. {level(e.points)}</span></span>
                </button>
              );
            })}
          </div>
        )}
    </div>
  );
}
