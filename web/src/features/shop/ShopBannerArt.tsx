"use client";
import { useEffect, useRef } from "react";
import { bannerById } from "@/lib/shopData";

function rng(seed: number) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type Ctx = CanvasRenderingContext2D;
const lin = (c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
const spread = (cols: string[]): [number, string][] => cols.map((c, i) => [i / Math.max(1, cols.length - 1), c]);
const circle = (c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, Math.PI * 2); c.fill(); };
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

type Draw = (c: Ctx, w: number, h: number, t: number) => void;
const ART: Record<string, Draw> = {
  fog: (c, w, h) => { c.fillStyle = lin(c, 0, 0, 0, h, spread(["#CFD8DC", "#90A4AE", "#546E7A"])); c.fillRect(0, 0, w, h); circle(c, w * 0.2, h * 0.2, h * 0.7, "rgba(255,255,255,.18)"); circle(c, w * 0.8, h * 0.6, h * 0.5, "rgba(255,255,255,.12)"); },
  stripes: (c, w, h) => {
    c.fillStyle = "#004D50"; c.fillRect(0, 0, w, h); const step = h * 0.28, stripe = step * 0.5; c.fillStyle = "rgba(38,166,154,.55)";
    for (let x = -h; x < w + h; x += step) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + stripe, h); c.lineTo(x + stripe + h, 0); c.lineTo(x + h, 0); c.closePath(); c.fill(); }
  },
  sunset_sea: (c, w, h) => {
    const hz = h * 0.62; c.fillStyle = lin(c, 0, 0, 0, hz, spread(["#3F1D6B", "#D6336C", "#FF9800", "#FFD54F"])); c.fillRect(0, 0, w, hz);
    circle(c, w / 2, hz, h * 0.2, "#FFF3B0");
    c.fillStyle = lin(c, 0, hz, 0, h, spread(["#1A237E", "#0D1245"])); c.fillRect(0, hz, w, h - hz);
    for (let i = 0; i < 5; i++) { const y = hz + ((i + 1) * (h - hz)) / 6, ww = w * (0.28 - i * 0.04); c.fillStyle = `rgba(255,204,128,${0.55 - i * 0.08})`; c.fillRect(w / 2 - ww / 2, y, ww, h * 0.012); }
  },
  synth_grid: (c, w, h) => {
    const hz = h * 0.45; c.fillStyle = lin(c, 0, 0, 0, hz, spread(["#1B0036", "#6A1B9A", "#FF4081"])); c.fillRect(0, 0, w, hz);
    circle(c, w / 2, hz, h * 0.22, "rgba(255,213,79,.9)"); c.fillStyle = "#12002B"; c.fillRect(0, hz, w, h - hz);
    c.strokeStyle = "rgba(0,229,255,.8)"; c.lineWidth = Math.max(1, h * 0.008);
    for (let i = 1; i <= 6; i++) { const k = i / 6, y = hz + (h - hz) * k * k; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(w / 2, hz); c.lineTo(w / 2 + i * w * 0.14, h); c.stroke(); }
  },
  waves: (c, w, h, t) => {
    c.fillStyle = lin(c, 0, 0, 0, h, spread(["#4FC3F7", "#0277BD"])); c.fillRect(0, 0, w, h); const ph = t * 2 * Math.PI;
    ([[0.45, "rgba(41,182,246,.55)", 1], [0.58, "rgba(2,136,209,.65)", -1], [0.72, "rgba(1,87,155,.8)", 1], [0.86, "#002F6C", -1]] as [number, string, number][]).forEach(([lv, col, dir], i) => {
      const base = h * lv, amp = h * (0.05 + i * 0.012); c.fillStyle = col; c.beginPath(); c.moveTo(0, h); c.lineTo(0, base);
      for (let x = 0; x <= w; x += Math.max(4, w / 80)) c.lineTo(x, base + Math.sin((x / w) * 2 * Math.PI * (1.5 + i * 0.4) + ph * dir) * amp);
      c.lineTo(w, h); c.closePath(); c.fill();
    });
  },
  aurora: (c, w, h, t) => {
    c.fillStyle = lin(c, 0, 0, 0, h, spread(["#020B1A", "#0B2A3B", "#05121F"])); c.fillRect(0, 0, w, h); const ph = t * 2 * Math.PI;
    ["#00E676", "#1DE9B6", "#64FFDA"].forEach((col, i) => {
      const bx = w * (0.15 + i * 0.3), sw = Math.sin(ph + i * 1.7) * w * 0.08; c.beginPath(); c.moveTo(bx + sw - w * 0.12, 0);
      c.bezierCurveTo(bx + sw + w * 0.15, h * 0.3, bx - sw - w * 0.1, h * 0.6, bx + sw * 0.5, h); c.lineTo(bx + sw * 0.5 + w * 0.2, h);
      c.bezierCurveTo(bx - sw + w * 0.12, h * 0.6, bx + sw + w * 0.25, h * 0.3, bx + sw - w * 0.12 + w * 0.18, 0); c.closePath();
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, rgba(col, 0)], [0.5, rgba(col, 0.55)], [1, rgba(col, 0.05)]]); c.fill();
    });
  },
  stars: (c, w, h, t) => {
    c.fillStyle = lin(c, 0, 0, 0, h, spread(["#050A24", "#14246B", "#283593"])); c.fillRect(0, 0, w, h); const r = rng(42), ph = t * 2 * Math.PI;
    for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, rad = (0.6 + r() * 1.8) * (h / 170); const tw = 0.55 + 0.45 * Math.sin(ph * (1 + (i % 3)) + i); circle(c, x, y, rad, `rgba(255,255,255,${Math.max(0.15, Math.min(1, tw))})`); }
    circle(c, w * 0.82, h * 0.28, h * 0.13, "#FFF8E1"); circle(c, w * 0.82 + h * 0.06, h * 0.25, h * 0.11, "#14246B");
  },
  cyber_city: (c, w, h) => {
    c.fillStyle = lin(c, 0, 0, 0, h * 0.75, spread(["#1A0033", "#B0003A", "#FF6E40"])); c.fillRect(0, 0, w, h * 0.75); c.fillStyle = "#FF6E40"; c.fillRect(0, h * 0.75, w, h * 0.25);
    const r = rng(7); let x = 0;
    while (x < w) {
      const bw = w * (0.04 + r() * 0.06), bh = h * (0.25 + r() * 0.5); c.fillStyle = "#0A0A1F"; c.fillRect(x, h - bh, bw, bh);
      const rows = Math.floor(bh / (h * 0.07));
      for (let k = 0; k < rows; k++) if (r() > 0.45) { const wx = x + bw * (0.2 + r() * 0.5), wy = h - bh + k * h * 0.07 + h * 0.02; c.fillStyle = r() > 0.5 ? "rgba(0,229,255,.85)" : "rgba(255,64,129,.85)"; c.fillRect(wx, wy, bw * 0.14, h * 0.025); }
      x += bw + w * 0.004;
    }
    c.fillStyle = lin(c, 0, 0, w, 0, spread(["#00E5FF", "#FF4081", "#00E5FF"])); c.fillRect(0, h * 0.96, w, h * 0.04);
  },
  lava: (c, w, h, t) => {
    c.fillStyle = lin(c, 0, 0, 0, h, spread(["#1A0500", "#4A0E00", "#8B1A00"])); c.fillRect(0, 0, w, h); const ph = t * 2 * Math.PI, r = rng(99);
    for (let i = 0; i < 7; i++) {
      const bx = w * (0.08 + r() * 0.84), by = h * (0.4 + r() * 0.5), rad = h * (0.18 + r() * 0.22), cx = bx + Math.cos(ph + i) * w * 0.03, cy = by + Math.sin(ph + i * 1.3) * h * 0.08;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, "rgba(255,235,59,.9)"); g.addColorStop(0.5, "rgba(255,109,0,.65)"); g.addColorStop(1, "rgba(255,109,0,0)"); circle(c, cx, cy, rad, g);
    }
    c.strokeStyle = "rgba(255,145,0,.55)"; c.lineWidth = h * 0.012; c.beginPath(); c.moveTo(0, h * 0.2); c.lineTo(w * 0.35, h * 0.45); c.moveTo(w * 0.6, 0); c.lineTo(w * 0.8, h * 0.35); c.stroke();
  },
  gold_empire: (c, w, h, t) => {
    const cx = w / 2, cy = h / 2; const bg = c.createRadialGradient(cx, cy, 0, cx, cy, w * 0.7); bg.addColorStop(0, "#3B2A00"); bg.addColorStop(1, "#0D0900"); c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.save(); c.translate(cx, cy); c.rotate(((t * 360) / 3) * (Math.PI / 180)); c.fillStyle = "rgba(255,215,0,.22)"; const n = 18, reach = w * 0.9, half = ((360 / n / 4) * Math.PI) / 180;
    for (let i = 0; i < n; i++) { const a = (i * 2 * Math.PI) / n; c.beginPath(); c.moveTo(0, 0); c.lineTo(reach * Math.cos(a - half), reach * Math.sin(a - half)); c.lineTo(reach * Math.cos(a + half), reach * Math.sin(a + half)); c.closePath(); c.fill(); }
    c.restore();
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, h * 0.5); g.addColorStop(0, "#FFF59D"); g.addColorStop(0.5, "rgba(255,215,0,.5)"); g.addColorStop(1, "rgba(255,215,0,0)"); circle(c, cx, cy, h * 0.5, g);
    c.lineWidth = h * 0.015; c.strokeStyle = "#FFD700"; c.beginPath(); c.arc(cx, cy, h * 0.3, 0, 7); c.stroke(); c.lineWidth = h * 0.008; c.strokeStyle = "#B8860B"; c.beginPath(); c.arc(cx, cy, h * 0.36, 0, 7); c.stroke();
  },
};
const STATIC = new Set(["fog", "stripes", "sunset_sea", "synth_grid", "cyber_city"]);

/** Порт ShopBannerArt: баннер рисуется кодом на всю область родителя; цикл анимации 12 с */
export function ShopBannerArt({ bannerId }: { bannerId?: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, draw = bannerId ? ART[bannerId] : null; if (!cv || !draw || !bannerById(bannerId)) return;
    const c = cv.getContext("2d")!; let raf = 0, alive = true; const start = performance.now();
    const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.max(1, r.width * d); cv.height = Math.max(1, r.height * d); };
    const frame = (now: number) => { if (!alive) return; draw(c, cv.width, cv.height, ((now - start) % 12000) / 12000); if (!STATIC.has(bannerId!)) raf = requestAnimationFrame(frame); };
    fit(); const ro = new ResizeObserver(() => { fit(); if (STATIC.has(bannerId!)) draw(c, cv.width, cv.height, 0); }); ro.observe(cv); raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); };
  }, [bannerId]);
  if (!bannerById(bannerId)) return null;
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}
