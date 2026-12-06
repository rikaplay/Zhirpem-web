"use client";
import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, setDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { getWarningStatus } from "@/lib/rules";
import { toChat, type Chat } from "@/lib/types";
import { toast } from "@/lib/toast";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { PresenceDot } from "@/components/ui/PresenceDot";

export function ChatsListScreen({ me, onChatClick }: { me: string; onChatClick: (id: string) => void }) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [newChat, setNewChat] = useState(false);
  useEffect(() => {
    if (!me) { setLoading(false); return; }
    return onSnapshot(query(collection(db, "chats"), where("participants", "array-contains", me)),
      (s) => { setChats(s.docs.map((d) => toChat(d.id, d.data())).sort((a, b) => b.lastMessageTimestamp - a.lastMessageTimestamp)); setLoading(false); },
      () => setLoading(false));
  }, [me]);
  return (
    <div className="flex h-full flex-col bg-bg">
      {newChat && <NewChatDialog me={me} onChatClick={(id) => { setNewChat(false); onChatClick(id); }} onDismiss={() => setNewChat(false)} />}
      <header className="flex shrink-0 items-center justify-between px-4 pt-[env(safe-area-inset-top)]" style={{ height: "calc(64px + env(safe-area-inset-top))" }}>
        <h1 className="text-[22px] font-bold">Сообщения</h1>
        <button onClick={() => setNewChat(true)} aria-label="Начать чат" className="tap rounded-full p-3 text-primary"><Icon name="chat" size={24} /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto pb-32">
        {loading ? <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>
          : chats.length === 0 ? <div className="flex h-full flex-col items-center justify-center text-fg/60"><div className="text-5xl">💬</div><p className="mt-4">У вас пока нет чатов</p></div>
          : chats.map((c) => <ChatRow key={c.id} chat={c} me={me} onClick={() => onChatClick(c.id)} />)}
      </div>
    </div>
  );
}

function ChatRow({ chat, me, onClick }: { chat: Chat; me: string; onClick: () => void }) {
  const peer = chat.participants.find((p) => p !== me) ?? "";
  const [name, setName] = useState(peer); const [av, setAv] = useState<string | null>(null);
  useEffect(() => { if (peer) getDoc(doc(db, "users", peer)).then((d) => { setName(d.data()?.name ?? peer); setAv(d.data()?.avatarUrl ?? null); }).catch(() => {}); }, [peer]);
  return (
    <button onClick={onClick} className="block w-full text-left active:bg-fg/5">
      <div className="flex items-center gap-4 px-4 py-3">
        <div className="relative h-[54px] w-[54px] shrink-0">
          <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-primary/20 text-xl font-bold text-primary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {av ? <img src={avatarUrl(av, 110) ?? ""} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}
          </div>
          <PresenceDot username={peer} className="absolute -bottom-0.5 -right-0.5" />
        </div>
        <div className="min-w-0 flex-1"><div className="truncate text-base font-bold">{name}</div><div className="mt-0.5 truncate text-sm text-fg/50">{chat.lastMessage}</div></div>
      </div>
      <hr className="ml-[86px] border-fg/5" />
    </button>
  );
}

/** Порт NewChatDialog: поиск по юзернейму (от 2 символов) и проверка ограничений за предупреждения */
function NewChatDialog({ me, onChatClick, onDismiss }: { me: string; onChatClick: (id: string) => void; onDismiss: () => void }) {
  const [q, setQ] = useState(""); const [users, setUsers] = useState<[string, string][]>([]);
  useEffect(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) { setUsers([]); return; }
    let alive = true;
    getDocs(query(collection(db, "users"), where("username", ">=", s), where("username", "<=", s + "\uf8ff"), limit(30)))
      .then((r) => alive && setUsers(r.docs.filter((d) => d.id !== me).map((d) => [d.id, d.data().name ?? d.id] as [string, string]))).catch(() => {});
    return () => { alive = false; };
  }, [q, me]);

  const open = async (username: string) => {
    const st = await getWarningStatus(me);
    if (st.isAccessRestricted) return toast("Вам ограничен доступ в Жирпем из-за нарушений правил сообщества");
    const chatId = [me, username].sort().join("_");
    if (st.isRestrictedNewChats) {
      const m = await getDocs(query(collection(db, "chats", chatId, "messages"), limit(1)));
      return m.empty ? toast("Вам ограничена возможность писать людям, с которыми вы еще не общались (2 предупреждения за неделю)") : onChatClick(chatId);
    }
    const ref = doc(db, "chats", chatId);
    if (!(await getDoc(ref)).exists()) await setDoc(ref, { id: chatId, participants: [me, username], lastMessage: "Чат создан", lastMessageTimestamp: Date.now() });
    onChatClick(chatId);
  };
  void orderBy;
  return (
    <Dialog title="Новый чат" onDismiss={onDismiss} actions={<Button variant="text" onClick={onDismiss}>Закрыть</Button>}>
      <div className="relative">
        <Icon name="search" size={20} className="absolute left-3 top-3.5 text-fg/50" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по юзернейму" className="w-full rounded-xl border border-fg/30 bg-transparent py-3 pl-10 pr-3 outline-none focus:border-primary" />
      </div>
      <div className="no-scrollbar max-h-[320px] overflow-y-auto">
        {users.length === 0 && q.trim().length >= 2 && <p className="p-2 text-gray-500">Пользователи не найдены</p>}
        {users.map(([u, n]) => (
          <button key={u} onClick={() => open(u)} className="flex w-full items-center gap-3 px-1 py-3 text-left">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">{n.slice(0, 1).toUpperCase()}</span>
            <span><span className="block font-bold">{n}</span><span className="text-xs text-gray-500">@{u}</span></span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}
