"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { clampView, drawOverlay, emptyEdit, exportPhoto, frameAspect, hitText, isPristine, loadPhoto, viewMatrix, VIDEO_EDIT_MAX_BYTES, type Edit, type Pt, type TextItem } from "@/lib/mediaEdit";
import { setRecordingActive } from "@/lib/recording";
import { toast } from "@/lib/toast";
import { Icon } from "@/components/ui/Icon";
import { Portal } from "@/components/ui/Portal";
import { TrimBar } from "./TrimBar";

type Tool = "move" | "draw" | "text" | "trim";
const COLORS = ["#ffffff", "#000000", "#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#0a84ff", "#af52de"];
const ASPECTS: [string, number][] = [["Оригинал", 0], ["1:1", 1], ["4:5", .8], ["16:9", 16 / 9]];
const chip = (on: boolean) => `tap shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${on ? "bg-primary text-onprimary" : "bg-white/10"}`;

export function MediaEditor({ file, url, kind, initial, onCancel, onDone }: {
  file: File; url: string; kind: "IMAGE" | "VIDEO"; initial?: Edit; onCancel: () => void; onDone: (edit: Edit | undefined, photo?: File) => void;
}) {
  const video = kind === "VIDEO";
  const [edit, setEdit] = useState<Edit>(() => initial ?? emptyEdit());
  const [tool, setTool] = useState<Tool>(video ? "trim" : "move");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [color, setColor] = useState(COLORS[2]);
  const [brush, setBrush] = useState(8);
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<TextItem | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const photo = useRef<HTMLCanvasElement | null>(null);
  const cv = useRef<HTMLCanvasElement>(null); const stage = useRef<HTMLDivElement>(null); const vid = useRef<HTMLVideoElement>(null);
  const fingers = useRef(new Map<number, Pt>()); const gesture = useRef<{ text?: string; drawing?: boolean }>({});

  useEffect(() => { setRecordingActive(true); return () => setRecordingActive(false); }, []); // чтобы свайп не открывал боковую панель
  useEffect(() => {
    if (video) return;
    loadPhoto(file).then((c) => { photo.current = c; setSize({ w: c.width, h: c.height }); })
      .catch(() => { toast("Не удалось открыть фото"); onCancel(); });
  }, [file]); // eslint-disable-line
  useLayoutEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth - 24, h: el.clientHeight - 16 }));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const aspect = size ? frameAspect(size.w, size.h, edit.view) : 1;
  const w = Math.max(1, Math.min(box.w, box.h * aspect)), h = w / aspect;
  const matrix = () => viewMatrix(size!.w, size!.h, edit.view, cv.current!.width, cv.current!.height);

  useLayoutEffect(() => {
    const c = cv.current; if (!c || !size) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(matrix());
    if (photo.current) ctx.drawImage(photo.current, 0, 0);
    drawOverlay(ctx, edit, tool === "text" ? sel : null);
  }, [edit, size, w, h, sel, tool]); // eslint-disable-line

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const c = cv.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  const toImage = (p: Pt) => matrix().inverse().transformPoint(p);
  const scale = () => { const m = matrix(); return Math.hypot(m.a, m.b); };
  const patchText = (id: string, f: (t: TextItem) => Partial<TextItem>) => setEdit((s) => ({ ...s, texts: s.texts.map((t) => (t.id === id ? { ...t, ...f(t) } : t)) }));
  const zoomBy = (k: number) => size && setEdit((s) => ({ ...s, view: clampView(size.w, size.h, { ...s.view, zoom: s.view.zoom * k }) }));

  const down = (e: React.PointerEvent) => {
    if (!size) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e); fingers.current.set(e.pointerId, p);
    if (fingers.current.size > 1) {
      // второй палец: это щипок, а не рисунок
      if (gesture.current.drawing) { setEdit((s) => ({ ...s, strokes: s.strokes.slice(0, -1) })); gesture.current = {}; }
      return;
    }
    const ip = toImage(p);
    if (tool === "draw") {
      gesture.current = { drawing: true };
      const dpr = cv.current!.width / w;
      setEdit((s) => ({ ...s, strokes: [...s.strokes, { color, width: (brush * dpr) / scale(), pts: [{ x: ip.x, y: ip.y }] }] }));
    } else {
      const hit = hitText(cv.current!.getContext("2d")!, edit.texts, ip);
      gesture.current = { text: hit?.id };
      if (tool === "text") setSel(hit?.id ?? null);
    }
  };
  const move = (e: React.PointerEvent) => {
    const prev = fingers.current.get(e.pointerId); if (!prev || !size) return;
    const p = local(e);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, p);
    if (other) {
      const k = Math.hypot(p.x - other.x, p.y - other.y) / (Math.hypot(prev.x - other.x, prev.y - other.y) || 1);
      if (tool === "text" && sel) patchText(sel, (t) => ({ size: t.size * k }));
      else if (tool === "move") zoomBy(k);
      return;
    }
    const a = toImage(prev), b = toImage(p);
    if (gesture.current.drawing) {
      setEdit((s) => { const last = s.strokes[s.strokes.length - 1]; return { ...s, strokes: [...s.strokes.slice(0, -1), { ...last, pts: [...last.pts, { x: b.x, y: b.y }] }] }; });
    } else if (gesture.current.text) {
      patchText(gesture.current.text, (t) => ({ x: t.x + b.x - a.x, y: t.y + b.y - a.y }));
    } else if (tool === "move") {
      const k = scale(), r = edit.view.rot % 2 ? { w: size.h, h: size.w } : size;
      const dx = (p.x - prev.x) / k / r.w, dy = (p.y - prev.y) / k / r.h;
      setEdit((s) => ({ ...s, view: clampView(size.w, size.h, { ...s.view, cx: s.view.cx - dx, cy: s.view.cy - dy }) }));
    }
  };
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); if (!fingers.current.size) gesture.current = {}; };

  const newText = () => {
    if (!size || !cv.current) return;
    const c = cv.current, p = toImage({ x: c.width / 2, y: c.height / 2 });
    setDraft({ id: String(Date.now()), text: "", color: "#ffffff", boxed: false, x: p.x, y: p.y, size: (c.width * .08) / scale(), rot: -edit.view.rot * 90 });
  };
  const saveDraft = () => {
    const d = draft!; setDraft(null);
    setEdit((s) => ({ ...s, texts: [...s.texts.filter((t) => t.id !== d.id), ...(d.text.trim() ? [{ ...d, text: d.text.trim() }] : [])] }));
    setSel(d.text.trim() ? d.id : null);
  };

  const trim: [number, number] = edit.trim ?? [0, duration];
  const toggle = () => {
    const v = vid.current; if (!v) return;
    if (!v.paused) return v.pause();
    if (v.currentTime < trim[0] || v.currentTime >= trim[1] - .1) v.currentTime = trim[0];
    void v.play();
  };

  const done = async () => {
    const e = duration && edit.trim && edit.trim[0] < .05 && edit.trim[1] > duration - .05 ? { ...edit, trim: null } : edit;
    if (isPristine(e)) return onDone(undefined);
    if (video && file.size > VIDEO_EDIT_MAX_BYTES) return toast("Редактировать можно видео до 40 МБ");
    setSaving(true);
    try { onDone(e, video ? undefined : await exportPhoto(photo.current!, e, file.name)); }
    catch (err: any) { toast(err?.message || "Не удалось сохранить"); setSaving(false); }
  };

  const tools: [Tool, string][] = video ? [["trim", "Обрезка"], ["draw", "Рисунок"], ["text", "Текст"]] : [["move", "Кадр"], ["draw", "Рисунок"], ["text", "Текст"]];
  const selected = edit.texts.find((t) => t.id === sel);

  return (
    <Portal>
      <div className="fixed inset-0 z-[90] flex flex-col bg-black text-white animate-fade-in">
        <header className="flex items-center justify-between px-3 pb-1 pt-[calc(8px+env(safe-area-inset-top))]">
          <button onClick={onCancel} className="tap px-3 py-2">Отмена</button>
          <button onClick={() => { setEdit(emptyEdit()); setSel(null); }} className="tap px-3 py-2 text-white/60">Сбросить</button>
          <button onClick={done} disabled={!size || saving} className="tap px-3 py-2 font-bold text-primary disabled:opacity-40">{saving ? "Сохраняем…" : "Готово"}</button>
        </header>

        <div ref={stage} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
          <div className="relative" style={{ width: w, height: h }}>
            {video && <video ref={vid} src={`${url}#t=0.001`} playsInline preload="auto" className="absolute inset-0 h-full w-full"
              onLoadedMetadata={(e) => { const v = e.currentTarget; setSize({ w: v.videoWidth || 720, h: v.videoHeight || 1280 }); setDuration(Number.isFinite(v.duration) ? v.duration : 0); }}
              onTimeUpdate={(e) => { const v = e.currentTarget; setTime(v.currentTime); if (!v.paused && v.currentTime >= trim[1]) v.currentTime = trim[0]; }}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={(e) => { e.currentTarget.currentTime = trim[0]; void e.currentTarget.play(); }}
              onError={() => { toast("Не удалось открыть видео"); onCancel(); }} />}
            <canvas ref={cv} className="absolute inset-0 h-full w-full touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              onDoubleClick={() => tool === "text" && selected && setDraft(selected)} onWheel={(e) => tool === "move" && zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08)} />
          </div>
          {video && <button aria-label={playing ? "Пауза" : "Играть"} onClick={toggle} className="tap absolute bottom-2 left-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60"><Icon name={playing ? "pause" : "play"} size={22} /></button>}
        </div>

        <div className="flex h-[112px] flex-col justify-center gap-3">
          {tool === "trim" && (duration > 1
            ? <TrimBar url={url} duration={duration} value={trim} time={time} onChange={(t) => setEdit((s) => ({ ...s, trim: t }))} onSeek={(t) => { const v = vid.current; if (v) { v.pause(); v.currentTime = t; setTime(t); } }} />
            : <p className="text-center text-sm text-white/60">Это видео нельзя обрезать</p>)}
          {tool === "move" && <>
            <input type="range" aria-label="Масштаб" min={1} max={6} step={.01} value={edit.view.zoom} onChange={(e) => zoomBy(Number(e.target.value) / edit.view.zoom)} className="mx-6 accent-[rgb(var(--primary))]" />
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-3">
              <button className={chip(false)} onClick={() => size && setEdit((s) => ({ ...s, view: clampView(size.w, size.h, { ...s.view, rot: (s.view.rot + 1) % 4, cx: .5, cy: .5 }) }))}>Повернуть</button>
              {ASPECTS.map(([label, a]) => <button key={label} className={chip(edit.view.aspect === a)} onClick={() => size && setEdit((s) => ({ ...s, view: clampView(size.w, size.h, { ...s.view, aspect: a }) }))}>{label}</button>)}
            </div>
          </>}
          {tool === "draw" && <>
            <Palette value={color} onPick={setColor} />
            <div className="flex items-center gap-3 px-4">
              <input type="range" aria-label="Толщина кисти" min={2} max={32} value={brush} onChange={(e) => setBrush(Number(e.target.value))} className="min-w-0 flex-1 accent-[rgb(var(--primary))]" />
              <button className={chip(false)} disabled={!edit.strokes.length} onClick={() => setEdit((s) => ({ ...s, strokes: s.strokes.slice(0, -1) }))}>Отменить штрих</button>
            </div>
          </>}
          {tool === "text" && <>
            {!selected && <p className="text-center text-xs text-white/60">Нажмите на текст, чтобы выбрать. Двигайте пальцем, щипком меняйте размер</p>}
            <div className="flex justify-center gap-2 px-3">
              <button className={chip(true)} onClick={newText}>Добавить текст</button>
              {selected && <>
                <button className={chip(false)} onClick={() => setDraft(selected)}>Изменить</button>
                <button className={chip(false)} onClick={() => { setEdit((s) => ({ ...s, texts: s.texts.filter((t) => t.id !== sel) })); setSel(null); }}>Удалить</button>
              </>}
            </div>
            {selected && <div className="flex justify-center gap-2">
              <button className={chip(false)} aria-label="Уменьшить текст" onClick={() => patchText(selected.id, (t) => ({ size: t.size / 1.15 }))}>A−</button>
              <button className={chip(false)} aria-label="Увеличить текст" onClick={() => patchText(selected.id, (t) => ({ size: t.size * 1.15 }))}>A+</button>
            </div>}
          </>}
        </div>
        <nav className="flex justify-center gap-2 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2">
          {tools.map(([id, label]) => <button key={id} className={chip(tool === id)} onClick={() => { setTool(id); if (id === "text" && !edit.texts.length) newText(); }}>{label}</button>)}
        </nav>

        {draft && (
          <div className="absolute inset-0 z-10 flex flex-col bg-black/85 pt-[calc(8px+env(safe-area-inset-top))]">
            <div className="flex justify-between px-3">
              <button className={chip(draft.boxed)} onClick={() => setDraft({ ...draft, boxed: !draft.boxed })}>Подложка</button>
              <button className="tap px-3 py-2 font-bold text-primary" onClick={saveDraft}>Готово</button>
            </div>
            <textarea autoFocus value={draft.text} maxLength={200} rows={4} placeholder="Введите текст" onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              className="mt-8 w-full resize-none bg-transparent px-6 text-center text-3xl font-extrabold outline-none" style={{ color: draft.color === "#000000" ? "#888" : draft.color }} />
            <div className="mt-4"><Palette value={draft.color} onPick={(c) => setDraft({ ...draft, color: c })} /></div>
          </div>
        )}
      </div>
    </Portal>
  );
}

function Palette({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <div className="flex justify-center gap-3">
      {COLORS.map((c) => <button key={c} aria-label={`Цвет ${c}`} aria-pressed={value === c} onClick={() => onPick(c)}
        className={`tap h-7 w-7 rounded-full border-2 ${value === c ? "scale-125 border-white" : "border-white/30"}`} style={{ background: c }} />)}
    </div>
  );
}
