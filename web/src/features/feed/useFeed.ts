"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, startAfter, where, type DocumentSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toPost, type Post } from "@/lib/types";

const PAGE = 25;
const uniq = (l: Post[]) => { const seen = new Set<string>(); return l.filter((p) => !seen.has(p.id) && !!seen.add(p.id)); };

/** Порт FeedViewModel: общая лента по времени и «Для вас» (теги из user_interests → fallback по времени) */
export function useFeed(me: string) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [forYou, setForYou] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const last = useRef<DocumentSnapshot | null>(null); const isLast = useRef(false);
  const lastFy = useRef<DocumentSnapshot | null>(null); const isLastFy = useRef(false); const fallback = useRef(false);
  const busy = useRef(false);

  const fetchPosts = useCallback(async (refresh = false) => {
    if (busy.current || (isLast.current && !refresh)) return;
    busy.current = true;
    if (refresh) { setRefreshing(true); last.current = null; isLast.current = false; } else setLoading(true);
    try {
      const q = query(collection(db, "zhirpem_posts"), orderBy("timestamp", "desc"), ...(last.current ? [startAfter(last.current)] : []), limit(PAGE));
      const s = await getDocs(q);
      const items = s.docs.map((d) => toPost(d.id, d.data()));
      setPosts((cur) => (refresh ? items : uniq([...cur, ...items])));
      if (s.docs.length) last.current = s.docs[s.docs.length - 1];
      if (s.size < PAGE) isLast.current = true;
      setError(null);
    } catch (e: any) { setError(`Ошибка загрузки: ${e?.message ?? e}`); }
    busy.current = false; setLoading(false); setRefreshing(false);
  }, []);

  const trending = useCallback(async (recommended: Post[], refresh: boolean) => {
    try {
      const q = query(collection(db, "zhirpem_posts"), orderBy("timestamp", "desc"), ...(lastFy.current ? [startAfter(lastFy.current)] : []), limit(PAGE));
      const s = await getDocs(q);
      const fb = s.docs.map((d) => toPost(d.id, d.data()));
      if (s.docs.length) lastFy.current = s.docs[s.docs.length - 1];
      const combined = uniq([...recommended, ...fb]);
      setForYou((cur) => (refresh ? combined : uniq([...cur, ...combined])));
      if (s.size < PAGE) isLastFy.current = true;
    } catch { setForYou((cur) => (refresh ? recommended : uniq([...cur, ...recommended]))); }
  }, []);

  const fetchForYou = useCallback(async (refresh = false) => {
    if (!me) return fetchPosts(refresh);
    if (busy.current || (isLastFy.current && !refresh)) return;
    busy.current = true;
    if (refresh) { setRefreshing(true); lastFy.current = null; isLastFy.current = false; fallback.current = false; } else setLoading(true);
    try {
      if (fallback.current) await trending([], refresh);
      else {
        const interests = await getDoc(doc(db, "user_interests", me));
        const scores: Record<string, number> = interests.data()?.scores ?? {};
        const top = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 10).map((e) => e[0]);
        if (!top.length) { fallback.current = true; await trending([], refresh); }
        else {
          try {
            const q = query(collection(db, "zhirpem_posts"), where("tags", "array-contains-any", top), ...(lastFy.current ? [startAfter(lastFy.current)] : []), limit(PAGE));
            const s = await getDocs(q);
            const rec = s.docs.map((d) => toPost(d.id, d.data()));
            if (s.docs.length) lastFy.current = s.docs[s.docs.length - 1];
            if (s.size < PAGE) { fallback.current = true; lastFy.current = null; await trending(rec, refresh); }
            else setForYou((cur) => (refresh ? rec : uniq([...cur, ...rec])));
          } catch { fallback.current = true; await trending([], refresh); }
        }
      }
    } catch { fallback.current = true; await trending([], refresh); }
    busy.current = false; setLoading(false); setRefreshing(false);
  }, [me, fetchPosts, trending]);

  useEffect(() => { void fetchPosts(true); }, [fetchPosts]);
  return { posts, forYou, loading, refreshing, error, fetchPosts, fetchForYou };
}
