"use client";
import { useEffect, useRef, useState } from "react";
import { addDoc, collection, doc, getDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { addPoints } from "@/lib/reputation";
import { extractKeywords } from "@/lib/keywords";
import { uploadToCloudinary } from "@/lib/upload";
import { extractWaveform, fallbackWave, fileTitle, type Waveform } from "@/lib/audio";
import { getPref } from "@/lib/prefs";
import { toast } from "@/lib/toast";
import type { MediaType, PollData, UserDoc } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { CreatePoll } from "@/features/feed/Poll";

const MAX_POST_MEDIA = 10;
interface Item { file: File; type: MediaType; url: string }
const RU_MONTHS = ["янв.", "февр.", "мар.", "апр.", "мая", "июн.", "июл.", "авг.", "сент.", "окт.", "нояб.", "дек."];

/** Порт ComposePostDialog: текст, до 10 файлов (фото/видео/GIF) или один аудиотрек, опрос, публикация (+50 репутации) */
export function ComposePostDialog({ name, username, onDismiss }: { name: string; username: string; onDismiss: () => void }) {
  const [text, setText] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [waves, setWaves] = useState<Record<string, Waveform>>({});
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [idx, setIdx] = useState(0);
  const [pollOpen, setPollOpen] = useState(false);
  const [poll, setPoll] = useState<PollData>({ question: "", options: [], anonymous: true, multipleChoice: false, votes: {} });
  const [me, setMe] = useState<UserDoc>({});
  const [closing, setClosing] = useState(false);
  const refs = { image: useRef<HTMLInputElement>(null), video: useRef<HTMLInputElement>(null), gif: useRef<HTMLInputElement>(null), audio: useRef<HTMLInputElement>(null), camera: useRef<HTMLInputElement>(null) };

  useEffect(() => { getDoc(doc(db, "users", username)).then((d) => d.exists() && setMe(d.data() as UserDoc)).catch(() => {}); }, [username]);
  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), []); // eslint-disable-line

  const close = () => { setClosing(true); setTimeout(onDismiss, 220); };

  const add = (files: FileList | null, type: MediaType) => {
    if (!files) return;
    let cur = [...items];
    for (const f of Array.from(files)) {
      const t: MediaType = type === "IMAGE" && f.type === "image/gif" ? "GIF" : type;
      const hasAudio = cur.some((i) => i.type === "AUDIO");
      if ((t === "AUDIO" && cur.length) || (hasAudio && t !== "AUDIO")) { toast("Аудио нельзя смешивать с фото и видео, в посте только один трек"); continue; }
      if (cur.length >= MAX_POST_MEDIA) { toast(`Не больше ${MAX_POST_MEDIA} файлов в одном посте`); break; }
      const it = { file: f, type: t, url: URL.createObjectURL(f) };
      cur = [...cur, it];
      if (t === "AUDIO") extractWaveform(f).then((w) => setWaves((s) => ({ ...s, [it.url]: w })));
    }
    setItems(cur);
  };

  const canSend = (text.trim().length > 0 || items.length > 0) && !sending;

  const publish = async () => {
    if (!canSend) return;
    setSending(true);
    const now = new Date();
    const post: Record<string, any> = {
      author: name, handle: `@${username}`, text: text.trim(),
      date: `${now.getDate()} ${RU_MONTHS[now.getMonth()]}`, time: now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
      likes: 0, views: 0, likedBy: [], isMedia: items.length > 0, mediaUrl: "", mediaType: items[0]?.type ?? "NONE",
      authorAvatarUrl: me.avatarUrl ?? null, authorNameColor: me.nameColor ?? null, isAuthorBanned: !!(me as any).isBanned,
      authorStatus: me.status ?? localStorage.getItem("my_status") ?? "", timestamp: serverTimestamp(), tags: extractKeywords(text.trim()),
      senderId: username, commentsCount: 0, bookmarkedBy: [], repostedBy: [],
    };
    if (pollOpen && poll.question.trim() && poll.options.some((o) => o.trim())) post.poll = { ...poll, options: poll.options.filter((o) => o.trim()) };
    try {
      if (items.length) {
        const urls: string[] = [];
        for (let i = 0; i < items.length; i++) {
          setIdx(i + 1);
          urls.push(await uploadToCloudinary(items[i].file, items[i].type, (p) => setProgress((i + p) / items.length)));
          setProgress((i + 1) / items.length);
        }
        post.mediaUrl = urls[0];
        if (items[0].type === "IMAGE") post.imageUrl = urls[0];
        if (urls.length > 1) { post.mediaUrls = urls; post.mediaTypes = items.map((i) => i.type); }
        if (items[0].type === "AUDIO") {
          const w = waves[items[0].url] ?? fallbackWave(items[0].file.name);
          post.audioPeaks = w.peaks; post.audioDurationMs = w.durationMs; post.audioTitle = fileTitle(items[0].file);
        }
      }
      await addDoc(collection(db, "zhirpem_posts"), post);
      void addPoints(username, 50); // +50 репутации за публикацию
      if (getPref("vibration_enabled") && "vibrate" in navigator) navigator.vibrate(70);
      close();
    } catch (e: any) { setSending(false); toast(e?.message || "Не удалось опубликовать пост"); }
  };

  const tool = (icon: string, label: string, onClick: () => void) => (
    <button key={label} aria-label={label} disabled={sending} onClick={onClick} className="tap flex h-12 w-12 items-center justify-center text-primary disabled:opacity-40">
      {icon === "GIF" ? <span className="rounded border-2 border-primary px-1 text-[11px] font-black leading-4">GIF</span> : <Icon name={icon} size={24} />}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-bg" style={{ animation: `${closing ? "sheet-out" : "sheet-in"} .25s cubic-bezier(.2,.8,.2,1) both` }}>
      <header className="flex items-center justify-between px-3 pb-2 pt-[calc(8px+env(safe-area-inset-top))]">
        <button onClick={close} disabled={sending} aria-label="Закрыть" className="tap p-3"><Icon name="close" size={24} /></button>
        <button onClick={publish} disabled={!canSend}
          className="tap flex h-10 min-w-[140px] items-center justify-center rounded-[20px] bg-primary px-5 font-bold text-onprimary disabled:opacity-40">
          {sending ? <Spinner className="h-5 w-5 !text-onprimary" /> : "Опубликовать"}
        </button>
      </header>
      {sending && (
        <div className="px-5 pb-2 animate-fade-in">
          {items.length > 0 && progress < 1 ? (<>
            <div className="h-1 overflow-hidden rounded-full bg-primary/20"><div className="h-full bg-primary transition-[width]" style={{ width: `${progress * 100}%` }} /></div>
            <p className="mt-1 text-xs text-fg/60">Загрузка файла {idx} из {items.length} · {Math.trunc(progress * 100)}%</p>
          </>) : <p className="text-xs text-fg/60">Публикуем пост…</p>}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} disabled={sending} placeholder={`Что у вас нового, ${name}?`}
          className="min-h-[160px] w-full resize-none bg-transparent px-5 py-3 text-lg outline-none placeholder:text-fg/50" />
        <div className="grid transition-all duration-300" style={{ gridTemplateRows: pollOpen ? "1fr" : "0fr", opacity: pollOpen ? 1 : 0 }}>
          <div className="overflow-hidden">
            <CreatePoll poll={poll} onChange={setPoll} onClose={() => { setPollOpen(false); setPoll({ question: "", options: [], anonymous: true, multipleChoice: false, votes: {} }); }} />
          </div>
        </div>
      </div>
      <footer className="border-t border-fg/10 px-5 pb-[calc(8px+env(safe-area-inset-bottom))] pt-2">
        {items.length > 0 && (
          <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto">
            {items.map((it, i) => (
              <div key={it.url} className="relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl bg-primary/10 animate-pop">
                {it.type === "VIDEO" ? <video src={it.url} className="h-full w-full object-cover" muted />
                  : it.type === "AUDIO" ? (
                    <div className="flex h-full flex-col items-center justify-center p-1 text-center text-primary"><Icon name="music" size={22} />
                      <span className="line-clamp-2 text-[10px]">{fileTitle(it.file)}</span>
                      {!waves[it.url] && <span className="text-[9px] text-fg/60">Строим волну звука…</span>}</div>)
                  /* eslint-disable-next-line @next/next/no-img-element */
                  : <img src={it.url} alt="" className="h-full w-full object-cover" />}
                <button disabled={sending} aria-label="Удалить" onClick={() => setItems((s) => s.filter((_, k) => k !== i))}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white"><Icon name="close" size={14} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center">
          {tool("attach", "Выбрать фото", () => refs.image.current?.click())}
          {tool("video", "Выбрать видео", () => refs.video.current?.click())}
          {tool("GIF", "Выбрать GIF", () => refs.gif.current?.click())}
          {tool("music", "Выбрать аудио", () => refs.audio.current?.click())}
          {tool("camera", "Камера", () => refs.camera.current?.click())}
          {tool("chart", "Опрос", () => setPollOpen((v) => !v))}
        </div>
        <input ref={refs.image} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files, "IMAGE"); e.target.value = ""; }} />
        <input ref={refs.video} type="file" accept="video/*" hidden onChange={(e) => { add(e.target.files, "VIDEO"); e.target.value = ""; }} />
        <input ref={refs.gif} type="file" accept="image/gif" hidden onChange={(e) => { add(e.target.files, "GIF"); e.target.value = ""; }} />
        <input ref={refs.audio} type="file" accept="audio/*" hidden onChange={(e) => { add(e.target.files, "AUDIO"); e.target.value = ""; }} />
        <input ref={refs.camera} type="file" accept="image/*,video/*" capture="environment" hidden
          onChange={(e) => { const f = e.target.files?.[0]; add(e.target.files, f?.type.startsWith("video") ? "VIDEO" : "IMAGE"); e.target.value = ""; }} />
      </footer>
    </div>
  );
}
