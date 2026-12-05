"use client";
import { useEffect, useRef } from "react";
import { usePref } from "@/lib/prefs";

// Контуры листьев 1:1 из FallingLeaves.kt (клён, дуб, берёза) + прожилки
const LEAF_SVG = [["M 0 16 L 0 8 C -4 10 -8 10 -10 6 C -8 5 -6 5 -6 4 C -12 4 -18 0 -18 -4 C -14 -3 -10 -2 -8 -4 C -12 -10 -10 -16 -7 -18 C -5 -14 -4 -10 -2 -8 C -3 -16 0 -24 0 -24 C 0 -24 3 -16 2 -8 C 4 -10 5 -14 7 -18 C 10 -16 12 -10 8 -4 C 10 -2 14 -3 18 -4 C 18 0 12 4 6 4 C 6 5 8 5 10 6 C 8 10 4 10 0 8 Z", "M 0 12 L 0 -20 M 0 6 L -14 -3 M 0 6 L 14 -3 M 0 -2 L -6 -15 M 0 -2 L 6 -15 M 0 8 L -8 5 M 0 8 L 8 5"], ["M 0 20 L 0 12 C -6 12 -10 9 -8 6 C -5 5 -4 5 -5 3 C -12 2 -14 -3 -10 -6 C -6 -5 -4 -4 -5 -8 C -10 -10 -11 -16 -7 -18 C -4 -16 -3 -14 -1 -12 L 0 -22 L 1 -12 C 3 -14 4 -16 7 -18 C 11 -16 10 -10 5 -8 C 4 -4 6 -5 10 -6 C 14 -3 12 2 5 3 C 4 5 5 5 8 6 C 10 9 6 12 0 12 Z", "M 0 16 L 0 -18 M 0 8 L -6 5 M 0 8 L 6 5 M 0 1 L -8 -4 M 0 1 L 8 -4 M 0 -7 L -6 -14 M 0 -7 L 6 -14"], ["M 0 18 L 0 10 C -12 8 -15 -2 -12 -10 C -9 -16 -4 -20 0 -24 C 4 -20 9 -16 12 -10 C 15 -2 12 8 0 10 Z", "M 0 14 L 0 -20 M 0 -12 L -8 -17 M 0 -12 L 8 -17 M 0 -7 L -8 -12 M 0 -7 L 8 -12 M 0 -2 L -8 -7 M 0 -2 L 8 -7 M 0 3 L -8 -2 M 0 3 L 8 -2 M 0 8 L -8 3 M 0 8 L 8 3 M 0 y L -8 y - 5 M 0 y L 8 y - 5"]];
let LEAF: Path2D[][] | null = null;
const leafPaths = () => (LEAF ??= LEAF_SVG.map((p) => p.map((d) => new Path2D(d))));

const COLORS = ["#D32F2F", "#E65100", "#FF8F00", "#F57F17", "#A04000", "#827717", "#C0392B"];
// В Android размеры и скорости заданы в физических пикселях (~2.6 на телефоне), в вебе — в CSS-пикселях
const K = 0.4;
interface Leaf { x: number; y: number; speed: number; rot: number; rotSpeed: number; swayPhase: number; swaySpeed: number; swayAmp: number; scale: number; alpha: number; type: number; color: string }
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
function reset(l: Leaf) {
  l.x = Math.random(); l.y = (-60 - Math.random() * 120) * K; l.speed = rnd(90, 200) * K; l.rot = Math.random() * 360; l.rotSpeed = rnd(-50, 50);
  l.swayPhase = Math.random() * 6.28; l.swaySpeed = rnd(1.2, 3.2); l.swayAmp = rnd(25, 65) * K; l.scale = rnd(0.75, 1.4) * K * 1.3;
  l.alpha = rnd(0.45, 0.9); l.type = Math.floor(Math.random() * 3); l.color = COLORS[Math.floor(Math.random() * COLORS.length)];
}

/** Порт FallingLeavesBackground: 18 листьев (клён / дуб / берёза) падают, качаются и вращаются; выключается настройкой и режимом низкой нагрузки */
export function FallingLeaves({ count = 18 }: { count?: number }) {
  const [enabled] = usePref("falling_leaves_enabled"); const [low] = usePref("low_perf_mode");
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv || !enabled || low) return;
    const c = cv.getContext("2d")!; let raf = 0, last = 0, w = 0, h = 0; const dpr = Math.min(2, window.devicePixelRatio || 1);
    const leaves: Leaf[] = Array.from({ length: count }, () => { const l = {} as Leaf; reset(l); return l; });
    const fit = () => { const r = cv.getBoundingClientRect(); w = r.width; h = r.height; cv.width = w * dpr; cv.height = h * dpr; leaves.forEach((l, i) => { l.y = (i / count) * h - 50 * K; }); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(cv);
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = 0; return; }
      const dt = last ? Math.min(0.08, (t - last) / 1000) : 0; last = t;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      for (const l of leaves) {
        l.y += l.speed * dt; l.rot += l.rotSpeed * dt; l.swayPhase += l.swaySpeed * dt; if (l.y > h + 60 * K) reset(l);
        const px = l.x * w + Math.sin(l.swayPhase) * l.swayAmp; const tumble = Math.max(0.2, Math.min(1, 0.35 + 0.65 * Math.abs(Math.cos(l.swayPhase))));
        c.save(); c.translate(px, l.y); c.rotate((l.rot * Math.PI) / 180); c.scale(l.scale * tumble, l.scale);
        c.globalAlpha = l.alpha; c.fillStyle = l.color; c.fill(leafPaths()[l.type][0]);
        c.globalAlpha = l.alpha * 0.8; c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 1 / Math.max(0.3, l.scale); c.stroke(leafPaths()[l.type][1]); c.restore();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [enabled, low, count]);
  if (!enabled || low) return null;
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
