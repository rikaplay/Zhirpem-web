"use client";
import { useEffect, useMemo, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_WORDS } from "@/lib/rules";
import { awardPost, POST_AWARD_POINTS } from "@/lib/reputation";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { toast } from "@/lib/toast";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/features/settings/parts";
import { cn } from "@/lib/cn";

const TABS = ["Юзеры", "Посты", "Пуши", "Жалобы", "Цензура"];
const Card = ({ children, danger }: { children: React.ReactNode; danger?: boolean }) => <div className={cn("rounded-2xl bg-surface p-4", danger && "border-2 border-danger")}>{children}</div>;
type Rec = Record<string, any> & { id: string };

export function AdminScreen({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState(0);
  return (
    <div className="flex h-full flex-col bg-bg">
      <ScreenHeader title="Админ-панель 🛠️" onBack={onBack} />
      <div className="flex shrink-0 gap-1 px-3 pb-2">
        {TABS.map((t, i) => <button key={t} onClick={() => setTab(i)} className={cn("flex-1 rounded-xl py-2 text-[11px] font-medium", tab === i ? "bg-primary text-onprimary" : "bg-fg/10")}>{t}</button>)}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-24">
        {tab === 0 && <UsersTab />}{tab === 1 && <PostsTab />}{tab === 2 && <PushTab />}{tab === 3 && <ReportsTab />}{tab === 4 && <CensorTab />}
      </div>
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState<Rec[] | null>(null); const [q, setQ] = useState(""); const [found, setFound] = useState<Rec | null>(null); const [msg, setMsg] = useState("");
  const load = () => getDocs(collection(db, "users")).then((s) => setUsers(s.docs.map((d) => ({ ...d.data(), id: d.id })))).catch(() => setUsers([]));
  useEffect(() => { void load(); }, []);
  const badge = (blue: boolean, yellow: boolean, m: string) => found && updateDoc(doc(db, "users", found.id), { blueBadge: blue, yellowBadge: yellow }).then(() => setMsg(m));
  return (<div className="space-y-3">
    <Card>
      <div className="font-bold">Быстрый поиск и выдача прав</div><div className="mb-2 text-xs">По тегу (без @)</div>
      <div className="flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="username" className="min-w-0 flex-1 rounded-xl border border-fg/30 bg-transparent px-3 py-2 outline-none" />
        <Button variant="tonal" onClick={async () => { const d = await getDoc(doc(db, "users", q.trim().toLowerCase())); if (d.exists()) { setFound({ ...d.data(), id: d.id }); setMsg("Пользователь найден!"); } else { setFound(null); setMsg("Пользователь не найден"); } }}>Найти</Button></div>
      {found && (<div className="mt-3"><div className="font-medium">Управление: {found.name} (@{found.id})</div>
        <div className="mt-2 flex gap-2"><Button variant="tonal" onClick={() => badge(true, false, "Синяя выдана!")}>Синяя</Button><Button variant="tonal" onClick={() => badge(false, true, "Желтая выдана!")}>Желтая</Button><Button variant="tonal" onClick={() => badge(false, false, "Галочки сняты!")}>Снять</Button></div></div>)}
      {msg && <p className="mt-2 text-xs text-primary">{msg}</p>}
    </Card>
    {users === null ? <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div> : users.map((u) => <UserItem key={u.id} u={u} onChange={load} />)}
  </div>);
}
function UserItem({ u, onChange }: { u: Rec; onChange: () => void }) {
  const [color, setColor] = useState(u.nameColor ?? ""); const banned = !!u.isBanned;
  return (
    <Card>
      <div className="font-bold">Имя: {u.name ?? "Noname"}</div><div className="text-xs text-fg/50">@{u.id}</div>
      <Button className="mt-3 !h-10 !text-sm" style={{ background: banned ? undefined : "rgb(var(--error))", color: banned ? undefined : "#fff" }} onClick={() => updateDoc(doc(db, "users", u.id), { isBanned: !banned }).then(onChange)}>{banned ? "Разбанить пользователя" : "Забанить пользователя"}</Button>
      <div className="mt-3 flex gap-2"><input value={color} onChange={(e) => setColor(e.target.value)} placeholder="HEX Цвет" className="min-w-0 flex-1 rounded-xl border border-fg/30 bg-transparent px-3 py-2 outline-none" />
        <Button variant="tonal" onClick={() => updateDoc(doc(db, "users", u.id), { nameColor: color }).then(() => toast("Цвет сохранён"))}>Цвет</Button></div>
    </Card>
  );
}

function PostsTab() {
  const [posts, setPosts] = useState<Rec[] | null>(null);
  const load = () => getDocs(query(collection(db, "zhirpem_posts"), orderBy("timestamp", "desc"), limit(200))).then((s) => setPosts(s.docs.map((d) => ({ ...d.data(), id: d.id })))).catch(() => setPosts([]));
  useEffect(() => { void load(); }, []);
  if (!posts) return <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>;
  return (<div className="space-y-3">{posts.map((p) => {
    const review = p.status === "на рассмотрении";
    return (
      <Card key={p.id} danger={review}>
        {review && <div className="text-xs font-bold text-danger">ЖАЛОБА: НА РАССМОТРЕНИИ</div>}
        <div className="text-xs text-fg/50">От: {p.author ?? "Аноним"} ({p.handle ?? "@user"})</div>
        <p className="mt-1 line-clamp-3">{p.text || "Нет текста"}</p>{(p.mediaUrl || p.imageUrl) && <div className="text-xs text-primary">📎 Содержит медиа</div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="tonal" className="!h-9 text-xs" onClick={async () => { const r = await awardPost(p.id, p.handle ?? ""); toast(r === "OK" ? `Автор получил +${POST_AWARD_POINTS} репутации 🏆` : r === "ALREADY_AWARDED" ? "Этот пост уже награждён" : "Не удалось наградить пост"); void load(); }}>🏆 Наградить</Button>
          {review && <Button variant="tonal" className="!h-9 text-xs" onClick={() => updateDoc(doc(db, "zhirpem_posts", p.id), { status: "checked" }).then(load)}>Одобрить</Button>}
          <Button variant="tonal" className="!h-9 !bg-danger/20 text-xs !text-danger" onClick={() => deleteDoc(doc(db, "zhirpem_posts", p.id)).then(load)}>Удалить</Button>
        </div>
      </Card>
    );
  })}</div>);
}

function PushTab() {
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [img, setImg] = useState(""); const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Rec[]>([]); const preview = useMemo(() => sanitizeHtml(body), [body]);
  useEffect(() => onSnapshot(query(collection(db, "notifications"), where("receiverId", "==", "ALL")), (s) => setSent(s.docs.map((d) => ({ ...d.data(), id: d.id })))), []);
  return (<div className="space-y-3">
    <h2 className="text-lg font-bold">Создание уведомления</h2>
    <TextField label="Заголовок" value={title} onChange={(e) => setTitle(e.target.value)} />
    <div className="flex gap-1">{[["B", "<b></b>"], ["I", "<i></i>"], ["Link", "<a href='URL'>Текст</a>"]].map(([l, t]) => <button key={l} onClick={() => setBody(body + t)} className="rounded-lg border border-fg/30 px-2 py-1 text-[11px]">{l}</button>)}</div>
    <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Текст (HTML)" className="h-[140px] w-full rounded-xl border border-fg/30 bg-transparent p-3 outline-none focus:border-primary" />
    <TextField label="URL картинки (опционально)" value={img} onChange={(e) => setImg(e.target.value)} />
    <div className="font-bold">Предпросмотр:</div>
    <Card><div className="font-bold">{title || "Заголовок"}</div><div className="mt-1 text-sm" dangerouslySetInnerHTML={{ __html: preview }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}{img && <img src={img} alt="" className="mt-2 h-32 w-full rounded-lg object-cover" />}</Card>
    <Button loading={busy} disabled={!title.trim()} onClick={async () => {
      setBusy(true);
      try { await addDoc(collection(db, "notifications"), { title, htmlBody: body, bigPictureUrl: img, timestamp: serverTimestamp(), type: "ADMIN", receiverId: "ALL", senderName: "Zhirpem" }); toast("Отправлено всем пользователям!"); setTitle(""); setBody(""); setImg(""); }
      catch { toast("Ошибка при отправке"); } setBusy(false);
    }}>Отправить всем пользователям (DB)</Button>
    <p className="text-xs text-fg/50">Уведомление появится во вкладке «Уведомления» у всех. Push на телефоны (OneSignal) из веба не отправляются: REST-ключ нельзя хранить в браузере.</p>
    {sent.length > 0 && <h3 className="pt-2 font-bold">Отправленные</h3>}
    {sent.map((n) => <Card key={n.id}><div className="flex items-center justify-between"><span className="font-medium">{n.title}</span><button aria-label="Удалить" className="text-danger" onClick={() => deleteDoc(doc(db, "notifications", n.id))}><Icon name="trash" size={18} /></button></div></Card>)}
  </div>);
}

function ReportsTab() {
  const [list, setList] = useState<Rec[] | null>(null); const [ban, setBan] = useState<Rec | null>(null); const [days, setDays] = useState(7);
  useEffect(() => onSnapshot(query(collection(db, "moderation_reports"), orderBy("timestamp", "desc")), (s) => setList(s.docs.map((d) => ({ ...d.data(), id: d.id }))), () => setList([])), []);
  if (!list) return <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>;
  if (!list.length) return <div className="flex flex-col items-center py-20 text-center"><div className="text-5xl">🛡️</div><p className="mt-3 font-bold">Нет жалоб и нарушений на рассмотрении</p><p className="text-sm text-fg/60">Все пользователи соблюдают правила сообщества.</p></div>;
  const st: Record<string, [string, string]> = { PENDING: ["На рассмотрении", "#FF9800"], RESOLVED_BANNED: ["Забанен", "#F44336"] };
  return (<div className="space-y-3">
    {list.map((r) => { const s = st[r.status] ?? ["Отклонено", "#4CAF50"]; const hist: string[] = r.chatHistory ?? []; return (
      <Card key={r.id}>
        <div className="flex items-center justify-between"><b>Нарушитель: @{r.userId}</b><span className="rounded-lg px-2 py-0.5 text-[11px] font-bold" style={{ background: `${s[1]}26`, color: s[1] }}>{s[0]}</span></div>
        <div className="mt-1 text-xs text-fg/50">Дата: {r.timestamp ? new Date(r.timestamp).toLocaleString("ru-RU") : "—"}</div><div className="text-xs text-fg/50">Чат: {r.chatId ?? "—"}</div>
        <div className="mt-2 text-[13px] font-medium">Сообщение с нарушением:</div><div className="rounded-lg bg-fg/[.07] p-2 text-sm">{r.triggerMessage}</div>
        {hist.length > 0 && (<><div className="mt-2 text-[13px] font-medium">История переписки (последние сообщения):</div><div className="rounded-lg bg-fg/[.07] p-2 text-xs">{hist.map((h, i) => <div key={i}>{h}</div>)}</div></>)}
        {r.status === "PENDING" && (<div className="mt-3 flex gap-2">
          <Button variant="tonal" className="!h-10 flex-1 !bg-danger/20 text-xs !text-danger" onClick={() => { setDays(7); setBan(r); }}>Дать бан (7-30д)</Button>
          <Button variant="tonal" className="!h-10 flex-1 text-xs" onClick={async () => {
            const u = await getDoc(doc(db, "users", r.userId)); const n = Math.max(0, (u.data()?.warningsCount ?? 1) - 1);
            await updateDoc(doc(db, "users", r.userId), { warningsCount: n, isAccessRestricted: false, isBanned: false }); await updateDoc(doc(db, "moderation_reports", r.id), { status: "DISMISSED" });
          }}>Отменить нарушение</Button></div>)}
      </Card>); })}
    {ban && (
      <Dialog title={`Выдать бан пользователю @${ban.userId}`} onDismiss={() => setBan(null)} actions={<><Button variant="text" onClick={() => setBan(null)}>Отмена</Button>
        <Button variant="text" className="!text-danger" onClick={async () => { const until = Date.now() + days * 86_400_000;
          await updateDoc(doc(db, "users", ban.userId), { isBanned: true, isAccessRestricted: true, bannedUntil: until }); await updateDoc(doc(db, "moderation_reports", ban.id), { status: "RESOLVED_BANNED", banDays: days, bannedUntil: until }); setBan(null); }}>{`Забанить на ${days} дней`}</Button></>}>
        <p>Выберите срок блокировки (от 7 до 30 дней):</p>
        <div className="flex flex-wrap gap-2">{[7, 14, 21, 30].map((d) => <button key={d} onClick={() => setDays(d)} className={cn("rounded-lg border px-3 py-1.5 text-sm", days === d ? "border-transparent bg-primary/25" : "border-fg/30")}>{d} дней</button>)}</div>
      </Dialog>)}
  </div>);
}

function CensorTab() {
  const [words, setWords] = useState<string[]>([]); const [w, setW] = useState(""); const [q, setQ] = useState("");
  useEffect(() => onSnapshot(doc(db, "app_config", "censorship"), (s) => setWords(((s.data()?.words as string[]) ?? DEFAULT_WORDS))), []);
  const save = (l: string[], m: string) => setDoc(doc(db, "app_config", "censorship"), { words: l }).then(() => toast(m));
  const shown = words.filter((x) => x.toLowerCase().includes(q.toLowerCase()));
  return (<div className="space-y-3">
    <h2 className="text-lg font-bold">Управление цензурой 🤬</h2><p className="text-sm text-fg/60">Всего слов в словаре: {words.length}</p>
    <Card><div className="text-[13px] font-semibold">Добавить запрещенное слово / фразу:</div>
      <div className="mt-2 flex gap-2"><input value={w} onChange={(e) => setW(e.target.value)} placeholder="слово..." className="min-w-0 flex-1 rounded-xl border border-fg/30 bg-transparent px-3 py-2 outline-none" />
        <Button variant="tonal" disabled={!w.trim()} onClick={() => { const t = w.trim().toLowerCase(); if (!words.includes(t)) void save([t, ...words], "Список цензуры обновлен"); setW(""); }}>Добавить</Button></div></Card>
    <div className="flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по словарю..." className="min-w-0 flex-1 rounded-xl border border-fg/30 bg-transparent px-3 py-2 outline-none" />
      <Button variant="tonal" onClick={() => save(DEFAULT_WORDS, "Сброшено к исходному списку")}>Сброс</Button></div>
    {shown.length === 0 ? <p className="text-fg/50">Слова не найдены</p> : shown.map((x) => <div key={x} className="flex items-center justify-between rounded-xl bg-surface px-4 py-2.5"><span>{x}</span><button aria-label="Удалить" className="text-danger" onClick={() => save(words.filter((y) => y !== x), "Список цензуры обновлен")}><Icon name="trash" size={18} /></button></div>)}
  </div>);
}
