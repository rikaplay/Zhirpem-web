"use client";
import { useEffect, useRef, useState } from "react";
import { callManager, useCall } from "@/lib/call/CallManager";
import { Icon } from "@/components/ui/Icon";
import { avatarUrl } from "@/lib/cloudinary";
import { cn } from "@/lib/cn";

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const STATUS_COLOR: Record<string, string> = { connected: "#4CAF50", completed: "#4CAF50", checking: "#FFEB3B", failed: "#F44336", disconnected: "#F44336" };
const STATUS_TEXT: Record<string, string> = { new: "Подключение…", calling: "Вызов…", checking: "Соединение…", connected: "Соединено", completed: "Соединено", disconnected: "Связь потеряна", failed: "Ошибка соединения", closed: "Завершено" };

function Ctl({ icon, bg, onClick, size = 56, label }: { icon: string; bg: string; onClick: () => void; size?: number; label: string }) {
  return <button aria-label={label} onClick={onClick} className="tap flex items-center justify-center rounded-full text-white" style={{ width: size, height: size, background: bg }}><Icon name={icon} size={size > 60 ? 32 : 24} bold /></button>;
}

/** Фон с аватаркой: при разговоре «дышит» свечением (CallAvatarBackground) */
function AvatarBg({ url, speaking }: { url: string | null; speaking: boolean }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0b0d0c]">
      {url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={url} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-[60px]" />
        : <div className="absolute inset-0" style={{ background: "conic-gradient(from 0deg, rgb(var(--primary) / .3), rgb(var(--primary) / .1), rgb(var(--primary) / .3))", filter: "blur(80px)", animation: speaking ? "none" : "spin 14s linear infinite" }} />}
    </div>
  );
}

