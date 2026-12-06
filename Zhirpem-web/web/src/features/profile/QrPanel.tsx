"use client";
import { useMemo } from "react";
import qrcode from "qrcode-generator";

const lighten = (rgb: number[], f: number) => rgb.map((c) => Math.round(c + (255 - c) * f));
const darken = (rgb: number[], f: number) => rgb.map((c) => Math.round(c * (1 - f)));
const css = (c: number[]) => `rgb(${c.join(",")})`;
export function hexToRgb(hex: string): number[] {
  const h = hex.replace("#", ""); const v = h.length === 8 ? h.slice(2) : h; // Android #AARRGGBB
  const f = v.length === 3 ? v.split("").map((x) => x + x).join("") : v;
  return /^[0-9a-f]{6}$/i.test(f) ? [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) : [128, 128, 128];
}

/** QR в стиле Android: скруглённые точки и скруглённые «глаза» */
export function QrSvg({ text }: { text: string }) {
  const m = useMemo(() => { try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q; } catch { return null; } }, [text]);
  if (!m) return <div className="flex h-full w-full items-center justify-center rounded-2xl bg-black p-4 text-center text-white">Не удалось создать QR</div>;
  const n = m.getModuleCount();
  const inFinder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const dots: React.ReactNode[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m.isDark(y, x) && !inFinder(x, y)) dots.push(<rect key={`${x}-${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} rx={0.44} />);
  const finder = (ox: number, oy: number) => (<g key={`${ox}${oy}`}>
    <rect x={ox + 0.5} y={oy + 0.5} width={6} height={6} rx={2} fill="none" stroke="#000" strokeWidth={1} />
    <rect x={ox + 2} y={oy + 2} width={3} height={3} rx={1} />
  </g>);
  return <svg viewBox={`0 0 ${n} ${n}`} className="h-full w-full" shapeRendering="geometricPrecision">{dots}{finder(0, 0)}{finder(n - 7, 0)}{finder(0, n - 7)}</svg>;
}

/** Нижняя панель с QR (QrPanel): градиент от цвета баннера, копирование ссылки */
export function QrPanel({ link, username, accent, onCopy, onClose }: { link: string; username: string; accent: number[]; onCopy: () => void; onClose: () => void }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-[34px] px-6 py-[22px] animate-slide-up" style={{ background: `linear-gradient(${css(lighten(accent, 0.12))}, ${css(darken(accent, 0.3))})` }} onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-end">
        <button aria-label="Закрыть" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
          <svg width="14" height="14" viewBox="0 0 14 14" stroke="#fff" strokeWidth="2" strokeLinecap="round"><path d="M1 1l12 12M13 1 1 13" /></svg>
        </button>
      </div>
      <div className="mx-auto mt-1.5 aspect-square w-[min(70vw,280px)] rounded-[28px] bg-white p-[22px]"><QrSvg text={link} /></div>
      <div className="mt-4 flex justify-center">
        <button onClick={onCopy} className="tap rounded-full bg-white/90 px-[22px] py-2.5 text-[15px] font-semibold" style={{ color: css(darken(accent, 0.45)) }}>Копировать ссылку</button>
      </div>
      <p className="mt-3.5 text-center text-[13px] text-white">Отсканируйте код камерой — откроется профиль @{username} в Жирпем</p>
    </div>
  );
}
export { lighten, darken, css };
