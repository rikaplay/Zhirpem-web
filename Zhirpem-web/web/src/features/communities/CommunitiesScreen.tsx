"use client";
import { useEffect, useState } from "react";
import { addDoc, arrayUnion, collection, doc, onSnapshot, updateDoc, addDoc as add } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toCommunity, type Community } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/cn";

export function CommunityAvatar({ url, size }: { url?: string | null; size: number }) {
  return url
    /* eslint-disable-next-line @next/next/no-img-element */
    ? <img src={url} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    : <span className="flex shrink-0 items-center justify-center rounded-full bg-primary/20" style={{ width: size, height: size, fontSize: size * 0.5 }}><Icon name="group" size={size * 0.5} className="text-primary" /></span>;
}

export function CommunitiesScreen({ me, onBack, onOpen }: { me: string; onBack: () => void; onOpen: (id: string) => void }) {
  const [all, setAll] = useState<Community[]>([]);
  const [create, setCreate] = useState(false);
  const [join, setJoin] = useState(true);
  const [name, setName] = useState(""); const [desc, setDesc] = useState("");
  useEffect(() => onSnapshot(collection(db, "communities"), (s) => setAll(s.docs.map((d) => toCommunity(d.id, d.data()))), () => {}), []);

  const mine = all.filter((c) => c.members.includes(me) || c.creatorId === me);
  const available = all.filter((c) => !c.members.includes(me) && c.creatorId !== me);
  void add;
  const Row = ({ c, action }: { c: Community; action: React.ReactNode }) => (
    <div className="flex items-center gap-3 rounded-2xl bg-surface p-3 animate-fade-in">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpen(c.id)}>
        <CommunityAvatar url={c.avatarUrl} size={44} />
        <span className="min-w-0"><span className="block truncate font-bold">{c.name}</span><span className="block truncate text-xs text-fg/60">{c.description}</span></span>
      </button>{action}
    </div>
  );
  return (
    <div className="flex h-full flex-col bg-bg">
      {create && (
        <Dialog title="Новое сообщество" onDismiss={() => setCreate(false)}
          actions={<><Button variant="text" onClick={() => setCreate(false)}>Отмена</Button>
            <Button variant="tonal" disabled={!name.trim()} onClick={async () => {
              await addDoc(collection(db, "communities"), { name, description: desc, creatorId: me, members: [me], bannerColor: "#FF4CAF50", avatarUrl: "" });
              setName(""); setDesc(""); setCreate(false);
            }}>Создать</Button></>}>
          <TextField label="Название" value={name} onChange={(e) => setName(e.target.value)} />
          <TextField label="Описание (Тематика)" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Dialog>
      )}
      <header className="flex shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
        <h1 className="flex-1 text-xl font-bold">Сообщества</h1>
        <Button variant="tonal" className={cn("!h-9 !rounded-xl !px-3 text-sm", !join && "!bg-fg/10 !text-fg")} onClick={() => setJoin(!join)}>Вступить</Button>
        <Button variant="tonal" className="!h-9 !rounded-xl !px-3 text-sm" onClick={() => setCreate(true)}>Создать</Button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-16">
        {mine.length > 0 && (<>
          <h2 className="text-lg font-bold">Ваши сообщества:</h2>
          {mine.map((c) => <Row key={c.id} c={c} action={<Icon name="back" size={16} className="rotate-180" />} />)}
        </>)}
        {join && (<>
          <h2 className="pt-2 text-lg font-bold">Рекомендуемые:</h2>
          {available.map((c) => <Row key={c.id} c={c} action={
            <Button variant="tonal" className="!h-8 !rounded-lg !px-3 text-xs" onClick={() => updateDoc(doc(db, "communities", c.id), { members: arrayUnion(me) })}>Вступить</Button>} />)}
          {available.length === 0 && <p className="text-sm text-fg/40">Пока нет сообществ для вступления</p>}
        </>)}
      </div>
    </div>
  );
}
