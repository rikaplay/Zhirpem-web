"use client";
import { useEffect, useState } from "react";
import { onValue, ref, set } from "firebase/database";
import { rtdb } from "./firebase";

/** «печатает…»: RTDB chats/{chatId}/typing/{user} = true/false */
export const setTyping = (chatId: string, me: string, v: boolean) => { if (rtdb) void set(ref(rtdb, `chats/${chatId}/typing/${me}`), v).catch(() => {}); };
export function usePeerTyping(chatId: string, peer: string): boolean {
  const [t, setT] = useState(false);
  useEffect(() => {
    if (!rtdb || !peer) return;
    return onValue(ref(rtdb, `chats/${chatId}/typing/${peer}`), (s) => setT(s.val() === true));
  }, [chatId, peer]);
  return t;
}
