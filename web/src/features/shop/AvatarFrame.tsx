"use client";
import { useMemo } from "react";
import { frameById } from "@/lib/shopData";

const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
function mix(hex: string, to: number, t: number) {
  const h = hex.replace("#", ""); const v = h.length === 8 ? h.slice(2) : h;
  const rgb = /^[0-9a-f]{6}$/i.test(v) ? [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) : [128, 128, 128];
  return `rgb(${rgb.map((c) => lerp(c, to, t)).join(",")})`;
}
const ringMask = (w: number) => `radial-gradient(farthest-side, transparent calc(100% - ${w}%), #000 calc(100% - ${w}% + .6px))`;

/**
 * Порт AvatarFrameOverlay: рамка поверх аватарки. Кладётся в тот же relative-блок, что и аватарка.
 * Анимации — на CSS (вращение 3,5 с, пульс 1,3 с), чтобы лента с десятками рамок не тормозила.
 */
export function AvatarFrameOverlay({ frameId, bannerColor = "#808080" }: { frameId?: string | null; bannerColor?: string }) {
  const frame = frameById(frameId);
  const pixels = useMemo(() => {
    if (frame?.style.kind !== "pixel") return null;
    const cells = Math.ceil(100 / 5.5); const cell = 5.5; const o = 50 - (cells * cell) / 2; const band = 50 - cell; const pal = frame.style.palette;
    const out: { x: number; y: number; c: string }[] = [];
    for (let gy = 0; gy < cells; gy++) for (let gx = 0; gx < cells; gx++) {
      const cx = o + gx * cell + cell / 2, cy = o + gy * cell + cell / 2;
      if (Math.abs(Math.hypot(cx - 50, cy - 50) - band) <= cell * 0.7) {
        const k = (gx * 7 + gy * 13) % (pal?.length ?? 4);
        out.push({ x: o + gx * cell, y: o + gy * cell, c: pal?.length ? pal[k] : [mix(bannerColor, 255, 0.35), mix(bannerColor, 0, 0.3), bannerColor, bannerColor][k] });
      }
    }
    return out;
  }, [frame, bannerColor]);
  if (!frame) return null;
  const st = frame.style;

  const layers: React.ReactNode[] = [];
  if (st.kind === "gradient") {
    const bg = `conic-gradient(${[...st.colors, st.colors[0]].join(",")})`;
    const w = st.width * 100 * 2 / 2; // доля радиуса: width * outerRadius → в % от радиуса
    const style = (extra: React.CSSProperties): React.CSSProperties => ({ position: "absolute", inset: 0, borderRadius: "50%", background: bg, animation: st.spin ? "frame-spin 3.5s linear infinite" : undefined, ...extra });
    if (st.glow) layers.push(<div key="g" style={style({ opacity: 0.3, filter: "blur(2px)", WebkitMask: ringMask(w * 1.8), mask: ringMask(w * 1.8) })} />);
    layers.push(<div key="r" className={st.pulse ? "frame-breathe" : undefined} style={{ ...style({}), ["--fw" as string]: `${w}%`, WebkitMask: st.pulse ? "radial-gradient(farthest-side, transparent calc(100% - var(--fw)), #000 calc(100% - var(--fw) + .6px))" : ringMask(w), mask: st.pulse ? "radial-gradient(farthest-side, transparent calc(100% - var(--fw)), #000 calc(100% - var(--fw) + .6px))" : ringMask(w) }} />);
  }
  const svgCommon = { viewBox: "0 0 100 100", className: "absolute inset-0 h-full w-full overflow-visible" } as const;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {layers}
      {st.kind === "dashed" && (() => {
        const stroke = 50 * st.width, r = 50 - stroke / 2, seg = (2 * Math.PI * r) / (st.dashes * 2);
        return (<svg {...svgCommon}>
          {st.glow && <circle cx="50" cy="50" r={r} fill="none" stroke={st.color} strokeOpacity={0.25} strokeWidth={stroke * 1.8} />}
          <circle cx="50" cy="50" r={r} fill="none" stroke={st.color} strokeWidth={stroke} strokeDasharray={`${seg} ${seg}`} style={{ transformOrigin: "50% 50%", animation: "frame-spin 3.5s linear infinite" }} />
        </svg>);
      })()}
      {st.kind === "double" && (() => {
        const os = 50 * 0.07, is = 50 * 0.045, gap = 50 * 0.035;
        return (<svg {...svgCommon}>
          <circle cx="50" cy="50" r={50 - os / 2} fill="none" stroke={st.outer} strokeWidth={os} />
          <circle cx="50" cy="50" r={50 - os - gap - is / 2} fill="none" stroke={st.inner} strokeWidth={is} style={st.pulse ? { animation: "frame-pulse-op 1.3s ease-in-out infinite alternate" } : undefined} />
        </svg>);
      })()}
      {st.kind === "pixel" && pixels && <svg {...svgCommon} shapeRendering="crispEdges">{pixels.map((p, i) => <rect key={i} x={p.x} y={p.y} width={5.5} height={5.5} fill={p.c} />)}</svg>}
      {st.kind === "gold" && (() => {
        const stroke = 5, r = 50 - stroke / 2;
        return (<>
          <svg {...svgCommon}><circle cx="50" cy="50" r={r} fill="none" stroke="#FFD700" strokeOpacity={0.25} strokeWidth={stroke * 1.9} /></svg>
          <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "conic-gradient(#FFD700,#FFF6B0,#FFD700,#B8860B,#FFD700,#FFF6B0,#FFD700,#B8860B,#FFD700)", animation: "frame-spin 3.5s linear infinite", WebkitMask: ringMask(10), mask: ringMask(10) }} />
          <svg {...svgCommon}><circle cx="50" cy="50" r={50 - stroke * 0.12} fill="none" stroke="#B8860B" strokeWidth={stroke * 0.16} /><circle cx="50" cy="50" r={50 - stroke * 0.95} fill="none" stroke="#B8860B" strokeOpacity={0.8} strokeWidth={stroke * 0.14} /></svg>
        </>);
      })()}
      {frame.orbit && (
        <svg {...svgCommon} style={{ animation: `frame-spin ${3.5 / Math.abs(frame.orbit.speed)}s linear infinite ${frame.orbit.speed < 0 ? "reverse" : ""}`, transformOrigin: "50% 50%" }}>
          {Array.from({ length: frame.orbit.count }, (_, i) => {
            const a = (i * 2 * Math.PI) / frame.orbit!.count; const x = 50 + 47.5 * Math.cos(a), y = 50 + 47.5 * Math.sin(a);
            return (<g key={i} style={{ animation: `frame-twinkle 1.${i % 5 + 2}s ease-in-out infinite alternate` }}>
              <circle cx={x} cy={y} r={5.5} fill={frame.orbit!.color} fillOpacity={0.35} /><circle cx={x} cy={y} r={2.75} fill={frame.orbit!.color} />
            </g>);
          })}
        </svg>
      )}
    </div>
  );
}

/** Аватарка с рамкой: рамка лежит поверх, аватарка чуть уменьшена */
export function FramedAvatar({ size, src, fallback, frameId, bannerColor, className }: { size: number; src?: string | null; fallback: string; frameId?: string | null; bannerColor?: string; className?: string }) {
  const pad = frameId ? Math.round(size * 0.05) : 0;
  return (
    <div className={"relative " + (className ?? "")} style={{ width: size, height: size }}>
      <div className="absolute flex items-center justify-center overflow-hidden rounded-full bg-primary/20 font-bold text-primary" style={{ inset: pad, fontSize: size * 0.38 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="Аватар" className="h-full w-full object-cover" /> : fallback.slice(0, 1).toUpperCase()}
      </div>
      <AvatarFrameOverlay frameId={frameId} bannerColor={bannerColor} />
    </div>
  );
}
