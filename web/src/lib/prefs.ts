"use client";
import { useEffect, useState } from "react";

// Аналог SharedPreferences. Ключи и значения по умолчанию 1:1 с AnimationSettings.kt
const DEFAULTS = {
  splash_screen_enabled: true,
  splash_sound_enabled: true,
  falling_leaves_enabled: true,
  glass_enabled: true,
  low_perf_mode: false,
  is_first_launch: true,
  vibration_enabled: true,
} as const;
export type PrefKey = keyof typeof DEFAULTS;

const listeners = new Set<() => void>();

export function getPref<K extends PrefKey>(k: K): boolean {
  if (typeof window === "undefined") return DEFAULTS[k];
  const v = window.localStorage.getItem("pref:" + k);
  return v === null ? DEFAULTS[k] : v === "1";
}
export function setPref(k: PrefKey, v: boolean) {
  window.localStorage.setItem("pref:" + k, v ? "1" : "0");
  listeners.forEach((l) => l());
}
export function usePref(k: PrefKey): [boolean, (v: boolean) => void] {
  const [val, setVal] = useState<boolean>(DEFAULTS[k]);
  useEffect(() => {
    const sync = () => setVal(getPref(k));
    sync();
    listeners.add(sync);
    return () => void listeners.delete(sync);
  }, [k]);
  return [val, (v) => setPref(k, v)];
}

// ---- Числовые и строковые настройки ----
export function getNum(k: string, def: number): number {
  if (typeof window === "undefined") return def;
  const v = window.localStorage.getItem("pref:" + k);
  return v === null ? def : Number(v);
}
export function setNum(k: string, v: number) {
  window.localStorage.setItem("pref:" + k, String(v));
  listeners.forEach((l) => l());
}
/** glass_alpha по умолчанию 0.4 (SettingsManager) */
export function useGlassAlpha(): number {
  const [v, setV] = useState(0.4);
  useEffect(() => {
    const sync = () => setV(getNum("glass_alpha", 0.4));
    sync(); listeners.add(sync);
    return () => void listeners.delete(sync);
  }, []);
  return v;
}
/** Вибрация включена по умолчанию (vibration_enabled в user_session) */
export const vibrate = (ms = 8) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator && getPref("vibration_enabled" as PrefKey)) navigator.vibrate(ms);
};
