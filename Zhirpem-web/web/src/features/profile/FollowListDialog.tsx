"use client";
import { useEffect, useState } from "react";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

function UserItem({ uid, onClick }: { uid: string; onClick: (u: string) => void }) {
  const [u, setU] = useState<{ name: string; avatarUrl?: string; blueBadge?: boolean } | null>(null);
  useEffect(() => { getDoc(doc(db, "users", uid)).then((d) => d.exists() && setU(d.data() as any)).catch(() => {}); }, [uid]);
  return (
    <button className="flex w-full items-center gap-3 py-2 text-left" onClick={() => onClick(uid)}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-bold text-primary">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {u?.avatarUrl ? <img src={avatarUrl(u.avatarUrl, 80) ?? ""} alt="" className="h-full w-full object-cover" /> : (u?.name || uid).slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 font-bold">{u?.name || uid}{u?.blueBadge && <Icon name="verified" size={14} className="text-primary" />}</span>
        <span className="text-xs text-fg/60">@{uid}</span>
      </span>
    </button>
  );
}

/** Порт FollowListDialog: подписчики (following == user) или подписки (follower == user) */
export function FollowListDialog({ username, type, onUserClick, onDismiss }: { username: string; type: "followers" | "following"; onUserClick: (u: string) => void; onDismiss: () => void }) {
  const [list, setList] = useState<string[] | null>(null);
  useEffect(() => {
    const field = type === "followers" ? "following" : "follower"; const target = type === "followers" ? "follower" : "following";
    return onSnapshot(query(collection(db, "follows"), where(field, "==", username)), (s) => setList([...new Set(s.docs.map((d) => String(d.data()[target])))]), () => setList([]));
  }, [username, type]);
  return (
    <Dialog title={type === "followers" ? "Подписчики" : "Подписки"} onDismiss={onDismiss} actions={<Button variant="text" onClick={onDismiss}>Закрыть</Button>}>
      <div className="no-scrollbar h-[380px] overflow-y-auto">
        {list === null ? <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>
          : list.length === 0 ? <div className="flex h-full items-center justify-center text-fg/60">Список пуст</div>
          : list.map((u) => <UserItem key={u} uid={u} onClick={(x) => { onDismiss(); onUserClick(x); }} />)}
      </div>
    </Dialog>
  );
}
