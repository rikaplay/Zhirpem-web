"use client";
import { useEffect, useState } from "react";
import { addDoc, arrayRemove, arrayUnion, collection, doc, getDoc, increment, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { addPoints, reducePoints } from "@/lib/reputation";
import { sendNotification } from "@/lib/notify";
import { readSession } from "@/lib/session";
import { avatarUrl } from "@/lib/cloudinary";
import { vibrate } from "@/lib/prefs";
import { toComment, type Comment, type Post } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { PresenceDot } from "@/components/ui/PresenceDot";
import { useUserAvatar } from "@/lib/useUserAvatar";

/** Порт CommentList + CommentInput: слушатель comments по postId, лайки (+10/+5), ответы, +25 за комментарий */
export function CommentSection({ post, me, onUserClick }: { post: Post; me: string; onUserClick: (u: string) => void }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    if (!post.id) return;
    return onSnapshot(query(collection(db, "comments"), where("postId", "==", post.id), orderBy("timestamp")),
      (s) => setComments(s.docs.map((d) => toComment(d.id, d.data()))), (e) => console.error("comments", e));
  }, [post.id]);

  useEffect(() => {
    if (!replyTo) return;
    const tag = `${replyTo.authorUsername} `;
    setText((t) => (t.includes(tag) ? t : tag + t.replace(/^@[a-zA-Z0-9_]+\s/, "")));
  }, [replyTo]);

  const likeComment = (c: Comment) => {
    if (!c.id || !me) return; vibrate(20);
    const ref = doc(db, "comments", c.id); const was = c.likedBy.includes(me);
    updateDoc(ref, was ? { likedBy: arrayRemove(me), likesCount: increment(-1) } : { likedBy: arrayUnion(me), likesCount: increment(1) })
      .then(() => {
        if (was) { void reducePoints(me, 10); if (c.authorUsername.trim()) void reducePoints(c.authorUsername, 5); }
        else { void addPoints(me, 10); if (c.authorUsername.trim()) void addPoints(c.authorUsername, 5); }
      }).catch(() => {});
  };

  const send = async () => {
    const t = text.trim(); if (!t || !me) return; vibrate(20);
    const s = readSession(); const name = s?.name || "Аноним";
    setText(""); const r = replyTo; setReplyTo(null);
    try {
      await addDoc(collection(db, "comments"), {
        postId: post.id, author: name, authorUsername: `@${me}`, text: t, timestamp: serverTimestamp(), likesCount: 0, likedBy: [],
        replyToCommentId: r?.id ?? null, replyToUsername: r?.authorUsername ?? null,
      });
      void updateDoc(doc(db, "zhirpem_posts", post.id), { commentsCount: increment(1) });
      void addPoints(me, 25);
      const base = { senderId: me, senderName: name, senderAvatar: localStorage.getItem("my_avatar_url") || "", type: "COMMENT", text: t, postId: post.id };
      if (r) void sendNotification({ ...base, receiverId: r.authorUsername.replace(/@/g, ""), targetText: r.text });
      else {
        const pd = await getDoc(doc(db, "zhirpem_posts", post.id));
        const receiver = pd.data()?.senderId || post.handle.replace(/@/g, "");
        if (receiver) void sendNotification({ ...base, receiverId: receiver, targetText: pd.data()?.text ?? "" });
      }
    } catch (e) { console.error("comment", e); }
  };

  return (
    <div>
      <div className="no-scrollbar flex max-h-[250px] flex-col gap-3 overflow-y-auto">
        {comments.length === 0 ? <p className="py-2 text-[13px] text-fg/40">Пока нет ответов. Станьте первым!</p> : comments.map((c) => (
          <CommentRow key={c.id} c={c} me={me} onUserClick={onUserClick} onReply={() => setReplyTo(c)} onLike={() => likeComment(c)} />
        ))}
      </div>
      <div className="pt-2">
        {replyTo && (
          <div className="mx-2 mb-1 flex items-center justify-between rounded-lg bg-primary/10 px-3 py-1.5 animate-fade-in">
            <span className="text-xs text-primary">Ответ пользователю {replyTo.author}</span>
            <button onClick={() => { setReplyTo(null); }} aria-label="Отмена"><Icon name="close" size={14} /></button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Ваш ответ..."
            className="min-w-0 flex-1 rounded-[20px] bg-fg/[.07] px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-primary" />
          <button onClick={send} aria-label="Отправить" disabled={!text.trim()}
            className="tap flex h-[46px] w-[46px] items-center justify-center rounded-full bg-primary text-onprimary disabled:opacity-40"><Icon name="plus" size={24} /></button>
        </div>
      </div>
    </div>
  );
}

function CommentRow({ c, me, onUserClick, onReply, onLike }: { c: Comment; me: string; onUserClick: (u: string) => void; onReply: () => void; onLike: () => void }) {
  const isReply = !!c.replyToCommentId;
  const liked = c.likedBy.includes(me);
  const av = useUserAvatar(c.authorUsername);
  const sz = isReply ? 28 : 36;
  return (
    <div className="flex gap-2" style={{ paddingLeft: isReply ? 24 : 0 }} onClick={onReply}>
      <div className="relative shrink-0">
        <div className="flex items-center justify-center overflow-hidden rounded-full bg-primary/20 font-bold text-primary" style={{ width: sz, height: sz, fontSize: isReply ? 10 : 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {av ? <img src={avatarUrl(av, 80) ?? ""} alt="" className="h-full w-full object-cover" /> : c.author.slice(0, 1).toUpperCase()}
        </div>
        <PresenceDot username={c.authorUsername} className="absolute -bottom-px -right-px scale-75" />
      </div>
      <div className="min-w-0 flex-1 rounded-xl bg-bg/50 px-3 py-2">
        <div className="flex items-baseline gap-1.5">
          <button className="text-[13px] font-bold" onClick={(e) => { e.stopPropagation(); onUserClick(c.authorUsername.replace(/@/g, "")); }}>{c.author}</button>
          <span className="text-xs text-fg/50">{c.authorUsername}</span>
        </div>
        {c.replyToUsername && <div className="text-[11px] text-primary">в ответ {c.replyToUsername}</div>}
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.text}</p>
      </div>
      <button className="flex w-6 flex-col items-center justify-center" aria-label="Лайк" onClick={(e) => { e.stopPropagation(); onLike(); }}
        style={{ color: liked ? "#E91E63" : "rgb(var(--on-surface) / .5)" }}>
        <Icon name="heart" bold={liked} size={18} />
        {c.likesCount > 0 && <span className="text-[11px]">{c.likesCount}</span>}
      </button>
    </div>
  );
}
