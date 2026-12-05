"use client";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, getDocs, limit, query, runTransaction } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { toast } from "@/lib/toast";
import type { Post } from "@/lib/types";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

interface U { id: string; name: string; username: string; avatarUrl?: string | null }

/** Порт sendForwardedPost: чат с id «userA_userB» (ники по алфавиту), сообщение с forwardedPostId */
export async function sendForwardedPost(senderId: string, receiverId: string, postId: string, postText: string) {
  const participants = [senderId, receiverId].sort();
  const chatId = participants.join("_");
  const chatRef = doc(db, "chats", chatId);
  const msgRef = doc(collection(chatRef, "messages"));
  const now = Date.now();
  await runTransaction(db, async (tx) => {
    tx.set(chatRef, { id: chatId, participants, lastMessage: "Пересланный пост", lastMessageTimestamp: now });
    tx.set(msgRef, { senderId, text: postText, timestamp: now, forwardedPostId: postId });
  });
}

export function SharePostDialog({ post, me, onDismiss }: { post: Post; me: string; onDismiss: () => void }) {
  const [users, setUsers] = useState<U[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => {
    getDocs(query(collection(db, "users"), limit(500)))
      .then((s) => setUsers(s.docs.map((d) => ({ id: d.id, name: d.data().name ?? "", username: d.data().username ?? "", avatarUrl: d.data().avatarUrl ?? null }))))
      .catch(() => {}).finally(() => setLoading(false));
  }, []);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users.filter((u) => u.id !== me && (!s || u.name.toLowerCase().includes(s) || u.username.toLowerCase().includes(s) || u.id.toLowerCase().includes(s)));
  }, [users, q, me]);
  return (
    <Dialog title="Переслать пост" onDismiss={onDismiss} actions={<Button variant="text" onClick={onDismiss}>Отмена</Button>}>
      <div className="relative">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск людей..." className="w-full rounded-xl border border-fg/30 bg-transparent py-3 pl-4 pr-10 outline-none focus:border-primary" />
        {q && <button className="absolute right-3 top-3.5 text-fg/60" onClick={() => setQ("")} aria-label="Очистить"><Icon name="close" size={18} /></button>}
      </div>
      <div className="no-scrollbar h-[320px] overflow-y-auto">
        {loading ? <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>
          : list.length === 0 ? <div className="flex h-full items-center justify-center text-[15px] text-gray-500">Никого не найдено</div>
          : list.map((u) => (
            <div key={u.id} className="flex items-center gap-3 rounded-xl p-2">
              <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-bold text-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {u.avatarUrl ? <img src={avatarUrl(u.avatarUrl, 90) ?? ""} alt="" className="h-full w-full object-cover" /> : (u.name || u.id).slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-bold">{u.name}</div><div className="truncate text-[13px] text-gray-500">@{u.id}</div></div>
              <Button variant="tonal" className="!h-8 !px-3 text-xs" disabled={sent.has(u.id)}
                onClick={async () => { try { await sendForwardedPost(me, u.id, post.id, post.text); setSent((s) => new Set(s).add(u.id)); toast(`Пост отправлен @${u.id}`); } catch { toast("Не удалось отправить"); } }}>
                {sent.has(u.id) ? "Отправлено" : "Отправить"}
              </Button>
            </div>
          ))}
      </div>
    </Dialog>
  );
}
