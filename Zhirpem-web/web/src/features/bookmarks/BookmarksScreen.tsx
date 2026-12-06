"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toPost, type Post } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Button";
import { PostCard } from "@/features/feed/PostCard";
import { usePostCardProps } from "@/features/feed/PostActions";

export function BookmarksScreen({ me, onBack }: { me: string; onBack: () => void }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const card = usePostCardProps();
  useEffect(() => {
    if (!me) return;
    return onSnapshot(query(collection(db, "zhirpem_posts"), where("bookmarkedBy", "array-contains", me)), (s) => {
      setPosts(s.docs.map((d) => toPost(d.id, d.data())).sort((a, b) => (b.timestamp?.toMillis() ?? 0) - (a.timestamp?.toMillis() ?? 0)));
      setLoading(false);
    }, () => setLoading(false));
  }, [me]);
  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="flex h-14 shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
        <h1 className="text-xl font-bold">Закладки 🔖</h1>
      </header>
      <div className="flex-1 overflow-y-auto">
        {loading ? <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>
          : posts.length === 0 ? <div className="flex h-full flex-col items-center justify-center text-fg/60"><div className="text-5xl">🔖</div><p className="mt-3">У вас пока нет закладок</p></div>
          : <div className="flex flex-col gap-4 p-4 pb-16">{posts.map((p) => <div key={p.id} className="post-in"><PostCard post={p} me={me} {...card} /></div>)}</div>}
      </div>
    </div>
  );
}
