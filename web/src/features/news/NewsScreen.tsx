"use client";
import { useEffect, useMemo, useState } from "react";
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDocs, increment, onSnapshot, orderBy, query, serverTimestamp, Timestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { uploadToCloudinary } from "@/lib/upload";
import { toast } from "@/lib/toast";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { ScreenHeader } from "@/features/settings/parts";

interface News { id: string; title: string; htmlBody: string; imageUrl: string; version: string; views: number; likedBy: string[]; timestamp: Timestamp | null }
const ADMIN_USERNAME = process.env.NEXT_PUBLIC_ADMIN_USERNAME || "rikaplay";
const OLD_BODY = "• добавили автоматическую проверку обновлений (BETA)<br>• немного обновили поиск<br>• пытались сделать уведомления (работают только анонсы, но они приходят)<br>• при повороте экрана приложение не перезапускается<br>• верхняя панель теперь нормально работает<br>• добавили опциональный сплэш-скрин<br>• убрана верхняя панель при горизонтальной ориентации<br>• новая нижняя панель Liquid Glass©";

/** Порт UpdateNewsScreen («Новости обновлений 🚀»): список, подробности с лайком и просмотрами, публикация для админа */
export function NewsScreen({ me, onBack }: { me: string; onBack: () => void }) {
  const [list, setList] = useState<News[]>([]); const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<News | null>(null); const [create, setCreate] = useState(false); const [del, setDel] = useState<News | null>(null);
  const [lastRead, setLastRead] = useState("");
  const isAdmin = me === ADMIN_USERNAME;
  useEffect(() => setLastRead(localStorage.getItem("last_read_news_version") ?? ""), []);
  useEffect(() => {
    // как в Android: если новости 1.5.1 ещё нет — создаётся первая запись
    getDocs(query(collection(db, "update_news"), where("version", "==", "1.5.1"))).then((s) => {
      if (s.empty) void addDoc(collection(db, "update_news"), { title: "Жирпем 1.5.1", version: "1.5.1", htmlBody: OLD_BODY, imageUrl: "https://res.cloudinary.com/dcwp4nm3e/image/upload/v1715850000/update_banner_default.jpg", timestamp: Timestamp.fromDate(new Date(2024, 4, 16)) });
    }).catch(() => {});
    return onSnapshot(query(collection(db, "update_news"), orderBy("timestamp", "desc")), (s) => {
      setList(s.docs.map((d) => ({ id: d.id, title: d.data().title ?? "", htmlBody: d.data().htmlBody ?? "", imageUrl: d.data().imageUrl ?? "", version: d.data().version ?? "", views: d.data().views ?? 0, likedBy: d.data().likedBy ?? [], timestamp: d.data().timestamp ?? null })));
      setLoading(false);
    }, () => setLoading(false));
  }, []);
  useEffect(() => { const top = list[0]?.version; if (top && top !== lastRead) localStorage.setItem("last_read_news_version", top); }, [list]); // eslint-disable-line
  const selected = sel ? list.find((n) => n.id === sel.id) ?? sel : null;
  const isRead = (n: News, i: number) => !(i === 0 && n.version !== lastRead);

  return (
    <div className="flex h-full flex-col bg-bg">
      <ScreenHeader title="Новости обновлений 🚀" onBack={onBack} right={isAdmin ? <button onClick={() => setCreate(true)} aria-label="Добавить новость" className="tap p-3 text-primary"><Icon name="plus" size={24} /></button> : undefined} />
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-24">
        {loading ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div> : list.length === 0 ? <p className="py-16 text-center text-fg/50">Пока новостей нет...</p>
          : list.map((n, i) => {
            const read = isRead(n, i); let t: ReturnType<typeof setTimeout>;
            return (
              <button key={n.id} className="tap block w-full rounded-2xl p-4 text-left animate-fade-in" style={{ background: read ? "rgb(var(--on-surface) / .06)" : "rgb(var(--primary) / .15)" }}
                onClick={() => { setSel(n); if (!read || !localStorage.getItem(`news_viewed:${n.id}`)) { localStorage.setItem(`news_viewed:${n.id}`, "1"); void updateDoc(doc(db, "update_news", n.id), { views: increment(1) }).catch(() => {}); } }}
                onPointerDown={() => { if (isAdmin) t = setTimeout(() => setDel(n), 600); }} onPointerUp={() => clearTimeout(t)} onPointerLeave={() => clearTimeout(t)}>
                <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-base font-bold">{n.title}{!read && <span className="h-2 w-2 rounded-full bg-primary" />}</span>
                  {n.timestamp && <span className="text-xs text-fg/50">{n.timestamp.toDate().toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" })}</span>}</div>
                {n.version && <div className="mt-0.5 text-xs text-primary">Версия {n.version}</div>}
              </button>
            );
          })}
      </div>
      {selected && <NewsDetail news={selected} me={me} onClose={() => setSel(null)} />}
      {create && <CreateNews onClose={() => setCreate(false)} />}
      {del && <Dialog title="Удалить новость?" onDismiss={() => setDel(null)} actions={<><Button variant="text" onClick={() => setDel(null)}>Отмена</Button>
        <Button variant="text" className="!text-danger" onClick={() => { void deleteDoc(doc(db, "update_news", del.id)).then(() => toast("Новость удалена")); setDel(null); }}>Удалить</Button></>}>
        <p>Вы действительно хотите удалить новость «{del.title}»? Это действие нельзя отменить.</p></Dialog>}
    </div>
  );
}

function NewsDetail({ news, me, onClose }: { news: News; me: string; onClose: () => void }) {
  const html = useMemo(() => sanitizeHtml(news.htmlBody), [news.htmlBody]); const liked = news.likedBy.includes(me);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4 animate-fade-in" onClick={onClose}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[28px] bg-surface animate-pop" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {news.imageUrl && <img src={news.imageUrl} alt="" className="h-[200px] w-full rounded-t-[28px] object-cover" />}
        <div className="p-6">
          <div className="flex items-center justify-between gap-2"><h2 className="text-2xl font-extrabold">{news.title}</h2>{news.version && <span className="rounded-lg bg-primary/20 px-2 py-1 text-xs font-bold text-primary">{news.version}</span>}</div>
          <div className="mt-4 text-base leading-relaxed [&_a]:text-primary [&_a]:underline" dangerouslySetInnerHTML={{ __html: html }} />
          <div className="mt-6 flex items-center gap-6">
            <button onClick={() => updateDoc(doc(db, "update_news", news.id), { likedBy: liked ? arrayRemove(me) : arrayUnion(me) }).catch(() => {})} className="tap flex items-center gap-1.5" style={{ color: liked ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .5)" }}>
              <Icon name="heart" bold={liked} size={22} />{news.likedBy.length}</button>
            <span className="flex items-center gap-1.5 text-fg/50">👁 {news.views}</span>
          </div>
          <Button className="mt-8" onClick={onClose}>Понятно</Button>
          {news.timestamp && <p className="mt-4 text-center text-xs text-fg/40">{news.timestamp.toDate().toLocaleString("ru-RU", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>}
        </div>
      </div>
    </div>
  );
}

function CreateNews({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState(""); const [version, setVersion] = useState(""); const [body, setBody] = useState(""); const [img, setImg] = useState(""); const [up, setUp] = useState(false);
  const preview = useMemo(() => sanitizeHtml(body), [body]);
  return (
    <div className="fixed inset-0 z-[85] flex flex-col bg-bg animate-slide-in-right">
      <header className="flex items-center justify-between px-2 pt-[calc(8px+env(safe-area-inset-top))]"><button onClick={onClose} aria-label="Закрыть" className="tap p-3"><Icon name="close" size={24} /></button>
        <span className="text-lg font-bold">Новая новость</span>
        <Button variant="text" disabled={!title.trim() || up} onClick={async () => { await addDoc(collection(db, "update_news"), { title, htmlBody: body, imageUrl: img, version, timestamp: serverTimestamp() }); toast("Новость опубликована!"); onClose(); }}>Опубликовать</Button></header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        <TextField label="Заголовок" value={title} onChange={(e) => setTitle(e.target.value)} /><TextField label="Версия (напр. 1.5.2)" value={version} onChange={(e) => setVersion(e.target.value)} />
        <div className="flex gap-1">
          {[["B", () => setBody(body + "<b></b>")], ["I", () => setBody(body + "<i></i>")], ["Link", () => setBody(body + "<a href='URL'>Текст</a>")]].map(([l, f]) => <button key={l as string} onClick={f as () => void} className="rounded-lg border border-fg/30 px-2 py-1 text-[11px]">{l as string}</button>)}
          <label className="cursor-pointer rounded-lg border border-fg/30 px-2 py-1 text-[11px]">Image<input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setUp(true); try { setImg(await uploadToCloudinary(f, "IMAGE")); } catch { toast("Ошибка загрузки фото"); } setUp(false); }} /></label>
        </div>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Текст (HTML)" className="h-[200px] w-full rounded-xl border border-fg/30 bg-transparent p-3 outline-none focus:border-primary" />
        {up && <div className="h-1 overflow-hidden rounded bg-primary/20"><div className="h-full w-1/3 animate-pulse bg-primary" /></div>}
        <div className="font-bold">Предпросмотр:</div>
        <div className="rounded-2xl bg-surface p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img src={img} alt="" className="mb-2 h-[100px] w-full rounded-lg object-cover" />}
          <div className="text-lg font-bold">{title}</div>{version && <div className="text-xs text-primary">Версия: {version}</div>}
          <div className="mt-2 text-sm" dangerouslySetInnerHTML={{ __html: preview }} />
        </div>
      </div>
    </div>
  );
}
