"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { notifyFollowed } from "@/lib/notify";
import { formatRelativeTime } from "@/lib/relativeTime";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { toast } from "@/lib/toast";
import { useUserAvatar } from "@/lib/useUserAvatar";
import type { Timestamp } from "firebase/firestore";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";

type NType = "CHAT_MESSAGE" | "LIKE" | "COMMENT" | "FOLLOW" | "ADMIN";
interface N { id: string; senderId: string; username: string; avatar: string; type: NType; targetText: string; userComment: string; timestamp: Timestamp | null; receiverId: string; postId: string | null; bigPictureUrl: string }

function parse(id: string, d: Record<string, any>): N {
  const t = d.type === "MESSAGE" ? "CHAT_MESSAGE" : (["CHAT_MESSAGE", "LIKE", "COMMENT", "FOLLOW", "ADMIN"].includes(d.type) ? d.type : "LIKE");
  return { id, senderId: d.senderId ?? "", username: d.senderName ?? "Пользователь", avatar: d.senderAvatarUrl ?? "", type: t, targetText: d.title ?? d.targetText ?? "",
    userComment: d.htmlBody ?? d.userComment ?? d.text ?? "", timestamp: d.timestamp ?? null, receiverId: d.receiverId ?? "", postId: d.postId ?? null, bigPictureUrl: d.bigPictureUrl ?? "" };
}
const BADGE: Record<NType, [string, string]> = {
  LIKE: ["heart", "#EF5350"], COMMENT: ["chat", "rgb(var(--primary))"], FOLLOW: ["user", "#4CAF50"], CHAT_MESSAGE: ["send", "#2196F3"], ADMIN: ["bell", "#FF9800"],
};
const ACTION: Record<NType, string> = { LIKE: "оценил(а) вашу запись", COMMENT: "прокомментировал(а) вашу запись", FOLLOW: "подписался(-ась) на вас", CHAT_MESSAGE: "отправил(а) вам сообщение", ADMIN: "" };

