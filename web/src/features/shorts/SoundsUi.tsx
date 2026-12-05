"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { compactCount, deleteSound, formatDuration, shortThumbUrl, SHORT_MAX_MS, toShort, toSound, toggleFavoriteSound, uploadSoundFile, type ShortSound, type ShortVideo } from "@/lib/shorts";
import { toast } from "@/lib/toast";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/cn";

export function ShortThumb({ v, onClick, showViews = true }: { v: ShortVideo; onClick: () => void; showViews?: boolean }) {
  return (
    <button onClick={onClick} className="tap relative aspect-[9/16] overflow-hidden rounded-xl bg-fg/10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shortThumbUrl(v.videoUrl)} alt="" className="h-full w-full object-cover" loading="lazy" />
      {showViews && <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 text-xs font-semibold text-white" style={{ textShadow: "0 1px 3px #000" }}><Icon name="play" size={12} bold />{compactCount(v.views)}</span>}
    </button>
  );
}
export const SoundDisc = ({ size }: { size: number }) => <span className="flex shrink-0 items-center justify-center rounded-full border-[5px] border-[#222] bg-gradient-to-br from-[#555] to-[#111] text-white" style={{ width: size, height: size }}><Icon name="music" size={size * 0.45} /></span>;
export function TopBar({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) {
  return <header className="flex shrink-0 items-center gap-1 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
    <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button><h1 className="flex-1 text-xl font-bold">{title}</h1>{right}</header>;
}

/** Предпрослушивание звуков: играет один за раз */
function usePreviewer() {
  const a = useRef<HTMLAudioElement | null>(null); const [id, setId] = useState<string | null>(null);
  const stop = () => { a.current?.pause(); a.current = null; setId(null); };
  const toggle = (s: ShortSound) => { if (id === s.id) { stop(); return; } a.current?.pause(); const el = new Audio(s.audioUrl); el.onended = () => setId(null); void el.play().catch(() => toast("Не удалось воспроизвести")); a.current = el; setId(s.id); };
  useEffect(() => () => { a.current?.pause(); }, []);
  return { id, toggle, stop };
}

function SoundRow({ s, me, playing, pickMode, onToggle, onPick, onOpen, onLongPress }: { s: ShortSound; me: string; playing: boolean; pickMode: boolean; onToggle: () => void; onPick: () => void; onOpen: () => void; onLongPress: () => void }) {
  const fav = s.favoritedBy.includes(me); const t = useRef<ReturnType<typeof setTimeout>>();
  return (
    <div className="flex items-center gap-3 rounded-2xl p-2 active:bg-fg/5" onPointerDown={() => { if (s.authorUsername === me) t.current = setTimeout(onLongPress, 600); }} onPointerUp={() => clearTimeout(t.current)} onPointerLeave={() => clearTimeout(t.current)}>
      <button onClick={onToggle} aria-label={playing ? "Остановить" : "Прослушать"} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary"><Icon name={playing ? "pause" : "play"} bold size={22} /></button>
      <button className="min-w-0 flex-1 text-left" onClick={onOpen}><span className="block truncate font-bold">{s.title}</span><span className="block truncate text-xs text-fg/55">@{s.authorUsername} · {formatDuration(s.durationMs)} · {compactCount(s.uses)} видео</span></button>
      <button aria-label="В избранное" onClick={() => { void toggleFavoriteSound(s, me, !fav); }} style={{ color: fav ? "#FFD700" : "rgb(var(--on-surface) / .5)" }}><Icon name="star" bold={fav} size={24} /></button>
      {pickMode && <button onClick={onPick} className="rounded-xl bg-primary px-3 py-1.5 text-sm font-bold text-onprimary">Выбрать</button>}
    </div>
  );
}

const TABS = ["Популярные", "Новые", "Избранные", "Мои"];
/** Порт SoundLibraryScreen: библиотека звуков с поиском, избранным, загрузкой своих; pickMode — выбор звука для съёмки */
export function SoundLibrary({ me, pickMode = false, onBack, onPick, onOpenSound }: { me: string; pickMode?: boolean; onBack: () => void; onPick?: (s: ShortSound) => void; onOpenSound?: (id: string) => void }) {
  const [tab, setTab] = useState(0); const [sounds, setSounds] = useState<ShortSound[] | null>(null); const [q, setQ] = useState(""); const prev = usePreviewer();
  const [del, setDel] = useState<ShortSound | null>(null); const [file, setFile] = useState<{ f: File; ms: number } | null>(null); const [title, setTitle] = useState(""); const [up, setUp] = useState<number | null>(null); const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setSounds(null);
    const base = collection(db, "sounds");
    const qq = tab === 0 ? query(base, orderBy("uses", "desc"), limit(60)) : tab === 1 ? query(base, orderBy("timestamp", "desc"), limit(60)) : tab === 2 ? query(base, where("favoritedBy", "array-contains", me)) : query(base, where("authorUsername", "==", me));
    return onSnapshot(qq, (s) => { let l = s.docs.map((d) => toSound(d.id, d.data())); if (tab === 2) l = l.sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase())); if (tab === 3) l = l.sort((a, b) => (b.timestamp?.toMillis() ?? 0) - (a.timestamp?.toMillis() ?? 0)); setSounds(l); }, () => setSounds([]));
  }, [tab, me]);
  const shown = useMemo(() => { const s = q.trim().toLowerCase(); return !sounds ? null : s ? sounds.filter((x) => x.title.toLowerCase().includes(s) || x.authorUsername.toLowerCase().includes(s)) : sounds; }, [sounds, q]);
  const pickFile = (f?: File) => { if (!f) return; const a = new Audio(URL.createObjectURL(f)); a.onloadedmetadata = () => { const ms = Math.round(a.duration * 1000); if (ms > SHORT_MAX_MS) toast("Звук должен быть не длиннее 3 минут"); else { setFile({ f, ms }); setTitle(f.name.replace(/\.[^.]+$/, "")); } }; a.onerror = () => toast("Не удалось прочитать файл"); };
  return (
    <div className="flex h-full flex-col bg-bg">
      <TopBar title={pickMode ? "Выбрать звук" : "Звуки"} onBack={() => { prev.stop(); onBack(); }} right={<button onClick={() => input.current?.click()} className="mr-2 rounded-xl bg-primary px-3.5 py-2 text-[13px] font-semibold text-onprimary">Загрузить</button>} />
      <input ref={input} type="file" accept="audio/*" hidden onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="px-4 pb-2"><div className="flex items-center rounded-[28px] bg-fg/[.07] px-4"><Icon name="search" size={18} className="text-fg/50" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск звука или автора" className="h-11 flex-1 bg-transparent px-3 outline-none" /></div></div>
      <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-4 pb-2">{TABS.map((t, i) => <button key={t} onClick={() => setTab(i)} className={cn("shrink-0 rounded-full px-4 py-1.5 text-sm", tab === i ? "bg-primary text-onprimary" : "bg-fg/10")}>{t}</button>)}</div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-24">
        {shown === null ? <div className="flex justify-center py-12"><Spinner className="h-8 w-8" /></div> : shown.length === 0 ? <p className="px-8 py-16 text-center text-fg/55">{tab === 2 ? "Добавляйте звуки в избранное звездой, и они появятся здесь" : tab === 3 ? "Вы ещё не загружали звуки. Загруженный звук можно удалить удержанием" : "Звуков пока нет. Загрузите первый!"}</p>
          : shown.map((s) => <SoundRow key={s.id} s={s} me={me} playing={prev.id === s.id} pickMode={pickMode} onToggle={() => prev.toggle(s)} onPick={() => { prev.stop(); onPick?.(s); }} onOpen={() => { prev.stop(); onOpenSound?.(s.id); }} onLongPress={() => setDel(s)} />)}
      </div>
      {file && (
        <Dialog title="Новый звук" onDismiss={() => up === null && setFile(null)} actions={<><Button variant="text" disabled={up !== null} onClick={() => setFile(null)}>Отмена</Button>
          <Button variant="tonal" loading={up !== null} onClick={async () => { setUp(0); try { await uploadSoundFile(me, file.f, title, file.ms, setUp); toast("Звук добавлен в библиотеку"); setFile(null); } catch (e: any) { toast(e?.message || "Не удалось загрузить"); } setUp(null); }}>Загрузить</Button></>}>
          <TextField label="Название" value={title} onChange={(e) => setTitle(e.target.value)} /><p className="text-xs text-fg/60">После загрузки звук появится в общей библиотеке, и под него смогут снимать все.</p>
          {up !== null && <div className="h-1 overflow-hidden rounded bg-primary/20"><div className="h-full bg-primary transition-[width]" style={{ width: `${up * 100}%` }} /></div>}
        </Dialog>)}
      {del && <Dialog title="Удалить звук?" onDismiss={() => setDel(null)} actions={<><Button variant="text" onClick={() => setDel(null)}>Отмена</Button>
        <Button variant="text" className="!text-danger" onClick={() => { void deleteSound(del); toast("Звук удалён"); setDel(null); }}>Удалить</Button></>}><p>Звук «{del.title}» пропадёт из библиотеки. Уже опубликованные видео не изменятся.</p></Dialog>}
    </div>
  );
}

