"use client";
import { useState } from "react";
import { REACTION_EMOJIS, groupReactions, setPostReaction } from "@/lib/postReactions";
import { toast } from "@/lib/toast";
import { vibrate } from "@/lib/prefs";

/** Реакции на пост: чипы с счётчиками (тап — моя реакция вкл/выкл) + кнопка выбора эмодзи */
export function ReactionBar({ postId, me, initial }: { postId: string; me: string; initial: Record<string, string> }) {
  const [rx, setRx] = useState<Record<string, string>>(initial);
  const [open, setOpen] = useState(false);
  const mine = rx[me];
  const groups = groupReactions(rx);

  const pick = async (emoji: string) => {
    if (!me || !postId) return;
    vibrate(12); setOpen(false);
    const prev = rx; const off = mine === emoji;
    setRx((r) => { const n = { ...r }; if (off) delete n[me]; else n[me] = emoji; return n; });
    try { await setPostReaction(postId, me, off ? null : emoji); } catch { setRx(prev); toast("Не удалось поставить реакцию"); }
  };

  return (
    <div className="relative mt-2 flex flex-wrap items-center gap-1.5">
      {groups.map(([e, users]) => (
        <button key={e} onClick={() => pick(e)} aria-label={`Реакция ${e}`}
          className="tap flex h-7 items-center gap-1 rounded-full px-2 text-[13px]"
          style={{ background: mine === e ? "rgb(var(--primary) / .25)" : "rgb(var(--on-surface) / .08)", border: mine === e ? "1px solid rgb(var(--primary))" : "1px solid transparent" }}>
          <span>{e}</span><span className="font-medium">{users.length}</span>
        </button>
      ))}
      {me && <button onClick={() => setOpen((v) => !v)} aria-label="Добавить реакцию" className="tap flex h-7 w-7 items-center justify-center rounded-full bg-fg/[.08] text-[15px]">{open ? "✕" : "☺"}</button>}
      {open && (<>
        <div className="fixed inset-0 z-[60]" onPointerDown={() => setOpen(false)} />
        <div className="absolute bottom-9 left-0 z-[61] flex max-w-[min(92vw,340px)] flex-wrap gap-1 rounded-2xl bg-surface p-2 shadow-2xl animate-pop" onPointerDown={(e) => e.stopPropagation()}>
          {REACTION_EMOJIS.map((e) => (
            <button key={e} onClick={() => pick(e)} className="flex h-10 w-10 items-center justify-center rounded-xl text-2xl hover:bg-fg/10" style={{ background: mine === e ? "rgb(var(--primary) / .25)" : undefined }}>{e}</button>
          ))}
        </div>
      </>)}
    </div>
  );
}
