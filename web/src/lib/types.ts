import type { Timestamp } from "firebase/firestore";

export interface UserDoc {
  name?: string; username?: string; password?: string; backupCode?: string;
  is2faEnabled?: boolean; totpSecret?: string; blueBadge?: boolean; yellowBadge?: boolean;
  avatarUrl?: string; bannerUrl?: string; isOnline?: boolean;
  reputation?: number; reputationPoints?: number; status?: string; nameColor?: string;
  privacyLastSeen?: string; isOnlyVerifiedMessages?: boolean; notificationSetting?: string;
}

export type MediaType = "IMAGE" | "GIF" | "VIDEO" | "NONE" | "AUDIO";

export interface PollData {
  question: string; options: string[]; anonymous: boolean; multipleChoice: boolean;
  votes: Record<string, string[]>; // индекс варианта → список ников
}

/** Порт data class Post (MediaScreen.kt) */
export interface Post {
  id: string; author: string; date: string; handle: string; isMedia: boolean;
  imageUrl?: string | null; mediaUrl: string; mediaType: MediaType;
  authorAvatarUrl?: string | null; blueBadge: boolean; yellowBadge: boolean;
  likes: number; commentsCount: number; text: string; time: string; views: number;
  likedBy: string[]; bookmarkedBy: string[]; repostedBy: string[];
  timestamp?: Timestamp | null; isAuthorBanned: boolean; authorNameColor?: string | null;
  communityId?: string | null; poll?: PollData | null; authorStatus?: string | null; tags: string[];
  mediaUrls: string[]; mediaTypes: string[]; awarded: boolean; awardedBy?: string | null;
  audioPeaks: number[]; audioTitle: string; audioDurationMs: number;
}

export interface Comment {
  id: string; author: string; authorUsername: string; text: string; timestamp?: Timestamp | null;
  postId: string; likesCount: number; likedBy: string[]; replyToCommentId?: string | null; replyToUsername?: string | null;
}

/** doc.data() → Post с теми же значениями по умолчанию, что у Kotlin data class */
export function toPost(id: string, d: Record<string, any>): Post {
  return {
    id, author: d.author ?? "", date: d.date ?? "", handle: d.handle ?? "",
    isMedia: !!d.isMedia, imageUrl: d.imageUrl ?? null, mediaUrl: d.mediaUrl ?? "",
    mediaType: (d.mediaType as MediaType) ?? "NONE", authorAvatarUrl: d.authorAvatarUrl ?? null,
    blueBadge: !!d.blueBadge, yellowBadge: !!d.yellowBadge, likes: d.likes ?? 0, commentsCount: d.commentsCount ?? 0,
    text: d.text ?? "", time: d.time ?? "", views: d.views ?? 0,
    likedBy: d.likedBy ?? [], bookmarkedBy: d.bookmarkedBy ?? [], repostedBy: d.repostedBy ?? [],
    timestamp: d.timestamp ?? null, isAuthorBanned: !!d.isAuthorBanned, authorNameColor: d.authorNameColor ?? null,
    communityId: d.communityId ?? null,
    poll: d.poll ? { question: d.poll.question ?? "", options: d.poll.options ?? [], anonymous: d.poll.anonymous ?? true,
      multipleChoice: !!d.poll.multipleChoice, votes: d.poll.votes ?? {} } : null,
    authorStatus: d.authorStatus ?? null, tags: d.tags ?? [], mediaUrls: d.mediaUrls ?? [], mediaTypes: d.mediaTypes ?? [],
    awarded: !!d.awarded, awardedBy: d.awardedBy ?? null,
    audioPeaks: (d.audioPeaks ?? []).map(Number), audioTitle: d.audioTitle ?? "", audioDurationMs: d.audioDurationMs ?? 0,
  };
}
export function toComment(id: string, d: Record<string, any>): Comment {
  return {
    id, author: d.author ?? "", authorUsername: d.authorUsername ?? "", text: d.text ?? "", timestamp: d.timestamp ?? null,
    postId: d.postId ?? "", likesCount: d.likesCount ?? 0, likedBy: d.likedBy ?? [],
    replyToCommentId: d.replyToCommentId ?? null, replyToUsername: d.replyToUsername ?? null,
  };
}

export interface PostBoard {
  id: string; name: string; description: string; ownerUsername: string; coverUrl?: string | null;
  postIds: string[]; timestamp?: Timestamp | null; isPrivate: boolean;
}
export interface Community { id: string; name: string; description: string; creatorId: string; bannerColor: string; avatarUrl: string; members: string[] }

export const toBoard = (id: string, d: Record<string, any>): PostBoard => ({
  id, name: d.name ?? "", description: d.description ?? "", ownerUsername: d.ownerUsername ?? "", coverUrl: d.coverUrl ?? null,
  postIds: d.postIds ?? [], timestamp: d.timestamp ?? null, isPrivate: !!d.isPrivate,
});
export const toCommunity = (id: string, d: Record<string, any>): Community => ({
  id, name: d.name ?? "", description: d.description ?? "", creatorId: d.creatorId ?? "", bannerColor: d.bannerColor ?? "#FF4CAF50",
  avatarUrl: d.avatarUrl ?? "", members: d.members ?? [],
});
/** Android-цвета хранятся как #AARRGGBB; в CSS нужен #RRGGBBAA */
export function parseAndroidColor(c?: string | null): string | undefined {
  if (!c) return undefined;
  if (/^#[0-9a-f]{8}$/i.test(c)) return `#${c.slice(3)}${c.slice(1, 3)}`;
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c : undefined;
}

export interface Chat { id: string; participants: string[]; lastMessage: string; lastMessageTimestamp: number; theme: string; wallpaperUrl: string | null; disappearingDuration: number }
export interface Message {
  id: string; senderId: string; text: string; mediaUrl: string; mediaType: MediaType; timestamp: number;
  forwardedPostId: string | null; forwardedFrom: string | null; replyToId: string | null; replyToText: string | null;
  isRead: boolean; reactions: Record<string, string>; expiresAt: number | null; kind: string; durationMs: number; audioPeaks: number[];
}
export const toChat = (id: string, d: Record<string, any>): Chat => ({
  id: d.id || id, participants: d.participants ?? [], lastMessage: d.lastMessage ?? "", lastMessageTimestamp: d.lastMessageTimestamp ?? 0,
  theme: d.theme ?? "DEFAULT", wallpaperUrl: d.wallpaperUrl ?? null, disappearingDuration: d.disappearingDuration ?? 0,
});
export const toMessage = (id: string, d: Record<string, any>): Message => ({
  id, senderId: d.senderId ?? "", text: d.text ?? "", mediaUrl: d.mediaUrl ?? "", mediaType: (d.mediaType as MediaType) ?? "NONE", timestamp: d.timestamp ?? 0,
  forwardedPostId: d.forwardedPostId ?? null, forwardedFrom: d.forwardedFrom ?? null, replyToId: d.replyToId ?? null, replyToText: d.replyToText ?? null,
  isRead: !!d.isRead, reactions: d.reactions ?? {}, expiresAt: d.expiresAt ?? null, kind: d.kind ?? "", durationMs: d.durationMs ?? 0, audioPeaks: (d.audioPeaks ?? []).map(Number),
});
