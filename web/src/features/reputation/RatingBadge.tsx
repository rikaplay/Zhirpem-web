"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { POINTS_PER_LEVEL } from "@/lib/reputation";

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lerp = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return `rgb(${x.map((c, i) => Math.round(c + (y[i] - c) * t)).join(",")})`; };

/** Порт GoldenLaurelBranch: ветвь из 4 листьев (только при уровне +10) */
function Laurel({ left }: { left: boolean }) {
  const id = left ? "lg-l" : "lg-r"; const w = 11, h = 18;
  const stem = left ? `M${w * 0.85} ${h * 0.95} C${w * 0.15} ${h * 0.75} ${w * 0.15} ${h * 0.25} ${w * 0.85} ${h * 0.05}` : `M${w * 0.15} ${h * 0.95} C${w * 0.85} ${h * 0.75} ${w * 0.85} ${h * 0.25} ${w * 0.15} ${h * 0.05}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFF176" /><stop offset=".33" stopColor="#FFD700" /><stop offset=".66" stopColor="#FFA000" /><stop offset="1" stopColor="#FFD700" /></linearGradient></defs>
      <path d={stem} fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinecap="round" />
      {[0.2, 0.45, 0.7, 0.9].map((p) => <ellipse key={p} cx={left ? w * (0.25 + 0.35 * (1 - p)) : w * (0.75 - 0.35 * (1 - p))} cy={h * p} rx="3.5" ry="2" fill={`url(#${id})`} />)}
    </svg>
  );
}

const RULES: [string, string][] = [["🌞 +100", "за первый вход в день"], ["📝 +50", "за новый пост"], ["💬 +25", "за комментарий"], ["👍 +10", "за поставленный лайк"], ["❤️ +5", "вам и автору, если лайкнули ваш пост"], ["⚠️ -75 / -200 / -1000", "за 1, 2, 3 предупреждение"]];

/** Порт UserRatingBadge: плашка −10…+10 с градиентом красный → серый → зелёный; +10 — золотая рамка и венки, −10 — 💩; нажатие открывает объяснение */
export function RatingBadge({ reputation, reputationPoints, noDialog }: { reputation: number; reputationPoints?: number; noDialog?: boolean }) {
  const score = Math.max(-10, Math.min(10, reputation)); const points = reputationPoints ?? score * POINTS_PER_LEVEL;
  const [open, setOpen] = useState(false);
  const [s, e] = score < 0 ? [lerp("#FF3B30", "#546E7A", (score + 10) / 10), lerp("#C0392B", "#37474F", (score + 10) / 10)] : [lerp("#546E7A", "#34C759", score / 10), lerp("#37474F", "#1B5E20", score / 10)];
  const inLevel = points - score * POINTS_PER_LEVEL; const frac = Math.max(0, Math.min(1, inLevel / POINTS_PER_LEVEL));
  return (<>
    <button onClick={(ev) => { ev.stopPropagation(); if (!noDialog) setOpen(true); }} className="inline-flex h-[26px] items-center rounded-[14px] px-0.5 py-0.5"
      style={score === 10 ? { border: "1.5px solid #FFD700", background: "rgb(255 215 0 / .15)", paddingInline: 5 } : undefined}>
      {score === 10 && <><Laurel left /><span className="w-[3px]" /></>}
      <span className="flex items-center rounded-[10px] px-2 py-0.5 text-xs font-extrabold tracking-tight text-white" style={{ background: `linear-gradient(135deg, ${s}, ${e})` }}>
        {score === -10 && <span className="mr-[3px] text-xs">💩</span>}{score > 0 ? `+${score}` : score}
      </span>
      {score === 10 && <><span className="w-[3px]" /><Laurel left={false} /></>}
    </button>
    {open && (
      <Dialog title="Рейтинг и репутация" onDismiss={() => setOpen(false)} actions={<Button variant="tonal" onClick={() => setOpen(false)}>Понятно</Button>}>
        <div className="flex flex-col items-center py-1">
          <RatingBadge reputation={score} noDialog />
          <div className="mt-3 text-xl font-extrabold">Уровень {score}</div>
          <div className="text-sm text-fg/60">{points} очков репутации</div>
          <div className="mt-4 w-full rounded-2xl bg-fg/[.07] p-4">
            <div className="flex justify-between text-[13px]"><span className="font-semibold">Прогресс уровня</span><b>{Math.max(0, inLevel)} / 1000</b></div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-fg/10"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${frac * 100}%`, background: score >= 0 ? "#34C759" : "rgb(var(--error))" }} /></div>
            <div className="mt-1.5 text-[11px] text-fg/60">{score < 10 ? `Еще ${1000 - Math.max(0, inLevel)} очков до следующего уровня` : "Максимальный уровень достигнут!"}</div>
          </div>
          <div className="mt-4 w-full"><div className="text-sm font-bold">Как получить репутацию:</div>
            <div className="mt-2 space-y-1.5">{RULES.map(([t, d]) => <div key={t} className="flex text-xs"><span className="w-[130px] shrink-0 font-bold text-primary">{t}</span><span className="text-fg/80">{d}</span></div>)}</div></div>
        </div>
      </Dialog>
    )}
  </>);
}

