// Модель редактора: правки хранятся отдельно от файла (можно открыть и поправить снова).
// Штрихи и текст лежат в координатах исходной картинки, поэтому двигаются и масштабируются вместе с ней.
export interface Pt { x: number; y: number }
export interface Stroke { color: string; width: number; pts: Pt[] }
export interface TextItem { id: string; text: string; color: string; boxed: boolean; x: number; y: number; size: number; rot: number }
export interface View { zoom: number; cx: number; cy: number; rot: number; aspect: number } // cx/cy 0..1, aspect 0 = оригинал
export interface Edit { view: View; strokes: Stroke[]; texts: TextItem[]; trim: [number, number] | null }

export const emptyEdit = (): Edit => ({ view: { zoom: 1, cx: .5, cy: .5, rot: 0, aspect: 0 }, strokes: [], texts: [], trim: null });
export const hasOverlay = (e: Edit) => e.strokes.length > 0 || e.texts.length > 0;
export const isPristine = (e: Edit) => !hasOverlay(e) && !e.trim && e.view.zoom === 1 && !e.view.rot && !e.view.aspect;

export const rotated = (iw: number, ih: number, rot: number) => (rot % 2 ? { w: ih, h: iw } : { w: iw, h: ih });
export const frameAspect = (iw: number, ih: number, v: View) => { const r = rotated(iw, ih, v.rot); return v.aspect || r.w / r.h; };

/** Размер вырезаемой области в пикселях повёрнутой картинки */
function cropSize(iw: number, ih: number, v: View) {
  const r = rotated(iw, ih, v.rot), a = frameAspect(iw, ih, v);
  const w = Math.min(r.w, r.h * a) / v.zoom;
  return { w, h: w / a, r };
}
/** Не даёт увести картинку за край рамки */
export function clampView(iw: number, ih: number, v: View): View {
  const zoom = Math.min(6, Math.max(1, v.zoom));
  const { w, h, r } = cropSize(iw, ih, { ...v, zoom });
  const lim = (c: number, part: number) => Math.min(1 - part / 2, Math.max(part / 2, c));
  return { ...v, zoom, cx: lim(v.cx, w / r.w), cy: lim(v.cy, h / r.h) };
}
/** Матрица «пиксели картинки → пиксели холста». Одна и та же для превью и экспорта */
export function viewMatrix(iw: number, ih: number, v: View, outW: number, outH: number): DOMMatrix {
  const { w, r } = cropSize(iw, ih, v);
  return new DOMMatrix().translate(outW / 2, outH / 2).scale(outW / w).translate(-v.cx * r.w, -v.cy * r.h)
    .translate(r.w / 2, r.h / 2).rotate(v.rot * 90).translate(-iw / 2, -ih / 2);
}

const font = (size: number) => `800 ${size}px Roboto, system-ui, sans-serif`;
const LINE = 1.2;
export function textBox(ctx: CanvasRenderingContext2D, t: TextItem) {
  ctx.font = font(t.size);
  const lines = t.text.split("\n");
  return { lines, w: Math.max(...lines.map((l) => ctx.measureText(l).width)) + t.size * .6, h: lines.length * t.size * LINE + t.size * .25 };
}
/** Какой текст под пальцем (верхний имеет приоритет) */
export function hitText(ctx: CanvasRenderingContext2D, texts: TextItem[], p: Pt): TextItem | null {
  for (let i = texts.length - 1; i >= 0; i--) {
    const t = texts[i], b = textBox(ctx, t), a = (-t.rot * Math.PI) / 180, dx = p.x - t.x, dy = p.y - t.y;
    if (Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= b.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= b.h / 2) return t;
  }
  return null;
}
const isLight = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114 > 150; };

