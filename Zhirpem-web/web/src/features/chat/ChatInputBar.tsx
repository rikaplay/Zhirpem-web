"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { setTyping } from "@/lib/typing";
import type { Message } from "@/lib/types";
import type { Recorder } from "./useRecorder";
import { RecordButton, RecordingStrip } from "./RecordUi";

export interface ChatInputProps {
  chatId: string; me: string; reply: Message | null; onCancelReply: () => void; sending: boolean;
  onSendText: (text: string) => boolean | void; onPickMedia: (file: File) => void; extra?: React.ReactNode;
  /** Когда поле пустое, справа вместо «Отправить» показывается это (микрофон / кружок) */
  emptyAction?: React.ReactNode; disabled?: boolean; recorder?: Recorder;
}

export function ReplyPanel({ m, onCancel }: { m: Message; onCancel: () => void }) {
  return (
    <div className="flex items-center gap-3 bg-surface px-4 py-2 animate-slide-up">
      <Icon name="reply" size={20} className="text-primary" />
      <div className="min-w-0 flex-1"><div className="text-xs font-bold text-primary">Ответ на сообщение</div><div className="truncate text-sm text-fg/60">{m.text || "Медиафайл"}</div></div>
      <button onClick={onCancel} aria-label="Отмена"><Icon name="close" size={16} /></button>
    </div>
  );
}

/** Порт ChatInputBar: поле ввода, вложения (камера / фото или видео / GIF), «печатает…» */
export function ChatInputBar(p: ChatInputProps) {
  const [text, setText] = useState(""); const [menu, setMenu] = useState(false);
  const idle = useRef<ReturnType<typeof setTimeout>>(); const ta = useRef<HTMLTextAreaElement>(null);
  const cam = useRef<HTMLInputElement>(null), media = useRef<HTMLInputElement>(null), gif = useRef<HTMLInputElement>(null);
  useEffect(() => () => { clearTimeout(idle.current); setTyping(p.chatId, p.me, false); }, []); // eslint-disable-line
  useEffect(() => { if (p.reply) ta.current?.focus(); }, [p.reply]);
  useEffect(() => { const t = ta.current; if (t) { t.style.height = "auto"; t.style.height = Math.min(120, t.scrollHeight) + "px"; } }, [text]);

  const change = (v: string) => {
    setText(v); setTyping(p.chatId, p.me, v.length > 0);
    clearTimeout(idle.current); idle.current = setTimeout(() => setTyping(p.chatId, p.me, false), 3000);
  };
  const send = () => { const t = text.trim(); if (!t) return; if (p.onSendText(t) !== false) { setText(""); setTyping(p.chatId, p.me, false); } };
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (f) p.onPickMedia(f); e.target.value = ""; };
  const hasText = text.trim().length > 0;
  const recording = !!p.recorder && p.recorder.state !== "IDLE";

  return (
    <div className="border-t border-fg/5 bg-bg pb-[env(safe-area-inset-bottom)]">
      {p.reply && <ReplyPanel m={p.reply} onCancel={p.onCancelReply} />}
      {p.extra}
      <input ref={cam} type="file" accept="image/*,video/*" capture="environment" hidden onChange={pick} />
      <input ref={media} type="file" accept="image/*,video/*" hidden onChange={pick} />
      <input ref={gif} type="file" accept="image/gif" hidden onChange={pick} />
      <div className="flex items-end gap-2 px-3 py-2">
        {!recording && <div className="relative">
          <button onClick={() => setMenu(true)} aria-label="Прикрепить" disabled={p.sending || p.disabled} className="tap flex h-11 w-11 items-center justify-center rounded-full text-primary disabled:opacity-40">
            {p.sending ? <Spinner className="h-5 w-5" /> : <Icon name="attach" size={24} />}
          </button>
          {menu && (<>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
            <div className="absolute bottom-full left-0 z-50 mb-2 w-52 overflow-hidden rounded-xl bg-surface py-1 shadow-2xl animate-pop">
              {[["camera", "Камера", cam], ["gallery", "Фото или Видео", media], ["play", "GIF-анимация", gif]].map(([icon, label, r]) => (
                <button key={label as string} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-fg/10" onClick={() => { setMenu(false); (r as React.RefObject<HTMLInputElement>).current?.click(); }}>
                  <Icon name={icon as string} size={20} className="text-primary" />{label as string}
                </button>
              ))}
            </div>
          </>)}
        </div>}
        {recording ? <RecordingStrip rec={p.recorder!} /> : <textarea ref={ta} rows={1} value={text} onChange={(e) => change(e.target.value)} disabled={p.disabled}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) { e.preventDefault(); send(); } }}
          placeholder="Сообщение" className="max-h-[120px] min-h-[44px] flex-1 resize-none rounded-[22px] bg-fg/[.07] px-4 py-[11px] text-base outline-none" />}
        {(hasText && !recording) || (!p.emptyAction && !p.recorder) ? (
          <button onClick={send} disabled={!hasText || p.disabled} aria-label="Отправить" className="tap flex h-11 w-11 items-center justify-center rounded-full bg-primary text-onprimary disabled:opacity-40"><Icon name="send" size={22} /></button>
        ) : p.recorder ? <RecordButton rec={p.recorder} /> : p.emptyAction}
      </div>
    </div>
  );
}
