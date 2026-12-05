"use client";
// Аналог Toast.makeText: событие → ToastHost
type Fn = (msg: string) => void;
const subs = new Set<Fn>();
export const toast = (msg: string) => subs.forEach((s) => s(msg));
export const onToast = (fn: Fn) => { subs.add(fn); return () => void subs.delete(fn); };
