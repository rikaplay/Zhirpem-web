"use client";
import { useEffect, useState } from "react";
import { getPref } from "@/lib/prefs";
import { playSound } from "@/lib/sound";

/** Порт SplashScreen.kt: лого 150dp, масштаб 1→4 и alpha 1→0 за 800 мс; премиум: лого → галочка */
export function SplashScreen({ isPremium = false, onDone }: { isPremium?: boolean; onDone: () => void }) {
  const [scaled, setScaled] = useState(false);
  const [badge, setBadge] = useState(false);

  useEffect(() => {
    if (!getPref("splash_screen_enabled")) { onDone(); return; }
    let dead = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      await wait(200);
      if (getPref("splash_sound_enabled")) playSound(isPremium ? "splash_sound_premium" : "splash_sound");
      if (isPremium) {
        await wait(500); if (dead) return; setBadge(true);
        await wait(600); if (dead) return; setScaled(true);
        await wait(800);
      } else {
        setScaled(true);
        await wait(800);
      }
      if (!dead) onDone();
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const t800 = "transform 800ms ease, opacity 800ms ease";
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-bg">
      {isPremium ? (<>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/jirpem_logo.png" alt="" className="absolute h-[150px] w-[150px]"
          style={{ opacity: badge ? 0 : 1, transition: "opacity 500ms ease" }} />
        <svg viewBox="0 0 24 24" className="absolute h-[150px] w-[150px]" fill="#0000FF"
          style={{ opacity: badge && !scaled ? 1 : 0, transform: `scale(${scaled ? 4 : 1})`, transition: scaled ? t800 : "opacity 500ms ease" }}>
          <path d="M23 12l-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.5 6.71 4.69 3.1 5.5l.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12zm-12.91 4.72l-3.8-3.81 1.48-1.48 2.32 2.33 5.85-5.87 1.48 1.48-7.33 7.35z" />
        </svg>
      </>) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/jirpem_logo.png" alt="" className="h-[150px] w-[150px]"
          style={{ opacity: scaled ? 0 : 1, transform: `scale(${scaled ? 4 : 1})`, transition: t800 }} />
      )}
    </div>
  );
}
