"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { setRecordingActive } from "@/lib/recording";
import { toast } from "@/lib/toast";

export type RecState = "IDLE" | "HOLDING" | "LOCKED";
export type RecMode = "AUDIO" | "VIDEO";
export interface RecResult { kind: "voice" | "video_square"; blob: Blob; durationMs: number; peaks: number[] }

const MIN_MS = 700, MAX_AUDIO_MS = 10 * 60_000, MAX_VIDEO_MS = 60_000;

/** Сводит уровни громкости к 40 столбикам (8..100), как downsamplePeaks в Android */
export function downsamplePeaks(samples: number[], bars = 40): number[] {
  if (!samples.length) return [];
  const out = Array.from({ length: bars }, (_, b) => {
    const from = Math.min(samples.length - 1, Math.floor((b * samples.length) / bars)); const to = Math.min(samples.length, Math.max(from + 1, Math.floor(((b + 1) * samples.length) / bars)));
    let peak = 0; for (let i = from; i < to; i++) peak = Math.max(peak, samples[i]); return peak;
  });
  const mx = Math.max(1, ...out);
  return out.map((v) => Math.max(8, Math.min(100, Math.round(Math.sqrt(v / mx) * 100))));
}
function pickMime(video: boolean): string | undefined {
  const list = video ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return list.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t));
}

