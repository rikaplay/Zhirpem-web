"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, onSnapshot, query, runTransaction, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadToCloudinary } from "@/lib/upload";
import { toMessage, toPost, toChat, type Chat, type Message, type Post } from "@/lib/types";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { VerifiedBadge } from "@/components/ui/Badges";
import { RatingBadge } from "@/features/reputation/RatingBadge";
import { PostCard } from "@/features/feed/PostCard";
import { usePostCardProps } from "@/features/feed/PostActions";
void toMessage;

const EMOJIS = ["❤️", "👍", "👎", "🔥", "🥰", "👏", "😁", "😂", "😮", "😢", "🙏"];

/** Контекстное меню сообщения: реакции + действия (MessageContextMenuOverlay) */
export function MessageContextMenu({ m, mine, myReaction, onClose, onReaction, onReply, onCopy, onPin, onForward, onReport, onDelete, onSelect, onEdit }:
  { m: Message; mine: boolean; myReaction?: string; onClose: () => void; onReaction: (e: string) => void; onReply: () => void; onCopy: () => void; onPin: () => void;
    onForward: () => void; onReport: () => void; onDelete: () => void; onSelect: () => void; onEdit?: () => void }) {
  const Item = ({ icon, text, onClick, danger }: { icon: string; text: string; onClick: () => void; danger?: boolean }) => (
    <button className={"flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-fg/10 " + (danger ? "text-danger" : "")} onClick={() => { onClick(); onClose(); }}>
      <Icon name={icon} size={20} className={danger ? "" : "text-fg/80"} />{text}
    </button>
  );
  return (
    <div className="fixed inset-0 z-[70] flex items-center bg-black/30 p-4 animate-fade-in" style={{ backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)" }} onClick={onClose}>
      <div className={"flex w-full flex-col " + (mine ? "items-end" : "items-start")} onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex max-w-full gap-0.5 overflow-x-auto rounded-3xl bg-surface px-2 py-1 animate-pop no-scrollbar">
          {EMOJIS.map((e, i) => (
            <button key={e} onClick={() => { onReaction(e); onClose(); }} className="rounded-full p-1 text-2xl animate-pop" style={{ background: e === myReaction ? "rgb(var(--primary) / .22)" : "transparent", animationDelay: `${i * 18}ms` }}>{e}</button>
          ))}
        </div>
        <div className="mb-2 max-w-[300px] rounded-2xl bg-surface/90 p-3 text-sm"><span className="line-clamp-3">{m.text || "Медиафайл"}</span></div>
        <div className="w-[220px] overflow-hidden rounded-2xl bg-surface/95 py-1 shadow-2xl animate-pop">
          <Item icon="reply" text="Ответить" onClick={onReply} />
          {m.text && <Item icon="attach" text="Скопировать" onClick={onCopy} />}
          {mine && m.text && onEdit && <Item icon="edit" text="Редактировать" onClick={onEdit} />}
          <Item icon="bookmark" text="Закрепить" onClick={onPin} />
          <Item icon="share" text="Переслать" onClick={onForward} />
          {!mine && <Item icon="flag" text="Пожаловаться" onClick={onReport} danger />}
          {mine && <Item icon="trash" text="Удалить" onClick={onDelete} danger />}
          <Item icon="check" text="Выбрать" onClick={onSelect} />
        </div>
      </div>
    </div>
  );
}

/** Профиль собеседника по нажатию на шапку (ChatProfileOverlay) */
export function ChatProfileOverlay({ peer, name, avatar, onClose, onProfile, onCall, onSettings }:
  { peer: string; name: string; avatar: string | null; onClose: () => void; onProfile: () => void; onCall?: () => void; onSettings: () => void }) {
  const [badges, setBadges] = useState<{ blue: boolean; yellow: boolean }>({ blue: false, yellow: false }); const [rep, setRep] = useState<{ level: number; points: number } | null>(null);
  useEffect(() => { if (peer) getDoc(doc(db, "users", peer)).then((d) => { setBadges({ blue: !!d.data()?.blueBadge, yellow: !!d.data()?.yellowBadge }); const pts = d.data()?.reputationPoints ?? (d.data()?.reputation ?? 0) * 1000; setRep({ level: d.data()?.reputation ?? Math.trunc(pts / 1000), points: pts }); }).catch(() => {}); }, [peer]);
  const Circle = ({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) => (
    <button onClick={onClick} className="tap flex flex-col items-center gap-1.5"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/20 text-primary"><Icon name={icon} size={26} /></span><span className="text-xs">{label}</span></button>
  );
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-6 animate-fade-in" style={{ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }} onClick={onClose}>
      <div className="w-full max-w-sm rounded-[32px] bg-surface/90 px-6 py-10 text-center animate-pop" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto flex h-40 w-40 items-center justify-center overflow-hidden rounded-full bg-primary/20 text-6xl font-bold text-primary">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}
        </div>
        <div className="mt-4 flex items-center justify-center gap-2 text-2xl font-extrabold">{name}<VerifiedBadge blue={badges.blue} yellow={badges.yellow} /></div>
        <div className="text-fg/60">@{peer}</div>
        {rep && <div className="mt-2 flex justify-center"><RatingBadge reputation={rep.level} reputationPoints={rep.points} /></div>}
        <div className="mt-8 flex justify-center gap-6">
          <Circle icon="user" label="Профиль" onClick={onProfile} />
          {onCall && <Circle icon="phone" label="Звонок" onClick={onCall} />}
          <Circle icon="settings" label="Настройки" onClick={onSettings} />
        </div>
      </div>
    </div>
  );
}

const DURATIONS: [number, string][] = [[0, "Выкл"], [3600000, "1 час"], [86400000, "1 день"], [604800000, "1 неделя"]];
const THEMES: [string, string][] = [["DEFAULT", "rgb(var(--primary))"], ["BLUE", "#2196F3"], ["GREEN", "#4CAF50"], ["PURPLE", "#9C27B0"], ["ORANGE", "#FF9800"]];

/** Настройки чата: цвет пузырей, обои, исчезающие сообщения */
export function ChatSettingsDialog({ chatId, chat, onDismiss }: { chatId: string; chat: Chat | null; onDismiss: () => void }) {
  const [uploading, setUploading] = useState(false); const input = useRef<HTMLInputElement>(null);
  const ref = doc(db, "chats", chatId);
  return (
    <Dialog title="Настройки чата" onDismiss={onDismiss} actions={<Button variant="text" onClick={onDismiss}>Готово</Button>}>
      <input ref={input} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setUploading(true); try { await updateDoc(ref, { wallpaperUrl: await uploadToCloudinary(f, "IMAGE") }); } catch {} setUploading(false); e.target.value = ""; }} />
      <div className="text-sm font-bold text-primary">Цветовая тема</div>
      <div className="flex gap-3">{THEMES.map(([t, c]) => (
        <button key={t} aria-label={t} onClick={() => updateDoc(ref, { theme: t })} className="h-10 w-10 rounded-full" style={{ background: c, outline: chat?.theme === t || (!chat && t === "DEFAULT") ? "3px solid rgb(var(--on-surface))" : "none", outlineOffset: 2 }} />
      ))}</div>
      <button className="flex items-center gap-3 rounded-xl py-3 text-left" onClick={() => input.current?.click()}><Icon name="gallery" size={22} className="text-primary" />Обои чата{uploading && <Spinner className="ml-auto h-5 w-5" />}</button>
      <div className="text-sm font-bold text-primary">Исчезающие сообщения</div>
      {DURATIONS.map(([d, label]) => (
        <label key={d} className="flex cursor-pointer items-center gap-3 py-1.5"><input type="radio" name="dur" checked={(chat?.disappearingDuration ?? 0) === d} onChange={() => updateDoc(ref, { disappearingDuration: d })} className="h-5 w-5 accent-[rgb(var(--primary))]" />{label}</label>
      ))}
    </Dialog>
  );
}

