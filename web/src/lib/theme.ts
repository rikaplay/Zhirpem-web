"use client";
import { useEffect, useState } from "react";

// Порт ThemeManager + AppThemeMode: тема приложения применяется через CSS-переменные на <html>
export type AppThemeMode = "LIGHT" | "DARK" | "AMOLED" | "SYSTEM" | "MATERIAL_YOU_LIGHT" | "MATERIAL_YOU_DARK";
export type ThemeType = "DEFAULT" | "material_you_light" | "material_you_dark";
export const PASTELS: [string, string][] = [["#B2F2BB", "Мята"], ["#E5DBFF", "Лаванда"], ["#FFD8A8", "Персик"], ["#A5D8FF", "Небесный"], ["#FFD1DC", "Сакура"]];
export const THEME_LABELS: [AppThemeMode, string][] = [["LIGHT", "☀️ Светлая (Зеленая)"], ["DARK", "🌙 Тёмная (Зеленая)"], ["AMOLED", "⬛ AMOLED (Черная)"], ["SYSTEM", "🤖 Как в системе"], ["MATERIAL_YOU_LIGHT", "🎨 Material You (Светлая)"], ["MATERIAL_YOU_DARK", "🎨 Material You (Тёмная)"]];

const K = { mode: "app_theme", type: "theme_type", color: "custom_color", font: "pref:font_size_multiplier" };
const subs = new Set<() => void>();
const get = (k: string, d: string) => (typeof window === "undefined" ? d : localStorage.getItem(k) ?? d);
export const getThemeMode = () => get(K.mode, "SYSTEM") as AppThemeMode;
export const getThemeType = () => get(K.type, "DEFAULT") as ThemeType;
export const getCustomColor = () => get(K.color, "#E5DBFF");
export const getFontScale = () => Number(get(K.font, "1"));
const emit = () => { applyTheme(); subs.forEach((f) => f()); };
export const setThemeMode = (m: AppThemeMode) => { localStorage.setItem(K.mode, m); emit(); };
export const setThemeType = (t: ThemeType) => { localStorage.setItem(K.type, t); emit(); };
export const setCustomColor = (c: string) => { localStorage.setItem(K.color, c); emit(); };
export const setFontScale = (v: number) => { localStorage.setItem(K.font, String(v)); emit(); };
export function useTheme() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => void subs.delete(f); }, []);
  return { mode: getThemeMode(), type: getThemeType(), color: getCustomColor(), font: getFontScale() };
}

const rgb = (hex: string): [number, number, number] => { const h = hex.replace("#", ""); const v = /^[0-9a-f]{6}$/i.test(h) ? h : "E5DBFF"; return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as [number, number, number]; };
const trip = (c: [number, number, number]) => c.join(" ");
const lum = (c: number[]) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

interface Scheme { dark: boolean; vars?: Record<string, string> }
function custom(dark: boolean): Scheme {
  const p = rgb(getCustomColor());
  const base = dark ? { background: "28 27 31", surface: "43 41 48", on: "230 225 229", err: "242 184 181", errc: "#8C1D18" } : { background: "248 249 250", surface: "236 238 240", on: "28 27 31", err: "179 38 30", errc: "#F9DEDC" };
  return { dark, vars: { "--primary": trip(p), "--background": base.background, "--surface": base.surface, "--on-surface": base.on, "--error": base.err, "--error-container": base.errc, "--on-primary": lum(p) > 0.55 ? "28 27 31" : "255 255 255" } };
}
function scheme(): Scheme {
  const type = getThemeType(), mode = getThemeMode();
  if (type === "material_you_light") return custom(false);
  if (type === "material_you_dark") return custom(true);
  if (mode === "MATERIAL_YOU_LIGHT") return custom(false);
  if (mode === "MATERIAL_YOU_DARK") return custom(true);
  if (mode === "AMOLED") return { dark: true, vars: { "--background": "0 0 0", "--surface": "10 10 10" } };
  if (mode === "LIGHT") return { dark: false };
  if (mode === "DARK") return { dark: true };
  return { dark: typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches };
}
export function applyTheme() {
  if (typeof document === "undefined") return;
  const el = document.documentElement; const s = scheme();
  ["--primary", "--background", "--surface", "--on-surface", "--error", "--error-container", "--on-primary"].forEach((v) => el.style.removeProperty(v));
  el.setAttribute("data-theme", s.dark ? "dark" : "light");
  Object.entries(s.vars ?? {}).forEach(([k, v]) => el.style.setProperty(k, v));
  const bg = getComputedStyle(el).getPropertyValue("--background").trim().split(/\s+/).map(Number);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg.length === 3 ? `rgb(${bg.join(",")})` : "#121413");
  el.style.fontSize = `${16 * getFontScale()}px`;
}
