"use client";
/* eslint-disable @next/next/no-img-element */
import { avatarUrl } from "@/lib/cloudinary";
import { useUser } from "@/lib/groups";

export function MemberAvatar({ username, size, className = "" }: { username: string; size: number; className?: string }) {
  const u = useUser(username);
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface font-bold text-primary ${className}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {u.avatarUrl ? <img src={avatarUrl(u.avatarUrl, 120) ?? ""} alt="" className="h-full w-full object-cover" /> : u.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

// Позиции кружков (left/top в долях свободного места) и их размер для 1..4 участников
const LAYOUT = [
  { k: 1, at: [[0.5, 0.5]] }, { k: 0.64, at: [[0, 0], [1, 1]] },
  { k: 0.54, at: [[0.5, 0], [0, 1], [1, 1]] }, { k: 0.5, at: [[0, 0], [1, 0], [0, 1], [1, 1]] },
];

/** Своя аватарка группы, а если её нет: кружки первых участников (не больше четырёх) */
export function GroupAvatar({ url, participants, size }: { url: string | null; participants: string[]; size: number }) {
  if (url) return <img src={avatarUrl(url, size * 2) ?? ""} alt="Аватар группы" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  const members = participants.slice(0, 4);
  const layout = LAYOUT[Math.max(0, members.length - 1)];
  const d = size * layout.k;
  return (
    <span className="relative block shrink-0" style={{ width: size, height: size }}>
      {members.map((m, i) => (
        <span key={m} className="absolute" style={{ left: (size - d) * layout.at[i][0], top: (size - d) * layout.at[i][1] }}>
          <MemberAvatar username={m} size={d} className="border border-bg" />
        </span>
      ))}
    </span>
  );
}
