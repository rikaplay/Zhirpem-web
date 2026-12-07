"use client";
import { useEffect, useRef, useState } from "react";
import { MAX_STORY_BYTES, MAX_VIDEO_SEC, publishStory } from "@/lib/stories";
import { toast } from "@/lib/toast";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";

/** Новая история: фото (до 15 МБ) или видео (до 30 сек и 60 МБ), подпись до 200 символов */
export function StoryCreateDialog({ me, name, avatar, onDismiss }: { me: string; name: string; avatar: string | null; onDismiss: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null); const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState(""); const [err, setErr] = useState(""); const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f?: File) => {
    if (!f) return; setErr("");
    const video = f.type.startsWith("video/");
    if (!video && !f.type.startsWith("image/")) return setErr("Выберите фото или видео");
    if (f.size > MAX_STORY_BYTES[video ? "VIDEO" : "IMAGE"]) return setErr(video ? "Видео больше 60 МБ" : "Фото больше 15 МБ");
    const url = URL.createObjectURL(f);
    if (video) {
      const v = document.createElement("video"); v.preload = "metadata"; v.src = url;
      v.onloadedmetadata = () => { if (v.duration > MAX_VIDEO_SEC + 0.5) { URL.revokeObjectURL(url); setErr(`Видео длиннее ${MAX_VIDEO_SEC} секунд`); } else { setFile(f); setPreview(url); } };
      v.onerror = () => { URL.revokeObjectURL(url); setErr("Не удалось прочитать видео"); };
    } else { setFile(f); setPreview(url); }
  };
  const publish = async () => {
    if (!file || progress !== null) return; setProgress(0);
    try { await publishStory(me, name, avatar, file, caption, setProgress); toast("История опубликована"); onDismiss(); }
    catch (e: any) { setProgress(null); setErr(e?.message || "Не удалось опубликовать"); }
  };

  return (
    <Dialog title="Новая история" onDismiss={() => progress === null && onDismiss()}
      actions={<><Button variant="text" disabled={progress !== null} onClick={onDismiss}>Отмена</Button><Button variant="tonal" disabled={!file || progress !== null} onClick={publish}>{progress !== null ? `${Math.round(progress * 100)}%` : "Опубликовать"}</Button></>}>
      <input ref={input} type="file" accept="image/*,video/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {preview ? (
        <div className="overflow-hidden rounded-2xl bg-black">
          {file?.type.startsWith("video/") ? <video src={preview} className="max-h-[300px] w-full object-contain" muted playsInline controls />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={preview} alt="" className="max-h-[300px] w-full object-contain" />}
        </div>
      ) : <button onClick={() => input.current?.click()} className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-fg/30 text-fg/60">Выбрать фото или видео</button>}
      {preview && progress === null && <button className="text-left text-sm text-primary" onClick={() => input.current?.click()}>Выбрать другой файл</button>}
      <textarea value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} placeholder="Подпись (необязательно)"
        className="min-h-[64px] w-full rounded-xl border border-fg/30 bg-transparent p-3 outline-none focus:border-primary" />
      <p className="text-xs text-fg/50">История исчезнет через 24 часа.</p>
      {err && <p className="text-sm text-danger">{err}</p>}
    </Dialog>
  );
}
