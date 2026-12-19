"use client";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toPost, type Post } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/States";
import { ShimmerPostItem } from "@/components/ui/Shimmer";
import { PostCard } from "@/features/feed/PostCard";
import { usePostCardProps } from "@/features/feed/PostActions";

/** Один пост по ссылке /p/id */
export function PostScreen({ id, me, onBack, onOpenProfile }: { id: string; me: string; onBack: () => void; onOpenProfile: (u: string) => void }) {
  const card = usePostCardProps();
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  useEffect(() => onSnapshot(doc(db, "zhirpem_posts", id), (s) => setPost(s.exists() ? toPost(s.id, s.data()) : null), () => setPost(null)), [id]);
  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="flex shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
        <h1 className="text-xl font-bold">Пост</h1>
      </header>
      <div className="flex-1 overflow-y-auto pb-32 pt-1">
        {post === undefined ? <ShimmerPostItem />
          : post === null || post.isAuthorBanned ? <EmptyState className="h-full" icon="search" title="Пост недоступен" text="Возможно, он был удалён автором" />
          : <PostCard post={post} me={me} {...card} onUserClick={(u) => onOpenProfile(u)} />}
      </div>
    </div>
  );
}