/** Переслать сообщение: выбор чата + «Скрыть имя отправителя» (ForwardMessageDialog) */
export function ForwardMessageDialog({ me, onForward, onDismiss }: { me: string; onForward: (chatId: string, hideSender: boolean) => void; onDismiss: () => void }) {
  const [chats, setChats] = useState<Chat[]>([]); const [q, setQ] = useState(""); const [hide, setHide] = useState(false); const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => onSnapshot(query(collection(db, "chats"), where("participants", "array-contains", me)), (s) => setChats(s.docs.map((d) => toChat(d.id, d.data())))), [me]);
  useEffect(() => { chats.forEach((c) => { const p = c.participants.find((x) => x !== me); if (p && !names[p]) getDoc(doc(db, "users", p)).then((d) => setNames((n) => ({ ...n, [p]: d.data()?.name ?? p }))).catch(() => {}); }); }, [chats]); // eslint-disable-line
  const list = useMemo(() => chats.filter((c) => { const p = c.participants.find((x) => x !== me) ?? ""; return (names[p] ?? p).toLowerCase().includes(q.toLowerCase()); }), [chats, q, names, me]);
  return (
    <Dialog title="Переслать сообщение" onDismiss={onDismiss} actions={<Button variant="text" onClick={onDismiss}>Отмена</Button>}>
      <label className="flex items-center justify-between text-sm">Скрыть имя отправителя
        <button role="switch" aria-checked={hide} onClick={() => setHide(!hide)} className={"h-8 w-[52px] rounded-full p-1 transition-colors " + (hide ? "bg-primary" : "bg-fg/30")}><span className="block h-6 w-6 rounded-full bg-white transition-transform" style={{ transform: hide ? "translateX(20px)" : "none" }} /></button>
      </label>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск чата..." className="w-full rounded-xl border border-fg/30 bg-transparent px-4 py-3 outline-none focus:border-primary" />
      <div className="no-scrollbar max-h-[280px] overflow-y-auto">
        {list.map((c) => { const p = c.participants.find((x) => x !== me) ?? ""; const n = names[p] ?? p; return (
          <button key={c.id} className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => onForward(c.id, hide)}>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">{n.slice(0, 1).toUpperCase()}</span><span className="font-medium">{n}</span>
          </button>); })}
      </div>
    </Dialog>
  );
}

/** Просмотр пересланного поста поверх чата */
export function PostViewDialog({ postId, me, onClose }: { postId: string; me: string; onClose: () => void }) {
  const [post, setPost] = useState<Post | null | undefined>(undefined); const card = usePostCardProps();
  useEffect(() => { getDoc(doc(db, "zhirpem_posts", postId)).then((d) => setPost(d.exists() ? toPost(d.id, d.data()) : null)).catch(() => setPost(null)); }, [postId]);
  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-bg animate-slide-in-right">
      <header className="flex items-center gap-2 px-2 pt-[calc(8px+env(safe-area-inset-top))]"><button onClick={onClose} aria-label="Назад" className="tap p-3"><Icon name="back" size={24} /></button><h1 className="text-xl font-bold">Пост</h1></header>
      <div className="flex-1 overflow-y-auto p-4">
        {post === undefined ? <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div> : post === null ? <p className="py-10 text-center text-fg/50">Пост не найден или удалён</p> : <PostCard post={post} me={me} {...card} />}
      </div>
    </div>
  );
}
export { runTransaction };
