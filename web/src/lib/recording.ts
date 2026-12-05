"use client";
import { useSyncExternalStore } from "react";

// Порт RecordingState: пока идёт запись голосового/видео, жест боковой панели отключён
let active = false;
const subs = new Set<() => void>();
export const setRecordingActive = (v: boolean) => { active = v; subs.forEach((s) => s()); };
export const useRecordingActive = () =>
  useSyncExternalStore((cb) => { subs.add(cb); return () => void subs.delete(cb); }, () => active, () => false);