/** Порт SoundDetailScreen: звук, «Снять видео» под него, видео с этим звуком */
export function SoundDetail({ id, me, onBack, onCreate, onOpenViewer }: { id: string; me: string; onBack: () => void; onCreate: (s: ShortSound) => void; onOpenViewer: (v: ShortVideo[], i: number) => void }) {
  const [sound, setSound] = useState<ShortSound | null>(null); const [gone, setGone] = useState(false); const [videos, setVideos] = useState<ShortVideo[] | null>(null); const prev = usePreviewer(); const [del, setDel] = useState(false);
  useEffect(() => { getDocs(query(collection(db, "shorts"), where("soundId", "==", id))).then((s) => setVideos(s.docs.map((d) => toShort(d.id, d.data())).sort((a, b) => b.likes - a.likes))).catch(() => setVideos([])); return onSnapshot(doc(db, "sounds", id), (d) => d.exists() ? setSound(toSound(d.id, d.data())) : setGone(true)); }, [id]);
  const fav = !!sound?.favoritedBy.includes(me);
  return (
    <div className="flex h-full flex-col bg-bg">
      <TopBar title="Звук" onBack={() => { prev.stop(); onBack(); }} right={sound?.authorUsername === me ? <button className="p-3 text-danger" aria-label="Удалить звук" onClick={() => setDel(true)}><Icon name="trash" size={22} /></button> : undefined} />
      <div className="flex-1 overflow-y-auto p-4 pb-24">
        {gone ? <p className="py-16 text-center text-fg/60">Этот звук удалён</p> : !sound ? <div className="flex justify-center py-12"><Spinner className="h-8 w-8" /></div> : (<>
          <div className="flex items-center gap-4"><SoundDisc size={72} /><div className="min-w-0 flex-1"><div className="truncate text-lg font-bold">{sound.title}</div><div className="text-sm text-fg/60">@{sound.authorUsername}</div><div className="text-xs text-fg/50">{formatDuration(sound.durationMs)} · {compactCount(sound.uses)} видео</div></div></div>
          <div className="mt-4 flex gap-2">
            <button onClick={() => prev.toggle(sound)} className="tap flex h-12 w-12 items-center justify-center rounded-xl bg-primary/20 text-primary" aria-label="Прослушать"><Icon name={prev.id === sound.id ? "pause" : "play"} bold size={24} /></button>
            <Button className="!h-12 flex-1" onClick={() => { prev.stop(); onCreate(sound); }}>Снять видео</Button>
            <button onClick={() => void toggleFavoriteSound(sound, me, !fav)} className="tap flex h-12 w-12 items-center justify-center rounded-xl bg-fg/10" aria-label="В избранное" style={{ color: fav ? "#FFD700" : undefined }}><Icon name="star" bold={fav} size={24} /></button>
          </div>
          <div className="mt-5">{videos === null ? <div className="flex justify-center py-8"><Spinner className="h-7 w-7" /></div> : videos.length === 0 ? <p className="py-8 text-center text-fg/55">Под этот звук ещё никто не снимал. Будьте первым!</p>
            : <div className="grid grid-cols-3 gap-1.5">{videos.map((v, i) => <ShortThumb key={v.id} v={v} onClick={() => onOpenViewer(videos, i)} />)}</div>}</div>
        </>)}
      </div>
      {del && sound && <Dialog title="Удалить звук?" onDismiss={() => setDel(false)} actions={<><Button variant="text" onClick={() => setDel(false)}>Отмена</Button><Button variant="text" className="!text-danger" onClick={() => { void deleteSound(sound); toast("Звук удалён"); onBack(); }}>Удалить</Button></>}><p>Звук пропадёт из библиотеки.</p></Dialog>}
    </div>
  );
}
