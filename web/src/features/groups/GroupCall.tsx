"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { activeMembers, groupCall } from "@/lib/call/groupCall";
import { sendTextMessage } from "@/lib/chatRepo";
import { setRecordingActive } from "@/lib/recording";
import { useUser } from "@/lib/groups";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/Button";
import { Portal } from "@/components/ui/Portal";
import { MemberAvatar } from "./GroupAvatar";

const useCall = () => useSyncExternalStore(groupCall.subscribe, groupCall.snapshot, groupCall.snapshot);

export async function joinGroupCall(chatId: string, me: string, video: boolean, busy?: boolean) {
  if (busy) return toast("Сначала завершите текущий звонок");
  try {
    if (await groupCall.join(chatId, me, video)) await sendTextMessage(chatId, me, "📞 Начат групповой звонок, присоединяйтесь");
  } catch (e: any) { toast(e?.name === "NotAllowedError" ? "Разрешите доступ к микрофону и камере" : e?.message || "Не удалось войти в звонок"); }
}

export function GroupCallBanner({ chatId, me, busy }: { chatId: string; me: string; busy?: boolean }) {
  const [count, setCount] = useState(0); const call = useCall();
  useEffect(() => { setCount(0); return onSnapshot(doc(db, "group_calls", chatId), (s) => setCount(Object.keys(activeMembers(s.data())).length), () => {}); }, [chatId]);
  if (!count || call.chatId === chatId) return null;
  return (
    <div className="relative z-10 flex items-center gap-2 bg-primary/15 px-4 py-1 text-sm">
      <span className="flex-1">Идёт звонок: {count}</span>
      <Button variant="text" onClick={() => joinGroupCall(chatId, me, false, busy)}>Аудио</Button>
      <Button variant="text" onClick={() => joinGroupCall(chatId, me, true, busy)}>Видео</Button>
    </div>
  );
}

function Tile({ name, stream, mine, showVideo }: { name: string; stream: MediaStream; mine?: boolean; showVideo: boolean }) {
  const ref = useRef<HTMLVideoElement>(null); const user = useUser(name);
  useEffect(() => { const v = ref.current; if (v) { v.srcObject = stream; void v.play().catch(() => {}); } }, [stream]);
  return (
    <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-2xl bg-white/10">
      <MemberAvatar username={name} size={72} />
      {/* video проигрывает и звук собеседника, поэтому остаётся в DOM даже без картинки */}
      <video ref={ref} autoPlay playsInline muted={mine} className={`absolute inset-0 h-full w-full object-cover ${showVideo && stream.getVideoTracks().length ? "" : "opacity-0"} ${mine ? "-scale-x-100" : ""}`} />
      <span className="absolute bottom-1 left-1 rounded-md bg-black/50 px-2 text-sm">{mine ? "Вы" : user.name}</span>
    </div>
  );
}

export function GroupCallHost({ username }: { username: string }) {
  const call = useCall();
  useEffect(() => { if (!call.chatId) return; setRecordingActive(true); return () => setRecordingActive(false); }, [call.chatId]);
  useEffect(() => () => groupCall.leave(), [username]); // выход из аккаунта завершает звонок
  if (!call.chatId || !call.local) return null;
  const count = call.peers.length + 1;
  const btn = "rounded-full px-4 py-3 text-sm font-semibold";
  return (
    <Portal>
      <div className="fixed inset-0 z-[85] flex flex-col bg-[#111114] p-2 text-white">
        <div className={`grid min-h-0 flex-1 auto-rows-fr gap-2 ${count > 2 ? "grid-cols-2" : "grid-cols-1"}`}>
          <Tile name={username} stream={call.local} mine showVideo={call.cameraOn} />
          {call.peers.map((p) => <Tile key={p.name} name={p.name} stream={p.stream} showVideo />)}
        </div>
        <div className="flex justify-center gap-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-4">
          <button className={`${btn} bg-white/15`} onClick={groupCall.toggleMute}>{call.muted ? "Вкл. микрофон" : "Выкл. микрофон"}</button>
          {call.local.getVideoTracks().length > 0 && <button className={`${btn} bg-white/15`} onClick={groupCall.toggleCamera}>{call.cameraOn ? "Выкл. камеру" : "Вкл. камеру"}</button>}
          <button className={`${btn} bg-danger`} onClick={groupCall.leave}>Выйти</button>
        </div>
      </div>
    </Portal>
  );
}
