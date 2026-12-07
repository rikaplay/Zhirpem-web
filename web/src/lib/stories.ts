"use client";
import { useEffect, useMemo, useState } from "react";
import { Timestamp, arrayUnion, collection, deleteDoc, doc, addDoc, limit, orderBy, query, updateDoc, where } from "firebase/firestore";
import { db } from "./firebase";
import { onQueryShared } from "./sharedSnap";
import { uploadToCloudinary } from "./upload";

export const STORY_TTL_MS = 24 * 3600_000;
export interface Story {
  id: string; author: string; authorName: string; authorAvatarUrl: string | null;
  mediaUrl: string; mediaType: "IMAGE" | "VIDEO"; caption: string; timestamp: number; expiresAt: number; viewers: string[];
}
export interface StoryGroup { author: string; name: string; avatarUrl: string | null; stories: Story[]; allSeen: boolean; isMe: boolean }

const toStory = (id: string, d: Record<string, any>): Story => ({
  id, author: d.author ?? "", authorName: d.authorName ?? d.author ?? "", authorAvatarUrl: d.authorAvatarUrl ?? null,
  mediaUrl: d.mediaUrl ?? "", mediaType: d.mediaType === "VIDEO" ? "VIDEO" : "IMAGE", caption: d.caption ?? "",
  timestamp: d.timestamp ?? 0, expiresAt: d.expiresAt ?? 0, viewers: Array.isArray(d.viewers) ? d.viewers : [],
});

/** Активные истории (общий listener на все экраны). Группы: «моя» первой, затем с непросмотренными, затем просмотренные.
 *  Показываем себя и тех, на кого подписан (following — множество ников в нижнем регистре). */
export function useStories(me: string, following: Set<string>): StoryGroup[] {
  const [all, setAll] = useState<Story[]>([]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!me) return;
    const q = query(collection(db, "stories"), where("expiresAt", ">", Date.now()), orderBy("expiresAt"), limit(200));
    return onQueryShared("stories", q, (s) => setAll(s.docs.map((d) => toStory(d.id, d.data()))));
  }, [me]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);

  return useMemo(() => {
    const meL = me.toLowerCase(); const by = new Map<string, Story[]>();
    for (const s of all) {
      const a = s.author.toLowerCase();
      if (s.expiresAt <= now || (a !== meL && !following.has(a))) continue;
      (by.get(a) ?? by.set(a, []).get(a)!).push(s);
    }
    const groups: StoryGroup[] = [...by.entries()].map(([a, list]) => {
      list.sort((x, y) => x.timestamp - y.timestamp);
      const last = list[list.length - 1];
      return { author: last.author, name: last.authorName, avatarUrl: last.authorAvatarUrl, stories: list, isMe: a === meL, allSeen: a === meL || list.every((s) => s.viewers.includes(me)) };
    });
    const rank = (g: StoryGroup) => (g.isMe ? 0 : g.allSeen ? 2 : 1);
    return groups.sort((a, b) => rank(a) - rank(b) || b.stories[b.stories.length - 1].timestamp - a.stories[a.stories.length - 1].timestamp);
  }, [all, now, me, following]);
}

export const MAX_STORY_BYTES = { IMAGE: 15 * 1024 * 1024, VIDEO: 60 * 1024 * 1024 };
export const MAX_VIDEO_SEC = 30;

export async function publishStory(me: string, name: string, avatarUrl: string | null, file: File, caption: string, onProgress?: (p: number) => void) {
  const type = file.type.startsWith("video/") ? "VIDEO" : "IMAGE";
  const mediaUrl = await uploadToCloudinary(file, type, onProgress);
  const now = Date.now(); const expiresAt = now + STORY_TTL_MS;
  await addDoc(collection(db, "stories"), {
    author: me, authorName: name, authorAvatarUrl: avatarUrl ?? null, mediaUrl, mediaType: type,
    caption: caption.trim().slice(0, 200), timestamp: now, expiresAt, viewers: [],
    deleteAt: Timestamp.fromMillis(expiresAt + STORY_TTL_MS), // для необязательной политики TTL в Firestore
  });
}
export const markStoryViewed = (id: string, me: string) => updateDoc(doc(db, "stories", id), { viewers: arrayUnion(me) }).catch(() => {});
export const deleteStory = (id: string) => deleteDoc(doc(db, "stories", id));
