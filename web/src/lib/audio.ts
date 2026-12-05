// Порт AudioWaveformExtractor: 64 столбика, значения 0..100 (sqrt-нормализация), запасной вариант — псевдослучайная волна
export const BARS = 64;
export interface Waveform { peaks: number[]; durationMs: number }

function seeded(seed: string) {
  let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000) / 1000; };
}
export function fallbackWave(seed: string): Waveform {
  const rnd = seeded(seed); let level = 50;
  return { peaks: Array.from({ length: BARS }, () => (level = Math.max(12, Math.min(100, level + Math.round(rnd() * 50 - 25))))), durationMs: 0 };
}
export async function extractWaveform(file: File): Promise<Waveform> {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AC();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const data = buf.getChannelData(0); const size = Math.floor(data.length / BARS) || 1;
    const raw = Array.from({ length: BARS }, (_, i) => { let m = 0; for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j += 8) m = Math.max(m, Math.abs(data[j])); return m; });
    const mx = Math.max(0.0001, ...raw); void ctx.close();
    return { peaks: raw.map((p) => Math.max(6, Math.min(100, Math.round(Math.sqrt(p / mx) * 100)))), durationMs: Math.round(buf.duration * 1000) };
  } catch { return fallbackWave(file.name + file.size); }
}
export const fileTitle = (f: File) => f.name.replace(/\.[^.]+$/, "");
export const fmtTime = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