/** Порт ReputationProgressBanner: «Вы на пути к новому уровню», смахивается вбок или крестиком */
export function ReputationProgressBanner({ reputationPoints, reputationLevel, onDismiss }: { reputationPoints: number; reputationLevel: number; onDismiss: () => void }) {
  const level = Math.max(-10, Math.min(10, reputationLevel)); const rising = reputationPoints >= 0;
  const inLevel = reputationPoints - level * POINTS_PER_LEVEL;
  const frac = level >= 10 ? 1 : level <= -10 ? 0 : Math.max(0, Math.min(1, inLevel / POINTS_PER_LEVEL));
  const need = 1000 - Math.max(0, inLevel);
  const title = level >= 10 ? "👑 Максимальный уровень репутации!" : level <= -10 ? "💩 Минимальный уровень репутации!" : rising ? "🚀 Вы на пути к новому уровню!" : "⚠️ Вы на пути к понижению уровня!";
  const desc = level >= 10 ? "Вы достигли вершины репутации (уровень 10)! 🎉" : level <= -10 ? "Минимальный уровень -10 💩" : rising ? `Еще ${need} очков до уровня ${level + 1}!` : `Осталось ${inLevel} очков до снижения до уровня ${level - 1}`;
  const color = level >= 10 ? "#FFD700" : rising ? "#34C759" : "rgb(var(--error))";
  const [dx, setDx] = useState(0); const [start, setStart] = useState<number | null>(null); const [gone, setGone] = useState(false);
  return (
    <div className="rounded-[20px] bg-fg/[.08] p-4" style={{ border: `1px solid color-mix(in srgb, ${color} 40%, transparent)`, transform: `translateX(${gone ? (dx < 0 ? -400 : 400) : dx}px)`, opacity: gone ? 0 : 1, transition: start === null ? "transform .25s, opacity .25s" : "none", touchAction: "pan-y" }}
      onPointerDown={(e) => setStart(e.clientX)} onPointerMove={(e) => start !== null && setDx(e.clientX - start)}
      onPointerUp={() => { setStart(null); if (Math.abs(dx) > 100) { setGone(true); setTimeout(onDismiss, 250); } else setDx(0); }} onPointerCancel={() => { setStart(null); setDx(0); }}>
      <div className="flex items-center justify-between"><span className="text-[15px] font-bold">{title}</span>
        <button aria-label="Смахнуть" className="text-fg/60" onClick={() => { setGone(true); setTimeout(onDismiss, 250); }} onPointerDown={(e) => e.stopPropagation()}><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 1l12 12M13 1 1 13" /></svg></button></div>
      <p className="mt-1.5 text-[13px] text-fg/70">{desc}</p>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${color} 20%, transparent)` }}><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${frac * 100}%`, background: color }} /></div>
      <div className="mt-1 flex justify-between text-[11px] font-semibold"><span style={{ color }}>{reputationPoints} очков</span><span className="text-fg/50">{Math.trunc(frac * 100)}%</span></div>
    </div>
  );
}
