"use client";
import { useEffect, useRef, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { publishShort, formatDuration, SHORT_MAX_MS, SHORT_MAX_UPLOAD_BYTES, type ShortSound, type ShortVideo } from "@/lib/shorts";
import { setRecordingActive } from "@/lib/recording";
import { toast } from "@/lib/toast";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { SoundLibrary } from "./SoundsUi";

const pickMime = () => ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t));

function Round({ icon, label, onClick, active, disabled }: { icon: string; label: string; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return <button aria-label={label} disabled={disabled} onClick={onClick} className="tap flex h-11 w-11 items-center justify-center rounded-full text-white disabled:opacity-40" style={{ background: active ? "rgb(var(--primary) / .7)" : "rgb(0 0 0 / .45)" }}><Icon name={icon} size={22} /></button>;
}
function SoundChooser({ sound, enabled, onChoose, onClear }: { sound: ShortSound | null; enabled: boolean; onChoose: () => void; onClear: () => void }) {
  return (
    <div className="flex max-w-[50%] items-center rounded-full bg-black/45 text-white">
      <button disabled={!enabled} onClick={onChoose} className="flex min-w-0 items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-semibold disabled:opacity-60"><Icon name="music" size={16} /><span className="truncate">{sound?.title ?? "Выбрать звук"}</span></button>
      {sound && enabled && <button aria-label="Убрать звук" onClick={onClear} className="pr-3"><Icon name="close" size={16} /></button>}
    </div>
  );
}

/** Порт ShortsCreateScreen: съёмка (до 3 минут, пауза, смена камеры, фонарик) или видео из галереи, затем публикация с описанием и звуком */
export function ShortsCreate({ me, initialSound, onClose, onPublished }: { me: string; initialSound: ShortSound | null; onClose: () => void; onPublished: (v: ShortVideo) => void }) {
  const [sound, setSound] = useState<ShortSound | null>(initialSound); const [picker, setPicker] = useState(false);
  const [video, setVideo] = useState<{ blob: Blob; url: string; ms: number } | null>(null);
  const [rec, setRec] = useState(false); const [paused, setPaused] = useState(false); const [ms, setMs] = useState(0); const [facing, setFacing] = useState<"user" | "environment">("environment"); const [torch, setTorch] = useState(false);
  const [error, setError] = useState(false);
  const pv = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null); const mr = useRef<MediaRecorder | null>(null); const chunks = useRef<Blob[]>([]); const snd = useRef<HTMLAudioElement | null>(null);
  const clock = useRef({ last: 0, total: 0 }); const discard = useRef(false); const gal = useRef<HTMLInputElement>(null);

  // камера
  useEffect(() => {
    if (video) return; let dead = false;
    (async () => {
      try {
        stream.current?.getTracks().forEach((t) => t.stop());
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1080 }, height: { ideal: 1920 } }, audio: !sound });
        if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s; setError(false); if (pv.current) { pv.current.srcObject = s; void pv.current.play().catch(() => {}); }
      } catch { setError(true); toast("Не удалось запустить камеру"); }
    })();
    return () => { dead = true; };
  }, [facing, !!sound, !!video]); // eslint-disable-line
  useEffect(() => { const t = stream.current?.getVideoTracks()[0]; (t as any)?.applyConstraints?.({ advanced: [{ torch }] }).catch(() => {}); }, [torch]);
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); snd.current?.pause(); setRecordingActive(false); }, []);

  // таймер записи
  useEffect(() => {
    if (!rec || paused) return;
    clock.current.last = Date.now();
    const iv = setInterval(() => { const n = Date.now(); clock.current.total += n - clock.current.last; clock.current.last = n; setMs(clock.current.total); if (clock.current.total >= SHORT_MAX_MS) stop(); }, 100);
    return () => clearInterval(iv);
  }, [rec, paused]); // eslint-disable-line

  const start = () => {
    if (!stream.current || rec) return;
    chunks.current = []; clock.current = { last: Date.now(), total: 0 }; setMs(0); discard.current = false;
    const mime = pickMime(); const r = new MediaRecorder(stream.current, mime ? { mimeType: mime, videoBitsPerSecond: 4_000_000 } : undefined); mr.current = r;
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      snd.current?.pause(); if (snd.current) snd.current.currentTime = 0; setRec(false); setPaused(false); setRecordingActive(false);
      if (discard.current) { setMs(0); return; }
      const blob = new Blob(chunks.current, { type: r.mimeType || "video/webm" });
      if (blob.size === 0) { toast("Не удалось записать видео"); return; }
      setVideo({ blob, url: URL.createObjectURL(blob), ms: Math.min(clock.current.total, SHORT_MAX_MS) });
    };
    r.start(500); setRec(true); setRecordingActive(true);
    if (sound) { snd.current = new Audio(sound.audioUrl); snd.current.loop = true; void snd.current.play().catch(() => {}); }
  };
  function stop() { if (mr.current && mr.current.state !== "inactive") mr.current.stop(); }
  const togglePause = () => {
    const r = mr.current; if (!r) return;
    if (r.state === "recording") { r.pause(); setPaused(true); snd.current?.pause(); } else if (r.state === "paused") { r.resume(); setPaused(false); void snd.current?.play(); }
  };
  const close = () => { if (rec) { discard.current = true; stop(); } if (video) { setVideo(null); setMs(0); return; } onClose(); };
  const fromGallery = (f?: File) => {
    if (!f) return; const url = URL.createObjectURL(f); const v = document.createElement("video"); v.preload = "metadata"; v.src = url;
    v.onloadedmetadata = () => { const d = Math.round(v.duration * 1000); if (d > SHORT_MAX_MS) toast("Видео должно быть не длиннее 3 минут"); else if (f.size > SHORT_MAX_UPLOAD_BYTES) toast("Видео больше 100 МБ. Выберите файл поменьше"); else { stream.current?.getTracks().forEach((t) => t.stop()); setVideo({ blob: f, url, ms: d }); } };
    v.onerror = () => toast("Не удалось прочитать видео");
  };

  if (picker) return <div className="fixed inset-0 z-[80] bg-bg"><SoundLibrary me={me} pickMode onBack={() => setPicker(false)} onPick={(s) => { setSound(s); setPicker(false); }} /></div>;
  if (video) return <Review me={me} video={video} sound={sound} onBack={() => { URL.revokeObjectURL(video.url); setVideo(null); setMs(0); }} onChangeSound={() => setPicker(true)} onClearSound={() => setSound(null)} onPublished={onPublished} />;

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white animate-fade-in">
      <video ref={pv} muted playsInline className="absolute inset-0 h-full w-full object-cover" style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }} />
      {error && <div className="absolute inset-0 flex items-center justify-center p-10 text-center text-white/70">Нет доступа к камере. Разрешите камеру в браузере или выберите видео из галереи.</div>}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3 pt-[calc(12px+env(safe-area-inset-top))]">
        <Round icon="close" label="Закрыть" onClick={close} />
        <SoundChooser sound={sound} enabled={!rec} onChoose={() => setPicker(true)} onClear={() => setSound(null)} />
        <div className="flex flex-col gap-2"><Round icon="flip" label="Перевернуть камеру" disabled={rec} onClick={() => setFacing(facing === "user" ? "environment" : "user")} />
          {facing === "environment" && <Round icon="bolt" label="Вспышка" active={torch} onClick={() => setTorch(!torch)} />}</div>
      </div>
      <div className="absolute inset-x-0 top-[calc(76px+env(safe-area-inset-top))] flex flex-col items-center gap-1">
        {(rec || ms > 0) && <span className="rounded-lg bg-black/45 px-3 py-1 text-sm font-semibold">{formatDuration(ms)} / 3:00</span>}
        {sound && !rec && <span className="rounded-lg bg-black/45 px-3 py-1 text-xs">Микрофон выключен: во время съёмки играет выбранный звук (лучше в наушниках)</span>}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-10 p-6 pb-[calc(32px+env(safe-area-inset-bottom))]">
        <input ref={gal} type="file" accept="video/*" hidden onChange={(e) => { fromGallery(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="w-14">{!rec && <button aria-label="Из галереи" onClick={() => gal.current?.click()} className="tap flex h-12 w-12 items-center justify-center rounded-xl bg-black/45"><Icon name="gallery" size={24} /></button>}</div>
        <button aria-label={rec ? "Стоп" : "Записать"} onClick={() => (rec ? stop() : start())} className="relative flex h-[84px] w-[84px] items-center justify-center">
          <svg className="absolute inset-0" viewBox="0 0 84 84"><circle cx="42" cy="42" r="38" fill="none" stroke="rgb(255 255 255 / .4)" strokeWidth="5" /><circle cx="42" cy="42" r="38" fill="none" stroke="#FF2D55" strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 38} strokeDashoffset={2 * Math.PI * 38 * (1 - ms / SHORT_MAX_MS)} transform="rotate(-90 42 42)" /></svg>
          <span className="bg-white transition-all" style={{ width: rec ? 34 : 68, height: rec ? 34 : 68, borderRadius: rec ? 9 : 34, background: rec ? "#FF2D55" : "#fff" }} />
        </button>
        <div className="w-14">{rec && <button onClick={togglePause} className="tap rounded-xl bg-black/45 px-3 py-2 text-sm font-medium">{paused ? "Продолжить" : "Пауза"}</button>}</div>
      </div>
    </div>
  );
}

