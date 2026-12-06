"use client";
import { doc, runTransaction } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AudioPlayer } from "./AudioPlayer";
import { CommentSection } from "./CommentSection";
import { PollView } from "./Poll";
import type { PostCardProps } from "./PostCard";

/** Слоты карточки поста: опрос, аудио, комментарии. Остальные (доски, «поделиться», карточка профиля) добавятся в 4.3 */
export function makeCardSlots(me: string, onUserClick: (u: string) => void): Pick<PostCardProps, "renderPoll" | "renderAudio" | "renderComments"> {
  return {
    renderAudio: (p) => <AudioPlayer url={p.mediaUrl || p.imageUrl || ""} peaks={p.audioPeaks} title={p.audioTitle} durationHintMs={p.audioDurationMs} />,
    renderComments: (p) => <CommentSection post={p} me={me} onUserClick={onUserClick} />,
    // Опрос виден в раскрытом посте (как в Android: poll != null && isExpanded)
    renderPoll: (p, expanded) => p.poll && expanded ? (
      <PollView poll={p.poll} me={me} onVote={async (index) => {
        if (!me || !p.id) return;
        const ref = doc(db, "zhirpem_posts", p.id);
        await runTransaction(db, async (tx) => {
          const s = await tx.get(ref);
          const poll = s.data()?.poll; if (!poll) return;
          const votes: Record<string, string[]> = { ...(poll.votes ?? {}) };
          const list = [...(votes[String(index)] ?? [])];
          if (!list.includes(me)) { list.push(me); votes[String(index)] = list; tx.update(ref, { "poll.votes": votes }); }
        }).catch(() => {});
      }} />
    ) : null,
  };
}
