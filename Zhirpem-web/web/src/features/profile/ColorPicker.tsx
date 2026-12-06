"use client";
import { useRef, useState } from "react";

const PRESETS = ["#FF5722", "#4CAF50", "#2196F3", "#9C27B0", "#000000", "#FFFFFF"];
function hsv2hex(h: number, s: number) {
  const f = (n: number) => { const k = (n + h / 60) % 6; return 1 - s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return "#" + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Порт ColorPicker: цветовой круг (оттенок — угол, насыщенность — расстояние) и 6 готовых цветов */
export function ColorPicker({ initial, onChange }: { initial: string; onChange: (hex: string) => void }) {
  const [hex, setHex] = useState(initial);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const pick = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect(); const R = r.width / 2;
    let dx = e.clientX - r.left - R, dy = e.clientY - r.top - R;
    const dist = Math.min(Math.hypot(dx, dy), R);
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const a = (hue * Math.PI) / 180; dx = Math.cos(a) * dist; dy = Math.sin(a) * dist;
    setPos({ x: dx + R, y: dy + R });
    const c = hsv2hex(hue, dist / R); setHex(c); onChange(c);
  };
  return (
    <div className="flex flex-col items-center gap-4">
      <div ref={ref} className="relative h-[220px] w-[220px] touch-none rounded-full"
        style={{ background: "radial-gradient(circle, #fff, transparent 70%), conic-gradient(from 90deg, #f00, #f0f, #00f, #0ff, #0f0, #ff0, #f00)" }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => e.buttons && pick(e)}>
        {pos && <span className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow" style={{ left: pos.x, top: pos.y, background: hex }} />}
      </div>
      <div className="text-lg font-bold">{hex}</div>
      <div className="flex gap-2.5">
        {PRESETS.map((c) => (
          <button key={c} aria-label={c} className="h-[34px] w-[34px] rounded-full border border-fg/20" style={{ background: c }}
            onClick={() => { setHex(c); setPos(null); onChange(c); }} />
        ))}
      </div>
    </div>
  );
}
