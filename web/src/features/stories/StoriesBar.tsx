"use client";
import { useState } from "react";
import { avatarUrl } from "@/lib/cloudinary";
import { useStories, type StoryGroup } from "@/lib/stories";
import { Icon } from "@/components/ui/Icon";
import { StoryViewer } from "./StoryViewer";
import { StoryCreateDialog } from "./StoryCreateDialog";

function Ring({ g, onClick }: { g: StoryGroup; onClick: () => void }) {
  return (
    <button onClick={onClick} className="tap flex w-[68px] shrink-0 flex-col items-center gap-1">
      <span className="rounded-full p-[2.5px]" style={{ background: g.allSeen ? "rgb(var(--on-surface) / .25)" : "conic-gradient(rgb(var(--primary)), #ff7a59, rgb(var(--primary)))" }}>
        <span className="block rounded-full border-2 border-bg bg-surface">
          <Avatar url={g.avatarUrl} name={g.name} size={54} />
        </span>
      </span>
      <span className="w-full truncate text-center text-[11px] text-fg/80">{g.isMe ? "Вы" : g.name}</span>
    </button>
  );
}
function Avatar({ url, name, size }: { url: string | null; name: string; size: number }) {
  return (
    <span className="flex items-center justify-center overflow-hidden rounded-full bg-primary/20 font-bold text-primary" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={avatarUrl(url, size * 2) ?? ""} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : (name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Лента историй над постами: «Ваша история» + круги подписок (градиент — есть непросмотренные) */
export function StoriesBar({ me, name, avatar, following }: { me: string; name: string; avatar: string | null; following: Set<string> }) {
  const groups = useStories(me, following);
  const [viewer, setViewer] = useState<number | null>(null);
  const [create, setCreate] = useState(false);
  const mine = groups.find((g) => g.isMe);
  const others = groups.filter((g) => !g.isMe);
  if (!me) return null;

  return (
    <>
      <div className="flex gap-3 overflow-x-auto px-4 pb-1 pt-1 [scrollbar-width:none]">
        {mine ? <Ring g={mine} onClick={() => setViewer(groups.indexOf(mine))} /> : (
          <button onClick={() => setCreate(true)} className="tap flex w-[68px] shrink-0 flex-col items-center gap-1" aria-label="Добавить историю">
            <span className="relative rounded-full p-[2.5px]" style={{ background: "rgb(var(--on-surface) / .15)" }}>
              <span className="block rounded-full border-2 border-bg bg-surface"><Avatar url={avatar} name={name} size={54} /></span>
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg bg-primary text-onprimary"><Icon name="plus" size={14} /></span>
            </span>
            <span className="text-[11px] text-fg/80">Ваша</span>
          </button>
        )}
        {mine && (
          <button onClick={() => setCreate(true)} aria-label="Добавить ещё" className="tap flex h-[63px] w-8 shrink-0 items-center justify-center self-start rounded-full bg-fg/10 text-primary"><Icon name="plus" size={16} /></button>
        )}
        {others.map((g) => <Ring key={g.author} g={g} onClick={() => setViewer(groups.indexOf(g))} />)}
      </div>
      {viewer !== null && <StoryViewer groups={groups} startGroup={viewer} me={me} onClose={() => setViewer(null)} />}
      {create && <StoryCreateDialog me={me} name={name} avatar={avatar} onDismiss={() => setCreate(false)} />}
    </>
  );
}