function Review({ me, video, sound, onBack, onChangeSound, onClearSound, onPublished }: { me: string; video: { blob: Blob; url: string; ms: number }; sound: ShortSound | null; onBack: () => void; onChangeSound: () => void; onClearSound: () => void; onPublished: (v: ShortVideo) => void }) {
  const [caption, setCaption] = useState(""); const [up, setUp] = useState<number | null>(null); const a = useRef<HTMLAudioElement | null>(null); const v = useRef<HTMLVideoElement>(null);
  useEffect(() => { a.current?.pause(); a.current = null; if (!sound) return; const el = new Audio(sound.audioUrl); el.loop = true; a.current = el; void el.play().catch(() => {}); return () => el.pause(); }, [sound?.id]); // eslint-disable-line
  const publish = async () => {
    setUp(0);
    try {
      const u = (await getDoc(doc(db, "users", me))).data() ?? {}; const s = JSON.parse(localStorage.getItem("user_session") || "{}");
      const short = await publishShort({ me, name: u.name ?? s.name ?? me, avatar: u.avatarUrl ?? null, file: video.blob, caption, sound, durationMs: video.ms, onProgress: setUp });
      toast("Видео опубликовано"); onPublished(short);
    } catch (e: any) { toast(e?.message || "Не удалось опубликовать"); setUp(null); }
  };
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white animate-fade-in">
      <video ref={v} src={video.url} autoPlay loop playsInline muted={!!sound} className="absolute inset-0 h-full w-full object-contain" />
      <div className="relative flex items-center justify-between gap-2 p-3 pt-[calc(12px+env(safe-area-inset-top))]">
        <Round icon="back" label="Переснять" disabled={up !== null} onClick={onBack} /><SoundChooser sound={sound} enabled={up === null} onChoose={onChangeSound} onClear={onClearSound} /><span className="w-11" />
      </div>
      <div className="flex-1" />
      <div className="relative bg-gradient-to-t from-black/80 to-transparent p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <textarea value={caption} disabled={up !== null} onChange={(e) => setCaption(e.target.value)} placeholder="Опишите видео… можно с #хештегами" rows={3} className="w-full resize-none rounded-2xl bg-white/15 p-3 text-white outline-none placeholder:text-white/60" />
        {up !== null && <div className="mt-2"><div className="h-1 overflow-hidden rounded bg-white/25"><div className="h-full bg-white transition-[width]" style={{ width: `${up * 100}%` }} /></div><p className="mt-1 text-[13px]">Загрузка… {Math.round(up * 100)}%</p></div>}
        <button onClick={publish} disabled={up !== null} className="tap mt-3 flex h-[54px] w-full items-center justify-center rounded-2xl bg-primary text-base font-bold text-onprimary disabled:opacity-60">{up !== null ? <Spinner className="h-6 w-6 !text-onprimary" /> : "Опубликовать"}</button>
      </div>
    </div>
  );
}