/** Глобальный слой звонков: входящий вызов, экран разговора, свёрнутое окно и «Звонок окончен» */
export function CallHost({ username }: { username: string }) {
  const c = useCall();
  const remoteAudio = useRef<HTMLVideoElement>(null); const remoteVideo = useRef<HTMLVideoElement>(null); const localVideo = useRef<HTMLVideoElement>(null); const pip = useRef<HTMLVideoElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => { callManager.init(username); return () => callManager.dispose(); }, [username]);
  // звук собеседника играет через скрытый элемент (нужен и для аудиозвонков)
  useEffect(() => { const el = remoteAudio.current; if (el && c.remoteStream) { el.srcObject = c.remoteStream; void el.play().catch(() => {}); } }, [c.remoteStream]);
  useEffect(() => { for (const el of [remoteVideo.current, pip.current]) if (el && c.remoteStream) { el.srcObject = c.remoteStream; void el.play().catch(() => {}); } }, [c.remoteStream, c.minimized, c.active]);
  useEffect(() => { const el = localVideo.current; if (el && c.localStream) { el.srcObject = c.localStream; void el.play().catch(() => {}); } }, [c.localStream, c.videoOn, c.minimized]);

  const hasRemoteVideo = !!c.remoteStream?.getVideoTracks().length && c.callType === "VIDEO";
  const avatar = c.peerAvatar ? avatarUrl(c.peerAvatar, 400) ?? c.peerAvatar : null;
  const connected = c.connection === "connected" || c.connection === "completed";

  return (<>
    <video ref={remoteAudio} autoPlay playsInline className="hidden" />
    {c.endReason && !c.active && (
      <div className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black/85 text-white animate-fade-in">
        <Icon name="call_end" size={64} className="text-red-500" />
        <p className="mt-4 text-xl font-bold">{c.endReason === "Call ended" ? "Звонок окончен" : c.endReason}</p>
      </div>
    )}

    {c.active && c.showIncoming && (
      <div className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#0b0d0c] text-white animate-fade-in">
        <AvatarBg url={avatar} speaking={false} />
        <div className="relative flex h-40 w-40 items-center justify-center overflow-hidden rounded-full border-4 border-primary/50 bg-white/10 text-6xl font-bold" style={{ animation: "ring-pulse 1.6s ease-in-out infinite" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : (c.peerName || "?").slice(0, 1).toUpperCase()}
        </div>
        <div className="relative mt-6 text-center"><div className="text-[32px] font-extrabold">{c.peerName}</div><div className="text-lg text-white/60">{c.callType === "VIDEO" ? "Входящий видеозвонок..." : "Входящий вызов..."}</div></div>
        <div className="relative mt-24 flex gap-16">
          <Ctl icon="call_end" bg="#F44336" size={72} onClick={() => callManager.reject()} label="Отклонить" />
          <Ctl icon="phone" bg="#4CAF50" size={72} onClick={() => void callManager.accept()} label="Ответить" />
        </div>
      </div>
    )}

    {c.active && !c.showIncoming && !c.minimized && (
      <div className="fixed inset-0 z-[110] overflow-hidden bg-black text-white animate-fade-in">
        {hasRemoteVideo ? <video ref={remoteVideo} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-cover" /> : (
          <>
            <AvatarBg url={avatar} speaking={c.remoteSpeaking} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="relative flex h-40 w-40 items-center justify-center">
                {c.remoteSpeaking && <span className="absolute inset-0 rounded-full bg-primary/30" style={{ animation: "ring-pulse 1s ease-in-out infinite" }} />}
                <div className="relative flex h-40 w-40 items-center justify-center overflow-hidden rounded-full bg-white/10 text-6xl font-bold" style={{ border: `${c.remoteSpeaking ? 4 : 2}px solid ${c.remoteSpeaking ? "rgb(var(--primary))" : "rgb(255 255 255 / .3)"}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : (c.peerName || "?").slice(0, 1).toUpperCase()}
                </div>
              </div>
              <div className="mt-5 text-[28px] font-extrabold">{c.peerName}</div>
              <div className="mt-1 text-lg text-white/70">{connected ? fmt(c.duration) : STATUS_TEXT[c.connection] ?? c.connection}</div>
            </div>
          </>
        )}
        {/* своё видео (PiP 120×180) */}
        <div className="absolute right-4 top-[calc(60px+env(safe-area-inset-top))] h-[180px] w-[120px] overflow-hidden rounded-[20px] border-2 border-white/20 bg-black/60">
          {c.videoOn && c.callType === "VIDEO" ? <video ref={localVideo} autoPlay playsInline muted className="h-full w-full object-cover" style={{ transform: "scaleX(-1)" }} />
            : <div className="flex h-full items-center justify-center"><div className="flex h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-full border border-white/50 bg-white/10"><Icon name="user" size={28} /></div></div>}
        </div>
        <button aria-label="Свернуть" onClick={() => callManager.toggleMinimize()} className="tap absolute left-4 top-[calc(40px+env(safe-area-inset-top))] rounded-full p-2"><Icon name="minimize" size={26} /></button>
        <div className="absolute left-1/2 top-[calc(40px+env(safe-area-inset-top))] -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-[20px] bg-black/50 px-4 py-1.5 text-sm font-medium"><span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[c.connection] ?? "#fff" }} />{c.connection}</div>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center pb-[calc(32px+env(safe-area-inset-bottom))]">
          {more && (
            <div className="mb-4 w-4/5 max-w-sm rounded-xl bg-black/70 p-3 text-xs animate-slide-up">
              <div>Status: {c.connection}</div>
              {c.ping > 0 && <div className="font-bold" style={{ color: c.ping < 100 ? "#4CAF50" : c.ping < 200 ? "#FFEB3B" : "#F44336" }}>Ping: {c.ping}ms</div>}
              <div className="text-white/70">720p HD | Opus Audio</div>
            </div>
          )}
          <button className="mb-3 text-white/60" onClick={() => setMore(!more)}>{more ? "Меньше" : "Больше"}</button>
          <div className="flex items-center gap-5">
            <Ctl icon={c.audioOn ? "mic" : "mic_off"} bg={c.audioOn ? "rgb(255 255 255 / .2)" : "#F44336"} onClick={() => callManager.toggleAudio()} label="Микрофон" />
            <Ctl icon="flip" bg="rgb(255 255 255 / .2)" onClick={() => void callManager.flipCamera()} label="Сменить камеру" />
            <Ctl icon="call_end" bg="#F44336" size={64} onClick={() => callManager.hangup()} label="Завершить" />
            <Ctl icon={c.videoOn ? "video" : "video_off"} bg={c.videoOn ? "rgb(255 255 255 / .2)" : "#F44336"} onClick={() => callManager.toggleVideo()} label="Камера" />
          </div>
        </div>
      </div>
    )}

    {/* Свёрнутый звонок: окно 110×160 поверх приложения */}
    {c.active && !c.showIncoming && c.minimized && (
      <button onClick={() => callManager.toggleMinimize()} className={cn("fixed right-4 top-[calc(16px+env(safe-area-inset-top))] z-[110] h-[160px] w-[110px] overflow-hidden rounded-2xl border-2 border-white/30 bg-black shadow-2xl animate-pop")}>
        {hasRemoteVideo ? <video ref={pip} autoPlay playsInline muted className="h-full w-full object-cover" /> : (
          <span className="flex h-full flex-col items-center justify-center gap-1 bg-[#0b0d0c] text-white">
            <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-white/10 text-2xl font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : (c.peerName || "?").slice(0, 1).toUpperCase()}
            </span>
            <span className="text-xs">{connected ? fmt(c.duration) : "Вызов…"}</span>
          </span>
        )}
      </button>
    )}
  </>);
}
