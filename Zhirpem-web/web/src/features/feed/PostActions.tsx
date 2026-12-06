"use client";
import { createContext, useContext, useMemo, useState } from "react";
import { useNav } from "@/features/nav/NavContext";
import type { Post } from "@/lib/types";
import { SharePostDialog } from "@/features/share/SharePostDialog";
import { AddToBoardDialog } from "@/features/boards/Boards";
import { ProfileCardDialog } from "@/features/profile/ProfileCardDialog";
import { makeCardSlots } from "./slots";
import type { PostCardProps } from "./PostCard";

export type CardProps = Omit<PostCardProps, "post" | "me">;
const Ctx = createContext<CardProps | null>(null);
/** Общие свойства карточки поста (комментарии, опросы, аудио, «Поделиться», «В доску», переходы) — для ленты, закладок, профиля, сообществ */
export const usePostCardProps = (): CardProps => { const c = useContext(Ctx); if (!c) throw new Error("PostActionsProvider missing"); return c; };

export function PostActionsProvider({ me, children }: { me: string; children: React.ReactNode }) {
  const nav = useNav();
  const [share, setShare] = useState<Post | null>(null);
  const [board, setBoard] = useState<Post | null>(null);
  const [profileCard, setProfileCard] = useState<Post | null>(null);
  const value = useMemo<CardProps>(() => ({
    ...makeCardSlots(me, nav.openProfile),
    onUserClick: nav.openProfile, onHashtagClick: nav.openHashtag, onShare: setShare, onAddToBoard: setBoard, onProfileCard: setProfileCard,
  }), [me, nav.openProfile, nav.openHashtag]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {share && <SharePostDialog post={share} me={me} onDismiss={() => setShare(null)} />}
      {profileCard && (
        <ProfileCardDialog username={profileCard.handle} fallbackName={profileCard.author} fallbackAvatarUrl={profileCard.authorAvatarUrl} fallbackStatus={profileCard.authorStatus}
          onDismiss={() => setProfileCard(null)} onOpenProfile={() => { const u = profileCard.handle.replace(/@/g, ""); setProfileCard(null); nav.openProfile(u); }} />
      )}
      {board && <AddToBoardDialog post={board} myUsername={me} onDismiss={() => setBoard(null)} />}
    </Ctx.Provider>
  );
}
