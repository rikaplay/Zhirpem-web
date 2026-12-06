"use client";
import { Icon } from "@/components/ui/Icon";
import type { PollData } from "@/lib/types";

/** Порт PollView: прогресс-полоски, голосовать можно один раз */
export function PollView({ poll, me, onVote }: { poll: PollData; me: string; onVote: (index: number) => void }) {
  const lists: string[][] = Object.values(poll.votes) as string[][];
  const total = new Set(lists.flat()).size;
  const voted = lists.some((v) => v.includes(me));
  return (
    <div className="my-2 rounded-2xl bg-fg/[.06] p-4">
      <div className="text-base font-bold">{poll.question}</div>
      <div className="mt-3">
        {poll.options.map((opt, i) => {
          const votes = poll.votes[String(i)] ?? [];
          const pct = total > 0 ? votes.length / total : 0;
          const mine = votes.includes(me);
          return (
            <button key={i} disabled={voted} onClick={() => onVote(i)}
              className="relative my-1 block h-12 w-full overflow-hidden rounded-xl bg-fg/10 text-left">
              <span className="absolute inset-y-0 left-0 transition-[width] duration-500"
                style={{ width: `${voted ? pct * 100 : 0}%`, background: `rgb(var(--primary) / ${mine ? 0.4 : 0.15})` }} />
              <span className="relative flex h-full items-center justify-between px-3">
                <span className="flex items-center gap-2 text-sm" style={{ fontWeight: mine ? 700 : 400 }}>
                  {mine && <Icon name="check" size={16} className="text-primary" />}{opt}
                </span>
                {voted && <span className="text-[13px] font-bold text-primary">{Math.trunc(pct * 100)}%</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 text-xs text-fg/50">{total} голосов</div>
    </div>
  );
}

/** Порт CreatePollView: вопрос, до 10 вариантов, чекбокс «Несколько вариантов ответа» */
export function CreatePoll({ poll, onChange, onClose }: { poll: PollData; onChange: (p: PollData) => void; onClose: () => void }) {
  const opts = poll.options.length ? poll.options : ["", ""];
  const set = (o: string[]) => onChange({ ...poll, options: o });
  return (
    <div className="m-4 rounded-2xl border border-fg/10 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-primary">Создание опроса</span>
        <button onClick={onClose} aria-label="Удалить опрос" className="text-fg/50"><Icon name="close" size={20} /></button>
      </div>
      <input value={poll.question} onChange={(e) => onChange({ ...poll, question: e.target.value })} placeholder="Вопрос"
        className="mt-3 w-full border-b border-fg/30 bg-transparent px-1 py-3 text-base outline-none focus:border-primary" />
      {opts.map((o, i) => (
        <input key={i} value={o} placeholder={`Вариант ${i + 1}`}
          onChange={(e) => set(opts.map((x, k) => (k === i ? e.target.value : x)))}
          className="my-1 mt-2 w-full rounded-xl bg-fg/10 px-4 py-3 outline-none" />
      ))}
      {opts.length < 10 && (
        <button onClick={() => set([...opts, ""])} className="my-2 w-full rounded-xl border border-fg/20 p-3.5 text-left text-[15px] text-fg/60">Добавить вариант...</button>
      )}
      <label className="mt-2 flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={poll.multipleChoice} onChange={(e) => onChange({ ...poll, multipleChoice: e.target.checked })} className="h-5 w-5 accent-[rgb(var(--primary))]" />
        <span className="text-[15px]">Несколько вариантов ответа</span>
      </label>
    </div>
  );
}
