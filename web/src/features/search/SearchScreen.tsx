"use client";
import { useEffect, useRef, useState } from "react";
import { collection, endAt, getDocs, limit, orderBy, query, startAt } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { toComment, toPost, type Comment, type Post } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { PresenceDot } from "@/components/ui/PresenceDot";
import { PostCard } from "@/features/feed/PostCard";
import { usePostCardProps } from "@/features/feed/PostActions";
import { cn } from "@/lib/cn";

const HK = "search_history";
const getHistory = (): string[] => { try { return JSON.parse(localStorage.getItem(HK) || "[]"); } catch { return []; } };
const saveHistory = (q: string) => { if (!q.trim()) return; localStorage.setItem(HK, JSON.stringify([q, ...getHistory().filter((x) => x !== q)].slice(0, 10))); };
const TABS = ["Посты", "Люди", "Комменты"];

/** Порт SearchScreen: поиск по началу текста (Firestore startAt / endAt), три вкладки, история из 10 запросов; хэштег из поста открывает поиск сразу */
export function SearchScreen({ me, initialQuery, onUserClick }: { me: string; initialQuery: string; onUserClick: (u: string) => void }) {
  const card = usePostCardProps();
  const [q, setQ] = useState(initialQuery); const [history, setHistory] = useState<string[]>([]); const [tab, setTab] = useState(0); const [loading, setLoading] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]); const [users, setUsers] = useState<{ id: string; name: string; avatarUrl: string | null }[]>([]); const [comments, setComments] = useState<Comment[]>([]);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setHistory(getHistory()), []);

  const run = async (text: string) => {
    const t = text.trim(); if (!t) return;
    saveHistory(t); setHistory(getHistory()); setLoading(true);
    const range = (col: string, field: string) => getDocs(query(collection(db, col), orderBy(field), startAt(t), endAt(t + "\uf8ff"), limit(30))).catch(() => null);
    const [p, u, c] = await Promise.all([range("zhirpem_posts", "text"), range("users", "name"), range("comments", "text")]);
    setPosts(p?.docs.map((d) => toPost(d.id, d.data())) ?? []);
    setUsers(u?.docs.map((d) => ({ id: d.id, name: d.data().name ?? "Аноним", avatarUrl: d.data().avatarUrl ?? null })) ?? []);
    setComments(c?.docs.map((d) => toComment(d.id, d.data())) ?? []);
    setLoading(false);
  };
  useEffect(() => { setQ(initialQuery); if (initialQuery) void run(initialQuery); }, [initialQuery]); // eslint-disable-line

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="shrink-0 px-4 pb-2 pt-[calc(8px+env(safe-area-inset-top))]">
        <div className="flex items-center rounded-[28px] bg-fg/[.07] px-4">
          <Icon name="search" size={20} className="text-fg/50" />
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) { setPosts([]); setUsers([]); setComments([]); } }} onKeyDown={(e) => e.key === "Enter" && run(q)}
            placeholder="Найти посты, людей..." enterKeyHint="search" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-base outline-none" />
          {q && <button aria-label="Очистить" onClick={() => { setQ(""); setPosts([]); setUsers([]); setComments([]); input.current?.focus(); }}><Icon name="close" size={20} /></button>}
        </div>
      </div>
      {q && (
        <div className="relative flex shrink-0 border-b border-fg/10">
          {TABS.map((t, i) => <button key={t} onClick={() => setTab(i)} className={cn("flex-1 py-3 text-sm transition-colors", tab === i ? "font-bold text-primary" : "text-fg/60")}>{t}</button>)}
          <span className="absolute bottom-0 h-0.5 bg-primary transition-all duration-300" style={{ width: "33.333%", left: `${tab * 33.333}%` }} />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto pb-32">
        {!q ? (
          <div className="p-4">
            <div className="flex items-center justify-between"><h2 className="text-base font-bold">Недавние запросы</h2>
              {history.length > 0 && <button className="text-sm text-danger" onClick={() => { localStorage.removeItem(HK); setHistory([]); }}>Очистить</button>}</div>
            {history.map((h) => (
              <button key={h} className="flex w-full items-center gap-3 py-3 text-left animate-fade-in" onClick={() => { setQ(h); void run(h); }}>
                <Icon name="search" size={20} className="text-fg/50" /><span className="text-base">{h}</span>
              </button>
            ))}
          </div>
        ) : loading ? <div className="flex h-40 items-center justify-center"><Spinner className="h-8 w-8" /></div>
        : tab === 0 ? (posts.length === 0 ? <Empty t="Ничего не найдено" /> : <div className="flex flex-col gap-4 p-4">{posts.map((p) => <PostCard key={p.id} post={p} me={me} {...card} />)}</div>)
        : tab === 1 ? (users.length === 0 ? <Empty t="Пользователи не найдены" /> : users.map((u) => (
            <button key={u.id} onClick={() => onUserClick(u.id)} className="flex w-full items-center gap-3 p-4 text-left active:bg-fg/5">
              <span className="relative"><span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-bold text-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {u.avatarUrl ? <img src={avatarUrl(u.avatarUrl, 80) ?? ""} alt="" className="h-full w-full object-cover" /> : u.name.slice(0, 1).toUpperCase()}</span>
                <PresenceDot username={u.id} className="absolute -bottom-0.5 -right-0.5 scale-90" /></span>
              <span><span className="block text-base font-bold">{u.name}</span><span className="text-sm text-fg/50">@{u.id}</span></span>
            </button>)))
        : (comments.length === 0 ? <Empty t="Комментарии не найдены" /> : comments.map((c) => (
            <div key={c.id} className="p-4"><div className="text-xs font-bold">{c.author}</div><div className="text-[15px]">{c.text}</div></div>)))}
      </div>
    </div>
  );
}
const Empty = ({ t }: { t: string }) => <div className="flex h-40 items-center justify-center text-fg/60">{t}</div>;