/** Порт NotificationsScreen: личные + общие (ALL) уведомления, свайп вправо — удалить, «Подписаться» в ответ */
export function NotificationsScreen({ me, onUserClick }: { me: string; onUserClick: (u: string) => void }) {
  const [personal, setPersonal] = useState<N[]>([]);
  const [broadcast, setBroadcast] = useState<N[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [followedBack, setFollowedBack] = useState<Set<string>>(new Set());

  useEffect(() => { try { setHidden(new Set(JSON.parse(localStorage.getItem("hidden_notifications") || "[]"))); } catch {} }, []);
  useEffect(() => {
    if (!me) { setLoading(false); return; }
    const a = onSnapshot(query(collection(db, "notifications"), where("receiverId", "==", me)),
      (s) => { setFailed(false); setPersonal(s.docs.map((d) => parse(d.id, d.data()))); setLoading(false); }, () => { setFailed(true); setLoading(false); });
    const b = onSnapshot(query(collection(db, "notifications"), where("receiverId", "==", "ALL")),
      (s) => { setBroadcast(s.docs.map((d) => parse(d.id, d.data()))); setLoading(false); }, () => {});
    return () => { a(); b(); };
  }, [me]);

  const list = useMemo(() => [...personal, ...broadcast].filter((n) => !hidden.has(n.id))
    .sort((a, b) => (b.timestamp?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (a.timestamp?.toMillis() ?? Number.MAX_SAFE_INTEGER)), [personal, broadcast, hidden]);

  const remove = (n: N) => {
    if (n.receiverId === "ALL") { const u = new Set(hidden).add(n.id); localStorage.setItem("hidden_notifications", JSON.stringify([...u])); setHidden(u); }
    else void deleteDoc(doc(db, "notifications", n.id)).then(() => toast("Удалено"));
  };
  const followBack = async (n: N) => {
    if (!me || !n.senderId) return;
    setFollowedBack((s) => new Set(s).add(n.senderId));
    const ex = await getDocs(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", n.senderId)));
    if (ex.empty) { await addDoc(collection(db, "follows"), { follower: me, following: n.senderId, timestamp: serverTimestamp() }); notifyFollowed(me, n.senderId); }
  };

  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="flex shrink-0 items-center px-4 pt-[env(safe-area-inset-top)]" style={{ height: "calc(64px + env(safe-area-inset-top))" }}>
        <h1 className="text-[22px] font-bold">Уведомления</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto pb-32">
        {loading ? <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>
          : list.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-fg/40">
              <Icon name="heart" size={64} /><p className="mt-4 text-base">{failed ? "Не удалось загрузить уведомления" : "Здесь пока пусто"}</p>
            </div>
          ) : list.map((n) => <Row key={n.id} n={n} followed={followedBack.has(n.senderId)} onDelete={() => remove(n)} onFollow={() => followBack(n)} onUser={onUserClick} />)}
      </div>
    </div>
  );
}

function Row({ n, followed, onDelete, onFollow, onUser }: { n: N; followed: boolean; onDelete: () => void; onFollow: () => void; onUser: (u: string) => void }) {
  const live = useUserAvatar(n.senderId);
  const img = n.type === "ADMIN" ? "/jirpem_logo.png" : avatarUrl(live || n.avatar, 112);
  const [dx, setDx] = useState(0); const [gone, setGone] = useState(false);
  const start = useRef<number | null>(null);
  const [icon, color] = BADGE[n.type];
  const html = useMemo(() => (n.type === "ADMIN" && n.userComment ? sanitizeHtml(n.userComment) : ""), [n]);

  return (
    <div className="relative overflow-hidden" style={{ maxHeight: gone ? 0 : 400, opacity: gone ? 0 : 1, transition: "max-height .25s ease, opacity .25s ease" }}>
      <div className="absolute inset-0 flex items-center px-5 text-white" style={{ background: dx > 8 ? `rgba(244,67,54,${Math.min(0.8, dx / 120)})` : "transparent" }}><Icon name="trash" size={24} /></div>
      <div className="relative flex items-start gap-4 border-b border-fg/[.08] bg-bg px-4 py-2.5"
        style={{ transform: `translateX(${dx}px)`, transition: start.current === null ? "transform .2s ease" : "none", touchAction: "pan-y" }}
        onPointerDown={(e) => { start.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (start.current !== null) setDx(Math.max(0, e.clientX - start.current)); }}
        onPointerUp={() => { const d = dx; start.current = null; if (d > 110) { setDx(500); setGone(true); setTimeout(onDelete, 250); } else setDx(0); }}
        onPointerCancel={() => { start.current = null; setDx(0); }}>
        <button className="relative h-12 w-12 shrink-0" onClick={() => n.type !== "ADMIN" && n.senderId && onUser(n.senderId)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img || "https://placehold.co/100x100"} alt="" className="h-11 w-11 rounded-full bg-fg/10 object-cover" />
          <span className="absolute bottom-0 right-0 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-bg text-white" style={{ background: color }}>
            <Icon name={icon} size={11} bold />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[15px]"><b>{n.type === "ADMIN" ? "Zhirpem" : n.username}</b>{ACTION[n.type] && ` ${ACTION[n.type]}`}</p>
          {n.type === "ADMIN" ? (<>
            {n.targetText && <p className="mt-1 font-bold">{n.targetText}</p>}
            {html && <div className="mt-1 text-sm [&_a]:text-primary [&_a]:underline" dangerouslySetInnerHTML={{ __html: html }} />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {n.bigPictureUrl && <img src={n.bigPictureUrl} alt="" className="mt-2 h-[200px] w-full rounded-lg object-cover" />}
          </>) : n.type === "COMMENT" && n.userComment ? <p className="mt-0.5 line-clamp-2 text-sm text-fg/80">{n.userComment}</p>
            : n.targetText ? <p className="mt-0.5 line-clamp-2 text-sm text-fg/60">{n.targetText}</p> : null}
          <p className="mt-0.5 text-xs text-fg/50">{formatRelativeTime(n.timestamp)}</p>
        </div>
        {n.type === "FOLLOW" && (
          <button onClick={onFollow} disabled={followed} className="tap h-[34px] shrink-0 self-center rounded-[18px] px-3.5 text-[13px] font-semibold"
            style={{ background: followed ? "rgb(var(--on-surface) / .12)" : "rgb(var(--primary))", color: followed ? "rgb(var(--on-surface) / .7)" : "rgb(var(--on-primary))" }}>
            {followed ? "Вы читаете" : "Подписаться"}
          </button>
        )}
      </div>
    </div>
  );
}
