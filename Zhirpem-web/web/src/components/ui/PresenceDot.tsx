"use client";
import { useIsOnline } from "@/lib/presence";
import { usePref } from "@/lib/prefs";

/** PresenceIndicator: зелёная точка 12px с каймой; скрыта при low_perf (как при выключенных анимациях) */
export function PresenceDot({ username, className }: { username: string; className?: string }) {
  const online = useIsOnline(username);
  const [low] = usePref("low_perf_mode");
  if (!online || low) return null;
  return <span className={className} style={{ width: 12, height: 12, borderRadius: 9999, background: "#4CAF50", border: "2px solid rgb(var(--surface))", display: "block" }} />;
}
