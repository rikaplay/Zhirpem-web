"use client";
import { useEffect, useState } from "react";
import { getPref, setPref } from "./prefs";
import { getThemeMode, getThemeType, setThemeMode, setThemeType, type AppThemeMode, type ThemeType } from "./theme";

// Порт EnergySaverViewModel/Repository: автопереключение по заряду; настройки до включения запоминаются и возвращаются
const L = (k: string) => localStorage.getItem("energy:" + k);
const S = (k: string, v: string) => localStorage.setItem("energy:" + k, v);
export const energyAuto = () => (L("auto") ?? "1") === "1";
export const energyThreshold = () => Number(L("threshold") ?? 20);
export const energyActive = () => L("active") === "1";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function activateEnergySaver() {
  if (energyActive()) return;
  if (getPref("glass_enabled") || !getPref("low_perf_mode")) {
    S("snap", JSON.stringify({ glass: getPref("glass_enabled"), themeType: getThemeType(), mode: getThemeMode(), anim: !getPref("low_perf_mode") }));
  }
  setPref("low_perf_mode", true); setPref("glass_enabled", false); setThemeType("DEFAULT"); setThemeMode("DARK");
  S("active", "1"); emit();
}
export function deactivateEnergySaver() {
  if (!energyActive() && !getPref("low_perf_mode")) return;
  try {
    const s = JSON.parse(L("snap") || "{}") as { glass?: boolean; themeType?: ThemeType; mode?: AppThemeMode; anim?: boolean };
    setPref("glass_enabled", s.glass ?? true); setPref("low_perf_mode", !(s.anim ?? true));
    if (s.themeType) setThemeType(s.themeType); if (s.mode) setThemeMode(s.mode);
  } catch {}
  S("active", "0"); emit();
}
export function setEnergyAuto(v: boolean) { S("auto", v ? "1" : "0"); emit(); }
export function setEnergyThreshold(v: number) { S("threshold", String(v)); emit(); }

/** Заряд батареи (Battery API есть только в Chromium; в других браузерах level = null) */
export function useEnergy() {
  const [, force] = useState(0); const [level, setLevel] = useState<number | null>(null);
  useEffect(() => { const f = () => force((n) => n + 1); listeners.add(f); return () => void listeners.delete(f); }, []);
  useEffect(() => {
    const nav = navigator as any; if (!nav.getBattery) return; let off = () => {};
    nav.getBattery().then((b: any) => { const upd = () => setLevel(Math.round(b.level * 100)); upd(); b.addEventListener("levelchange", upd); off = () => b.removeEventListener("levelchange", upd); });
    return () => off();
  }, []);
  // автоматика
  useEffect(() => {
    if (level === null || !energyAuto()) return;
    if (level <= energyThreshold() && !energyActive()) activateEnergySaver();
    else if (level > energyThreshold() && (energyActive() || getPref("low_perf_mode"))) deactivateEnergySaver();
  }, [level]);
  return { level, auto: energyAuto(), threshold: energyThreshold(), active: energyActive() };
}
