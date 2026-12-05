"use client";
import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toCommunity, toPost, type Community, type Post } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { CommunityAvatar } from "@/features/communities/CommunitiesScreen";
import { cn } from "@/lib/cn";

interface Cm { id: string; author: string; text: string; likes: number }
const PERIODS = [["День", 1], ["Неделя", 7], ["Месяц", 30]] as const;

function Metric({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex flex-col items-center rounded-xl px-4 py-3" style={{ background: `${color}1A` }}>
      <span className="text-xl font-bold" style={{ color }}>{value}</span><span className="text-xs text-gray-500">{label}</span>
    </div>
  );
}
const Card = ({ children }: { children: React.ReactNode }) => <div className="rounded-3xl bg-surface p-4 animate-fade-in">{children}</div>;

/** Порт StatisticsScreen («Аналитика»): панель постов, лучший пост за период, лучший пост в Жирпем, топ-3 сообществ, лучшие комментарии */
export function StatsScreen({ me, onBack }: { me: string; onBack: () => void }) {
  const [period, setPeriod] = useState(1);
  const [mine, setMine] = useState<Post[]>([]); const [all, setAll] = useState<Post[]>([]); const [comms, setComms] = useState<Community[]>([]); const [comments, setComments] = useState<Cm[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [a, m, c, k] = await Promise.all([
          getDocs(query(collection(db, "zhirpem_posts"), orderBy("timestamp", "desc"), limit(50))),
          getDocs(query(collection(db, "zhirpem_posts"), where("handle", "==", `@${me}`), orderBy("timestamp", "desc"), limit(30))).catch(() => null),
          getDocs(query(collection(db, "communities"), limit(20))).catch(() => null),
          getDocs(query(collection(db, "comments"), orderBy("timestamp", "desc"), limit(50))).catch(() => null),
        ]);
        if (!alive) return;
        setAll(a.docs.map((d) => toPost(d.id, d.data()))); setMine(m?.docs.map((d) => toPost(d.id, d.data())) ?? []);
        setComms(c?.docs.map((d) => toCommunity(d.id, d.data())) ?? []);
        setComments(k?.docs.map((d) => ({ id: d.id, author: d.data().author ?? "", text: d.data().text ?? "", likes: d.data().likesCount ?? 0 })) ?? []);
      } catch {}
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [me]);

  const totals = useMemo(() => ({ views: mine.reduce((s, p) => s + p.views, 0), likes: mine.reduce((s, p) => s + p.likes, 0), reposts: mine.reduce((s, p) => s + p.repostedBy.length, 0) }), [mine]);
  const days = PERIODS[period][1];
  const best = useMemo(() => {
    const from = Date.now() - days * 86_400_000;
    return mine.filter((p) => (p.timestamp?.toMillis() ?? 0) >= from).sort((a, b) => b.likes + b.views - (a.likes + a.views))[0];
  }, [mine, days]);
  const top = useMemo(() => [...all].sort((a, b) => b.views - a.views)[0], [all]);
  const topComms = useMemo(() => [...comms].sort((a, b) => b.members.length - a.members.length).slice(0, 3), [comms]);
  const topComments = useMemo(() => [...comments].sort((a, b) => b.likes - a.likes).slice(0, 2), [comments]);

  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="flex shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
        <h1 className="text-xl font-bold">Аналитика</h1>
      </header>
      {loading ? <div className="flex flex-1 items-center justify-center"><Spinner className="h-10 w-10" /></div> : (
        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-20">
          <div className="flex items-center justify-between">
            <span className="text-base font-medium">Период:</span>
            <div className="flex overflow-hidden rounded-full border border-fg/30">
              {PERIODS.map(([label], i) => (
                <button key={label} onClick={() => setPeriod(i)} className={cn("px-3.5 py-1.5 text-xs font-medium transition-colors", i > 0 && "border-l border-fg/30", period === i ? "bg-primary/25 text-fg" : "text-fg/70")}>{label}</button>
              ))}
            </div>
          </div>
          <Card>
            <div className="font-bold">Панель управления постами</div>
            <div className="mt-3 flex justify-between">
              <Metric label="Просмотры" value={totals.views} color="#4CAF50" /><Metric label="Лайки" value={totals.likes} color="#E91E63" /><Metric label="Репосты" value={totals.reposts} color="#2196F3" />
            </div>
          </Card>
          <Card>
            <div className="font-bold text-primary">Твой лучший пост ({PERIODS[period][0].toLowerCase()})</div>
            {best ? (<div className="mt-2">
              <p className="line-clamp-2 text-sm font-medium">{best.text || "Пост без текста"}</p>
              <div className="mt-2 flex gap-3 text-xs text-gray-500"><span>🔥 {best.views} просмотров</span><span>❤️ {best.likes} лайков</span></div>
            </div>) : <p className="mt-2 text-sm text-gray-500">Нет данных за этот период</p>}
          </Card>
          <Card>
            <div className="font-bold">Лучший пост в Жирпем</div>
            {top && (<div className="mt-2"><p className="line-clamp-2 text-sm">{top.text || "Пост без текста"}</p>
              <p className="mt-1.5 text-[13px] font-semibold text-primary/80">Охвачено пользователей: {top.views}</p></div>)}
          </Card>
          <Card>
            <div className="font-bold">Популярные сообщества</div>
            <div className="mt-2">
              {topComms.map((c, i) => (
                <div key={c.id} className="flex items-center py-1">
                  <span className="w-7 font-bold">#{i + 1}</span><CommunityAvatar url={c.avatarUrl} size={32} />
                  <div className="ml-2"><div className="text-sm font-medium">{c.name}</div><div className="text-xs text-gray-500">Участников: {c.members.length}</div></div>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <div className="font-bold">Лучшие комментарии</div>
            <div className="mt-2">
              {topComments.map((c) => (
                <div key={c.id} className="my-1.5 rounded-lg bg-fg/[.07] p-2">
                  <div className="flex justify-between"><span className="text-xs font-bold">{c.author}</span><span className="text-xs text-gray-500">❤️ {c.likes}</span></div>
                  <p className="mt-1 text-[13px]">{c.text}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
