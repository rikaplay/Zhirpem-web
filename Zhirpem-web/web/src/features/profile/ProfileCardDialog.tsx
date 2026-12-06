"use client";
import { useEffect, useRef, useState } from "react";
import { collection, doc, getCountFromServer, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useIsOnline } from "@/lib/presence";
import { vibrate } from "@/lib/prefs";
import { toast } from "@/lib/toast";
import { FramedAvatar } from "@/features/shop/AvatarFrame";
import { ShopBannerArt } from "@/features/shop/ShopBannerArt";
import { QrPanel, css, darken, hexToRgb, lighten } from "./QrPanel";

function formatCount(n: number) {
  const short = (v: number, u: string) => { const t = Math.floor(v / 100); return t % 10 === 0 ? `${t / 10}${u}` : `${Math.floor(t / 10)},${t % 10}${u}`; };
  if (n >= 10_000_000) return `${Math.floor(n / 1_000_000)}M`; if (n >= 1_000_000) return short(Math.floor(n / 1000), "M");
  if (n >= 10_000) return `${Math.floor(n / 1000)}K`; if (n >= 1_000) return short(n, "K"); return String(n);
}
export const profileLink = (u: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/u/${u.replace(/@/g, "").trim()}`;

/** Порт ProfileCardDialog: карта-визитка с наклоном за пальцем, бликом, «линзой» на логотипе; долгое нажатие — QR */
export function ProfileCardDialog({ username, fallbackName, fallbackAvatarUrl, fallbackStatus, onDismiss, onOpenProfile }:
  { username: string; fallbackName: string; fallbackAvatarUrl?: string | null; fallbackStatus?: string | null; onDismiss: () => void; onOpenProfile: () => void }) {
  const clean = username.replace(/@/g, "").trim();
  const [avatar, setAvatar] = useState(fallbackAvatarUrl ?? null);
  const [status, setStatus] = useState(fallbackStatus ?? "");
  const [bannerColor, setBannerColor] = useState("#808080");
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [eqBanner, setEqBanner] = useState<string | null>(null); const [eqFrame, setEqFrame] = useState<string | null>(null);
  const [priv, setPriv] = useState("all");
  const [followers, setFollowers] = useState(0);
  const online = useIsOnline(clean);
  const [showQr, setShowQr] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [lens, setLens] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; x: number; y: number } | null>(null);
  const [appear, setAppear] = useState(false);
  const card = useRef<HTMLDivElement>(null); const hold = useRef<ReturnType<typeof setTimeout>>(); const moved = useRef(false);

  useEffect(() => { const t = requestAnimationFrame(() => setAppear(true)); return () => cancelAnimationFrame(t); }, []);
  useEffect(() => {
    const off = onSnapshot(doc(db, "users", clean), (s) => {
      if (!s.exists()) return; const d = s.data();
      setAvatar(d.avatarUrl ?? avatar); setStatus(d.status ?? ""); setBannerColor(d.bannerColor ?? "#808080"); setBannerUrl(d.bannerUrl ?? null); setEqBanner(d.equippedBanner || null); setEqFrame(d.equippedFrame || null); setPriv(d.privacyLastSeen ?? "all");
    }, () => {});
    getCountFromServer(query(collection(db, "follows"), where("following", "==", clean))).then((c) => setFollowers(c.data().count)).catch(() => {});
    return off;
  }, [clean]); // eslint-disable-line

  const rgb = hexToRgb(bannerColor);
  const showOnline = online && priv !== "none";
  const onMove = (e: React.PointerEvent) => {
    const r = card.current!.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width - 0.5) * 2, ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
    setTilt({ ry: Math.max(-16, Math.min(16, nx * 14)), rx: Math.max(-16, Math.min(16, -ny * 14)), x: e.clientX - r.left, y: e.clientY - r.top });
    moved.current = true; clearTimeout(hold.current);
  };
  const down = (e: React.PointerEvent) => {
    card.current?.setPointerCapture(e.pointerId); setPressed(true); moved.current = false; onMove(e);
    hold.current = setTimeout(() => { if (!moved.current) { vibrate(25); setShowQr(true); } }, 500);
  };
  const up = () => { clearTimeout(hold.current); setPressed(false); setTilt(null); };
  const close = () => (showQr ? setShowQr(false) : onDismiss());

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden bg-black/60 animate-fade-in" onClick={close} style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}>
      <div style={{ perspective: 900, transform: `translateY(${showQr ? "-29vh" : 0}) scale(${showQr ? 0.9 : 1})`, transition: "transform .5s cubic-bezier(.34,1.2,.5,1)" }}>
        <div ref={card} onClick={(e) => e.stopPropagation()} onPointerDown={down} onPointerMove={(e) => pressed && onMove(e)} onPointerUp={up} onPointerCancel={up}
          className="relative h-[calc(min(86vw,360px)/1.586)] w-[min(86vw,360px)] touch-none select-none overflow-hidden rounded-[22px] shadow-2xl"
          style={{
            transform: `scale(${(appear ? 1 : 0.86) * (pressed ? 0.975 : 1)}) rotateX(${tilt?.rx ?? 0}deg) rotateY(${tilt?.ry ?? 0}deg) translateY(${appear ? 0 : 40}px)`,
            opacity: appear ? 1 : 0, transition: tilt ? "transform .05s linear" : "transform .5s cubic-bezier(.34,1.5,.5,1), opacity .3s",
            background: `linear-gradient(135deg, ${css(lighten(rgb, 0.18))}, ${css(rgb)}, ${css(darken(rgb, 0.35))})`,
          }}>
          {eqBanner ? <ShopBannerArt bannerId={eqBanner} />
            /* eslint-disable-next-line @next/next/no-img-element */
            : bannerUrl && <img src={bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div className="absolute inset-0" style={{ background: "linear-gradient(225deg, transparent 55%, rgb(0 0 0 / .55))" }} />
          {/* блик: следует за пальцем, в покое плавно качается */}
          <div className="pointer-events-none absolute inset-0 card-sway" style={tilt ? { background: `radial-gradient(circle at ${tilt.x}px ${tilt.y}px, rgb(255 255 255 / .30), transparent 62%)` } : undefined} />
          <div className="pointer-events-none absolute inset-0 rounded-[22px]" style={{ border: "1.5px solid transparent", background: "linear-gradient(135deg, rgb(255 255 255 / .55), rgb(255 255 255 / .06), rgb(255 255 255 / .32)) border-box", WebkitMask: "linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0)", WebkitMaskComposite: "xor", maskComposite: "exclude" }} />

          {/* аватар и «Профиль» */}
          <div className="absolute left-4 top-4 h-14 w-14 rounded-full border-2 border-white/70 bg-white/20 p-px"><FramedAvatar size={52} src={avatar} fallback={fallbackName || clean} frameId={eqFrame} bannerColor={bannerColor} /></div>
          <button onPointerDown={(e) => e.stopPropagation()} onClick={() => { vibrate(10); onOpenProfile(); }}
            className="absolute right-4 top-4 rounded-full border border-white/45 bg-white/[.22] px-4 py-1.5 text-[13px] font-semibold text-white" style={{ textShadow: "0 2px 4px rgb(0 0 0 / .35)" }}>Профиль</button>

          {/* чип */}
          <div className="absolute left-5 h-[35px] w-[46px] rounded-md" style={{ top: "37%", background: "linear-gradient(135deg,#f6e3a1,#c9a24a 55%,#f1d88a)", boxShadow: "inset 0 0 0 1px rgb(0 0 0 / .25)" }}>
            <span className="absolute inset-x-0 top-1/2 h-px bg-black/25" /><span className="absolute inset-y-0 left-1/2 w-px bg-black/25" />
          </div>

          {/* логотип-«линза»: удержание увеличивает кольцо */}
          <div className="absolute flex h-20 w-20 items-center justify-center" style={{ left: "76%", top: "43%", transform: "translate(-50%,-50%)" }}
            onPointerDown={() => { setLens(true); vibrate(25); }} onPointerUp={() => setLens(false)} onPointerLeave={() => setLens(false)}>
            <span className="absolute rounded-full border border-white/50 transition-all duration-500" style={{ width: lens ? 78 : 50, height: lens ? 78 : 50, opacity: lens ? 1 : 0.5, boxShadow: lens ? "inset 0 0 18px rgb(255 255 255 / .35)" : "none", transitionTimingFunction: "cubic-bezier(.34,1.6,.5,1)" }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-white.png" alt="" className="relative h-9 w-9 object-contain opacity-90" />
          </div>

          {/* низ карты */}
          <div className="absolute inset-x-4 bottom-4 flex items-end justify-between">
            <div className="min-w-0">
              {status && <div className="truncate text-xs text-white/90" style={{ textShadow: "0 2px 4px rgb(0 0 0 / .45)" }}>{status}</div>}
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/85">
                <span className="h-2 w-2 rounded-full" style={{ background: showOnline ? "#4CAF50" : "rgb(255 255 255 / .45)" }} />{showOnline ? "в сети" : "не в сети"}
              </div>
              <div className="relative mt-1.5 font-mono text-[19px] font-semibold tracking-[2px]">
                <span className="absolute left-0 top-[1.2px] truncate text-white/40">{clean.toUpperCase()}</span>
                <span className="relative truncate text-white" style={{ textShadow: "-1px -1.5px 2px rgb(0 0 0 / .5)" }}>{clean.toUpperCase()}</span>
              </div>
            </div>
            <div className="ml-3 shrink-0 rounded-[14px] border border-white/25 bg-black/[.22] px-3 py-1.5 text-center">
              <div className="text-[15px] font-bold text-white">{formatCount(followers)}</div><div className="text-[9px] text-white/75">подписчиков</div>
            </div>
          </div>
        </div>
      </div>
      {showQr && <QrPanel link={profileLink(clean)} username={clean} accent={rgb} onClose={() => setShowQr(false)}
        onCopy={() => { void navigator.clipboard?.writeText(profileLink(clean)).then(() => toast("Ссылка скопирована")).catch(() => toast("Не удалось скопировать")); }} />}
    </div>
  );
}
