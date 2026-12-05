"use client";
// Аналог SoundManager: звуки лежат в /public/sounds
export type SoundName = "splash_sound" | "splash_sound_premium" | "msg_send" | "msg_receive" | "rec_start" | "beep";
export function playSound(name: SoundName, volume = 1) {
  try {
    const ext = name.startsWith("msg") || name === "rec_start" ? "wav" : "mp3";
    const a = new Audio(`/sounds/${name}.${ext}`);
    a.volume = volume;
    void a.play().catch(() => {}); // браузер может запретить автозвук до первого касания
  } catch {}
}
