"use client";
import { useEffect, useRef, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadToCloudinary } from "@/lib/upload";
import { addMember, createGroup, GROUP_MAX, removeMember, searchUsers, useUser } from "@/lib/groups";
import { toast } from "@/lib/toast";
import type { Chat } from "@/lib/types";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { GroupAvatar, MemberAvatar } from "./GroupAvatar";

const field = "w-full rounded-xl border border-fg/30 bg-transparent px-4 py-3 outline-none focus:border-primary";

function Name({ username }: { username: string }) { return <>{useUser(username).name}</>; }

function UserSearch({ exclude, onPick }: { exclude: string[]; onPick: (u: string) => void }) {
  const [q, setQ] = useState(""); const [found, setFound] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => searchUsers(q).then((r) => alive && setFound(r)).catch(() => {}), 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по юзернейму" className={field} />
      <div className="max-h-[220px] overflow-y-auto">
        {found.filter((u) => !exclude.includes(u)).map((u) => (
          <button key={u} onClick={() => onPick(u)} className="flex w-full items-center gap-3 py-2 text-left">
            <MemberAvatar username={u} size={40} /><span><span className="block font-medium"><Name username={u} /></span><span className="text-xs text-fg/50">@{u}</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}

function AvatarPicker({ url, participants, onUrl }: { url: string | null; participants: string[]; onUrl?: (u: string) => void }) {
  const input = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col items-center gap-1">
      <button disabled={!onUrl || busy} onClick={() => input.current?.click()} aria-label="Сменить аватарку" className="relative">
        <GroupAvatar url={url} participants={participants} size={96} />
        {busy && <span className="absolute inset-0 flex items-center justify-center"><Spinner className="h-8 w-8" /></span>}
      </button>
      {onUrl && <button className="text-sm text-primary" onClick={() => input.current?.click()}>Сменить аватарку</button>}
      <input ref={input} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
        setBusy(true);
        try { onUrl?.(await uploadToCloudinary(f, "IMAGE")); } catch { toast("Не удалось загрузить фото"); }
        setBusy(false);
      }} />
    </div>
  );
}

export function CreateGroupDialog({ me, onCreated, onDismiss }: { me: string; onCreated: (id: string) => void; onDismiss: () => void }) {
  const [name, setName] = useState(""); const [avatar, setAvatar] = useState<string | null>(null);
  const [members, setMembers] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const create = () => { setBusy(true); createGroup(me, name, avatar, members).then(onCreated).catch(() => { setBusy(false); toast("Не удалось создать группу"); }); };
  return (
    <Dialog title="Новая группа" onDismiss={onDismiss} actions={<><Button variant="text" onClick={onDismiss}>Отмена</Button><Button variant="tonal" disabled={!name.trim() || !members.length || busy} onClick={create}>Создать</Button></>}>
      <AvatarPicker url={avatar} participants={[me, ...members]} onUrl={setAvatar} />
      <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Название группы" className={field} />
      <p className="text-sm text-fg/60">Участники: {members.length + 1} из {GROUP_MAX}</p>
      <div className="flex flex-wrap gap-2">
        {members.map((u) => <button key={u} onClick={() => setMembers((m) => m.filter((x) => x !== u))} className="flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-sm"><Name username={u} /><Icon name="close" size={14} /></button>)}
      </div>
      <UserSearch exclude={[me, ...members]} onPick={(u) => members.length + 1 < GROUP_MAX ? setMembers((m) => [...m, u]) : toast(`Не больше ${GROUP_MAX} человек`)} />
    </Dialog>
  );
}

export function GroupInfoDialog({ chat, me, onDismiss, onOpenProfile, onAppearance }: { chat: Chat; me: string; onDismiss: () => void; onOpenProfile: (u: string) => void; onAppearance: () => void }) {
  const owner = chat.ownerId === me; const ref = doc(db, "chats", chat.id);
  const [name, setName] = useState(chat.name); const [desc, setDesc] = useState(chat.description);
  const [adding, setAdding] = useState(false); const [removing, setRemoving] = useState<string | null>(null);
  const update = (data: Record<string, any>) => updateDoc(ref, data).catch(() => toast("Не удалось сохранить"));
  const changed = owner && !!name.trim() && (name.trim() !== chat.name || desc.trim() !== chat.description);
  return (
    <Dialog title="Группа" onDismiss={onDismiss} actions={<>{changed && <Button variant="tonal" onClick={() => update({ name: name.trim(), description: desc.trim() })}>Сохранить</Button>}<Button variant="text" onClick={onDismiss}>Закрыть</Button></>}>
      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto">
        <AvatarPicker url={chat.avatarUrl} participants={chat.participants} onUrl={owner ? (u) => update({ avatarUrl: u }) : undefined} />
        {owner && chat.avatarUrl && <button className="text-sm text-fg/50" onClick={() => update({ avatarUrl: null })}>Убрать аватарку</button>}
        <input value={name} maxLength={60} readOnly={!owner} onChange={(e) => setName(e.target.value)} aria-label="Название" className={field} />
        {(owner || desc) && <textarea value={desc} maxLength={250} readOnly={!owner} onChange={(e) => setDesc(e.target.value)} placeholder="Описание" className={field} />}
        {owner && (<>
          <label className="flex items-center justify-between gap-3 text-sm">Участники могут постить от лица группы
            <input type="checkbox" checked={chat.membersCanPost} onChange={(e) => update({ membersCanPost: e.target.checked })} className="h-5 w-5 accent-[rgb(var(--primary))]" /></label>
          <Button variant="tonal" onClick={onAppearance}>Оформление: цвет, обои, таймер</Button>
        </>)}
        <div className="flex items-center justify-between font-bold">Участники: {chat.participants.length} из {GROUP_MAX}
          {chat.participants.length < GROUP_MAX && <button className="text-primary" onClick={() => setAdding((v) => !v)}>{adding ? "Готово" : "Добавить"}</button>}</div>
        {adding && <UserSearch exclude={chat.participants} onPick={(u) => addMember(chat.id, u).catch(() => toast("Не удалось добавить"))} />}
        {chat.participants.map((u) => (
          <div key={u} className="flex items-center gap-3">
            <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpenProfile(u)}>
              <MemberAvatar username={u} size={40} /><span className="min-w-0"><span className="block truncate"><Name username={u} /></span><span className="text-xs text-fg/50">{u === chat.ownerId ? "владелец" : `@${u}`}</span></span>
            </button>
            {owner && u !== me && <button aria-label="Удалить из группы" onClick={() => setRemoving(u)}><Icon name="close" size={18} /></button>}
          </div>
        ))}
        {removing
          ? <div className="flex items-center justify-between gap-2 text-sm">{removing === me ? "Выйти из группы?" : `Удалить @${removing}?`}
              <span><Button variant="text" onClick={() => setRemoving(null)}>Нет</Button><Button variant="tonal" onClick={() => { removeMember(chat.id, removing).catch(() => toast("Не удалось выполнить действие")); setRemoving(null); }}>Да</Button></span></div>
          : <button className="py-2 text-danger" onClick={() => setRemoving(me)}>Выйти из группы</button>}
      </div>
    </Dialog>
  );
}
