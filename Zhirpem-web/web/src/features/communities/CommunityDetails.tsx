"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { parseAndroidColor, toCommunity, toPost, type Community, type Post } from "@/lib/types";
import { readSession } from "@/lib/session";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { PostCard } from "@/features/feed/PostCard";
import { usePostCardProps } from "@/features/feed/PostActions";
import { CommunityAvatar } from "./CommunitiesScreen";

const RU_MONTHS = ["янв.", "февр.", "мар.", "апр.", "мая", "июн.", "июл.", "авг.", "сент.", "окт.", "нояб.", "дек."];

export function CommunityDetails({ id, me, onBack }: { id: string; me: string; onBack: () => void }) {
  const [comm, setComm] = useState<Community | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [edit, setEdit] = useState(false);
  const [d, setD] = useState(""); const [av, setAv] = useState(""); const [bn, setBn] = useState("");
  const card = usePostCardProps();

  useEffect(() => {
    const a = onSnapshot(doc(db, "communities", id), (s) => s.exists() && setComm(toCommunity(s.id, s.data())), () => {});
    const b = onSnapshot(query(collection(db, "zhirpem_posts"), where("communityId", "==", id)), (s) => {
      setPosts(s.docs.map((x) => toPost(x.id, x.data())).sort((p, q) => (q.timestamp?.toMillis() ?? 0) - (p.timestamp?.toMillis() ?? 0))); setLoading(false);
    }, () => setLoading(false));
    return () => { a(); b(); };
  }, [id]);

  if (!comm) return <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>;
  const isAuthor = comm.creatorId === me;
  const isMember = comm.members.includes(me) || isAuthor;

  const send = async () => {
    const t = text.trim(); if (!t) return;
    const now = new Date(); setText("");
    await addDoc(collection(db, "zhirpem_posts"), {
      author: readSession()?.name || "Аноним", handle: `@${me}`, text: t, senderId: me,
      date: `${now.getDate()} ${RU_MONTHS[now.getMonth()]}`, time: now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
      communityId: comm.id, authorStatus: localStorage.getItem("my_status") ?? "", timestamp: serverTimestamp(),
    });
  };

  return (
    <div className="flex h-full flex-col bg-bg">
      {edit && (
        <Dialog title="Настройки сообщества" onDismiss={() => setEdit(false)}
          actions={<><Button variant="text" onClick={() => setEdit(false)}>Отмена</Button>
            <Button variant="tonal" onClick={() => { void updateDoc(doc(db, "communities", comm.id), { description: d, avatarUrl: av, bannerColor: bn }); setEdit(false); }}>Сохранить</Button></>}>
          <TextField label="Описание" value={d} onChange={(e) => setD(e.target.value)} />
          <TextField label="URL Аватарки" value={av} onChange={(e) => setAv(e.target.value)} />
          <TextField label="Цвет баннера (HEX)" value={bn} onChange={(e) => setBn(e.target.value)} />
        </Dialog>
      )}
      <header className="flex shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
        <h1 className="flex-1 truncate text-xl font-bold">{comm.name}</h1>
        {isAuthor && <button aria-label="Настройки" className="tap rounded-full p-3" onClick={() => { setD(comm.description); setAv(comm.avatarUrl); setBn(comm.bannerColor); setEdit(true); }}><Icon name="edit" size={22} /></button>}
      </header>
      <div className="flex-1 overflow-y-auto pb-16">
        <div className="relative h-[140px]" style={{ background: parseAndroidColor(comm.bannerColor) ?? "rgb(var(--primary) / .3)" }}>
          <div className="absolute left-4 top-20 h-20 w-20 rounded-full bg-bg p-1"><CommunityAvatar url={comm.avatarUrl} size={72} /></div>
        </div>
        <div className="mt-[30px] px-4">
          <h2 className="text-2xl font-extrabold">{comm.name}</h2>
          <p className="py-1 text-sm text-fg/60">{comm.description}</p>
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-primary"><Icon name="group" size={16} />{comm.members.length} участников</p>
          {isMember && (
            <div className="mt-3 flex items-center gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Напишите что-нибудь..."
                className="min-w-0 flex-1 rounded-[20px] bg-fg/[.07] px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-primary" />
              <Button className="!h-11 !w-11 !rounded-full" disabled={!text.trim()} onClick={send} aria-label="Отправить"><Icon name="send" size={20} /></Button>
            </div>
          )}
        </div>
        <div className="mt-4 space-y-4 px-4">
          {loading ? <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
            : posts.length === 0 ? <p className="py-10 text-center text-fg/40">Здесь пока нет записей</p>
            : posts.map((p) => <PostCard key={p.id} post={p} me={me} {...card} />)}
        </div>
      </div>
    </div>
  );
}
