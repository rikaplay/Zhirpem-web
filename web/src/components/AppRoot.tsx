"use client";
import { useEffect, useState } from "react";
import { getPref, setPref } from "@/lib/prefs";
import { useSession } from "@/lib/session";
import { Onboarding } from "@/features/onboarding/Onboarding";
import { SplashScreen } from "@/features/splash/SplashScreen";
import { AuthScreen } from "@/features/auth/AuthScreen";
import { NavProvider } from "@/features/nav/NavContext";
import { MainShell } from "@/features/main/MainShell";
import { applyTheme } from "@/lib/theme";
import { usePref } from "@/lib/prefs";
import { ToastHost } from "@/components/ui/ToastHost";

type Stage = "boot" | "onboarding" | "splash" | "app";

/** Порядок как в Android: онбординг (первый запуск) → сплэш → вход / главный экран */
export function AppRoot() {
  const session = useSession();
  const [stage, setStage] = useState<Stage>("boot");
  const [lowPerf] = usePref("low_perf_mode");
  useEffect(() => { document.documentElement.classList.toggle("low-perf", lowPerf); }, [lowPerf]);

  useEffect(() => {
    applyTheme();
    const mq = window.matchMedia("(prefers-color-scheme: dark)"); mq.addEventListener("change", applyTheme); return () => mq.removeEventListener("change", applyTheme);
  }, []);
  useEffect(() => { setStage(getPref("is_first_launch") ? "onboarding" : "splash"); }, []);

  if (stage === "boot" || session === undefined) return <div className="min-h-[100dvh] bg-bg" />;
  if (stage === "onboarding") return <Onboarding onFinish={() => { setPref("is_first_launch", false); setStage("splash"); }} />;
  if (stage === "splash") return <SplashScreen isPremium={!!session?.blueBadge} onDone={() => setStage("app")} />;
  if (!session) return <AuthScreen />;

  return <NavProvider key={session.username}><MainShell session={session} /><ToastHost /></NavProvider>;
}