/** Запись голосовых и видеосообщений (MediaRecorder). Видео пишется через квадратный canvas — так работает переключение камеры во время записи */
export function useRecorder(opts: { canStart: () => boolean; onFinished: (r: RecResult) => void }) {
  const [state, setState] = useState<RecState>("IDLE");
  const [mode, setMode] = useState<RecMode>("AUDIO");
  const [elapsed, setElapsed] = useState(0);
  const [live, setLive] = useState<number[]>([]);
  const [paused, setPaused] = useState(false);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const r = useRef<{ rec: MediaRecorder | null; chunks: Blob[]; start: number; pausedAt: number; pausedTotal: number; samples: number[]; mode: RecMode; cleanup: (() => void)[]; cam: MediaStream | null; vid: HTMLVideoElement | null; facing: "user" | "environment"; state: RecState; timer: ReturnType<typeof setInterval> | null }>(
    { rec: null, chunks: [], start: 0, pausedAt: 0, pausedTotal: 0, samples: [], mode: "AUDIO", cleanup: [], cam: null, vid: null, facing: "user", state: "IDLE", timer: null });
  const cb = useRef(opts); cb.current = opts;

  const teardown = () => {
    const s = r.current;
    if (s.timer) clearInterval(s.timer); s.timer = null;
    s.cleanup.forEach((f) => { try { f(); } catch {} }); s.cleanup = [];
    s.cam?.getTracks().forEach((t) => t.stop()); s.cam = null; s.vid = null; s.rec = null;
    setPreviewStream(null); setPaused(false); setElapsed(0); setLive([]); s.samples = [];
    s.state = "IDLE"; setState("IDLE"); setRecordingActive(false);
  };

  const finish = useCallback((send: boolean) => {
    const s = r.current; if (s.state === "IDLE") return;
    const dur = Date.now() - s.start - s.pausedTotal - (s.pausedAt ? Date.now() - s.pausedAt : 0);
    const really = send && dur >= MIN_MS; const m = s.mode; const peaks = downsamplePeaks(s.samples);
    const rec = s.rec;
    if (!rec || rec.state === "inactive") { teardown(); return; }
    rec.onstop = () => {
      const blob = new Blob(s.chunks, { type: rec.mimeType || (m === "AUDIO" ? "audio/webm" : "video/webm") });
      teardown();
      if (really && blob.size > 0) cb.current.onFinished({ kind: m === "AUDIO" ? "voice" : "video_square", blob, durationMs: dur, peaks });
    };
    try { rec.stop(); } catch { teardown(); }
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    if (r.current.state !== "IDLE" || !cb.current.canStart()) return false;
    const s = r.current; const m = mode; s.mode = m; s.chunks = []; s.samples = []; s.pausedTotal = 0; s.pausedAt = 0;
    try {
      if (m === "AUDIO") {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const ac = new (window.AudioContext || (window as any).webkitAudioContext)(); const an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(stream).connect(an);
        const buf = new Uint8Array(an.fftSize);
        s.cleanup.push(() => { stream.getTracks().forEach((t) => t.stop()); void ac.close(); });
        const mime = pickMime(false); s.rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        s.timer = setInterval(() => {
          an.getByteTimeDomainData(buf); let mx = 0; for (const v of buf) mx = Math.max(mx, Math.abs(v - 128));
          const amp = Math.min(100, Math.round((mx / 128) * 140)); s.samples.push(amp); if (s.samples.length > 6000) s.samples.shift();
          setLive(s.samples.slice(-40)); tick();
        }, 60);
      } else {
        const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: s.facing, width: { ideal: 720 }, height: { ideal: 720 } }, audio: true });
        s.cam = cam; const vid = document.createElement("video"); vid.muted = true; vid.playsInline = true; vid.srcObject = new MediaStream(cam.getVideoTracks()); await vid.play(); s.vid = vid;
        const canvas = document.createElement("canvas"); canvas.width = canvas.height = 480; const ctx = canvas.getContext("2d")!;
        let raf = 0; const draw = () => { const w = vid.videoWidth, h = vid.videoHeight; if (w && h) { const side = Math.min(w, h); ctx.drawImage(vid, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 480, 480); } raf = requestAnimationFrame(draw); };
        draw(); s.cleanup.push(() => cancelAnimationFrame(raf));
        const out = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...cam.getAudioTracks()]);
        setPreviewStream(out);
        const mime = pickMime(true); s.rec = new MediaRecorder(out, mime ? { mimeType: mime, videoBitsPerSecond: 1_500_000 } : undefined);
        s.timer = setInterval(tick, 100);
      }
      s.rec!.ondataavailable = (e) => e.data.size && s.chunks.push(e.data);
      s.rec!.start(250); s.start = Date.now(); s.state = "HOLDING"; setState("HOLDING"); setRecordingActive(true);
      return true;
    } catch (e: any) {
      teardown(); toast(m === "AUDIO" ? "Для записи нужен доступ к микрофону" : "Для видеосообщения нужен доступ к камере и микрофону"); return false;
    }
    function tick() {
      const el = Date.now() - s.start - s.pausedTotal - (s.pausedAt ? Date.now() - s.pausedAt : 0); setElapsed(el);
      if (el >= (s.mode === "AUDIO" ? MAX_AUDIO_MS : MAX_VIDEO_MS)) finish(true);
    }
  }, [mode, finish]);

  const lock = useCallback(() => { if (r.current.state === "HOLDING") { r.current.state = "LOCKED"; setState("LOCKED"); } }, []);
  const togglePause = useCallback(() => {
    const s = r.current; if (!s.rec || s.mode !== "VIDEO") return;
    if (s.rec.state === "recording") { s.rec.pause(); s.pausedAt = Date.now(); setPaused(true); }
    else if (s.rec.state === "paused") { s.rec.resume(); s.pausedTotal += Date.now() - s.pausedAt; s.pausedAt = 0; setPaused(false); }
  }, []);
  const flip = useCallback(async () => {
    const s = r.current; if (s.mode !== "VIDEO" || !s.vid || !s.cam) return;
    s.facing = s.facing === "user" ? "environment" : "user";
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: s.facing, width: { ideal: 720 }, height: { ideal: 720 } } });
      s.cam.getVideoTracks().forEach((t) => t.stop()); s.vid.srcObject = next; await s.vid.play();
      s.cleanup.push(() => next.getTracks().forEach((t) => t.stop()));
    } catch { s.facing = s.facing === "user" ? "environment" : "user"; toast("Не удалось переключить камеру"); }
  }, []);
  useEffect(() => () => { if (r.current.state !== "IDLE") { try { r.current.rec?.stop(); } catch {} teardown(); } }, []); // eslint-disable-line

  return { state, mode, setMode, elapsed, live, paused, previewStream, start, finish, lock, togglePause, flip };
}
export type Recorder = ReturnType<typeof useRecorder>;