/** Рисует штрихи и текст. Матрица контекста уже должна быть установлена */
export function drawOverlay(ctx: CanvasRenderingContext2D, e: Edit, selected?: string | null) {
  ctx.lineCap = ctx.lineJoin = "round";
  for (const s of e.strokes) {
    ctx.strokeStyle = s.color; ctx.lineWidth = s.width; ctx.beginPath();
    ctx.moveTo(s.pts[0].x, s.pts[0].y);
    for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
    if (s.pts.length === 1) ctx.lineTo(s.pts[0].x + .01, s.pts[0].y);
    ctx.stroke();
  }
  for (const t of e.texts) {
    ctx.save(); ctx.translate(t.x, t.y); ctx.rotate((t.rot * Math.PI) / 180);
    const b = textBox(ctx, t);
    if (t.boxed) { ctx.fillStyle = t.color; ctx.beginPath(); ctx.rect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.fill(); }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = t.boxed ? (isLight(t.color) ? "#000000" : "#ffffff") : t.color;
    if (!t.boxed) { ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 6; }
    b.lines.forEach((l, i) => ctx.fillText(l, 0, (i - (b.lines.length - 1) / 2) * t.size * LINE));
    if (t.id === selected) { ctx.shadowBlur = 0; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = t.size * .05; ctx.setLineDash([t.size * .25, t.size * .18]); ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); }
    ctx.restore();
  }
}

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Не удалось сохранить изображение"))), type, q));
function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); return c; }

/** Загружает фото и один раз уменьшает до 2560px: рисование не тормозит даже на снимках 48 Мп */
export async function loadPhoto(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 2560 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvas(img.naturalWidth * k, img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

export async function exportPhoto(src: HTMLCanvasElement, e: Edit, name: string): Promise<File> {
  const { w } = cropSize(src.width, src.height, e.view), a = frameAspect(src.width, src.height, e.view);
  const outW = Math.min(w, a >= 1 ? 2048 : 2048 * a);
  const c = canvas(outW, outW / a), ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.setTransform(viewMatrix(src.width, src.height, e.view, c.width, c.height));
  ctx.drawImage(src, 0, 0); drawOverlay(ctx, e);
  return new File([await toBlob(c, "image/jpeg", .92)], `${name.replace(/\.\w+$/, "")}_edit.jpg`, { type: "image/jpeg" });
}

/** Прозрачный PNG со слоем рисунка и текста для наложения на видео */
export async function exportOverlay(vw: number, vh: number, e: Edit): Promise<File> {
  const k = Math.min(1, 1280 / Math.max(vw, vh));
  const c = canvas(vw * k, vh * k), ctx = c.getContext("2d")!;
  ctx.scale(c.width / vw, c.height / vh); drawOverlay(ctx, e);
  return new File([await toBlob(c, "image/png")], "overlay.png", { type: "image/png" });
}

/** Лимит обработки видео «на лету» в бесплатном Cloudinary */
export const VIDEO_EDIT_MAX_BYTES = 40 * 1024 * 1024;

/** Обрезка и наложение делаются на стороне Cloudinary: без перекодирования в телефоне, звук сохраняется */
export function editedVideoUrl(videoUrl: string, trim: Edit["trim"], overlayUrl?: string): string {
  const parts: string[] = [];
  if (trim) parts.push(`so_${trim[0].toFixed(2)},eo_${trim[1].toFixed(2)}`);
  const id = overlayUrl?.match(/\/upload\/(?:v\d+\/)?(.+)\.\w+$/)?.[1];
  if (id) parts.push(`l_${id.replace(/\//g, ":")}`, "c_scale,fl_relative,w_1.0", "fl_layer_apply");
  parts.push("q_auto");
  return videoUrl.replace("/upload/", `/upload/${parts.join("/")}/`).replace(/\.\w+$/, ".mp4");
}

/** Ждёт, пока Cloudinary соберёт ролик (423 = ещё обрабатывается), чтобы пост не вышел с битым видео */
export async function waitForVideo(url: string): Promise<void> {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(url, { method: "HEAD" });
    if (r.ok) return;
    if (r.status !== 423) break;
    await new Promise((ok) => setTimeout(ok, 3000));
  }
  throw new Error("Не удалось обработать видео. Попробуйте ролик покороче");
}
