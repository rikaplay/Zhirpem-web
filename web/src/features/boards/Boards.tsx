"use client";
import { useEffect, useState } from "react";
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, documentId, getDocs, onSnapshot, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toBoard, toPost, type Post, type PostBoard } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { PostCard, type PostCardProps } from "@/features/feed/PostCard";

/** Обложка доски: картинка первого сохранённого фото-поста */
const postCover = (p: Post) => p.imageUrl || (p.mediaType === "IMAGE" ? p.mediaUrl : "") || null;

export function BoardCard({ board, isOwner, onClick, onEdit, onDelete }: { board: PostBoard; isOwner: boolean; onClick: () => void; onEdit: () => void; onDelete: () => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="tap relative cursor-pointer rounded-[20px] bg-fg/[.07] p-2.5" onClick={onClick}>
      <div className="relative flex h-[130px] items-center justify-center overflow-hidden rounded-2xl bg-primary/10 text-primary">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {board.coverUrl ? <img src={board.coverUrl} alt="" className="h-full w-full object-cover" /> : <Icon name="folder" size={40} />}
        {board.isPrivate && <span className="absolute right-2 top-2 rounded-full bg-black/50 p-1.5 text-white"><Icon name="lock" size={14} /></span>}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{board.name}</div>
          <div className="text-xs text-fg/50">{board.postIds.length} постов</div>
        </div>
        {isOwner && (
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button className="p-1 text-fg/60" aria-label="Меню" onClick={() => setMenu(true)}><Icon name="more" size={18} /></button>
            {menu && (<>
              <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
              <div className="absolute bottom-full right-0 z-50 w-44 overflow-hidden rounded-xl bg-surface py-1 shadow-2xl animate-pop">
                <button className="flex w-full items-center gap-3 px-4 py-3 hover:bg-fg/10" onClick={() => { setMenu(false); onEdit(); }}><Icon name="edit" size={18} />Редактировать</button>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-danger hover:bg-fg/10" onClick={() => { setMenu(false); onDelete(); }}><Icon name="trash" size={18} />Удалить</button>
              </div>
            </>)}
          </div>
        )}
      </div>
    </div>
  );
}

export function CreateBoardCard({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="tap flex h-[130px] flex-col items-center justify-center rounded-[20px] bg-primary/20">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-onprimary"><Icon name="plus" size={26} /></span>
      <span className="mt-2 text-sm font-bold">Создать доску</span>
      <span className="text-xs text-fg/60">Папка для постов</span>
    </button>
  );
}

export function CreateEditBoardDialog({ myUsername, boardToEdit, initialPostId, onSaved, onDismiss }:
  { myUsername: string; boardToEdit?: PostBoard | null; initialPostId?: string | null; onSaved?: (id: string) => void; onDismiss: () => void }) {
  const [name, setName] = useState(boardToEdit?.name ?? "");
  const [desc, setDesc] = useState(boardToEdit?.description ?? "");
  const [priv, setPriv] = useState(boardToEdit?.isPrivate ?? false);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (!boardToEdit) {
        const ref = await addDoc(collection(db, "post_folders"), {
          name: name.trim(), description: desc.trim(), ownerUsername: myUsername, coverUrl: null,
          postIds: initialPostId ? [initialPostId] : [], timestamp: serverTimestamp(), isPrivate: priv,
        });
        await updateDoc(ref, { id: ref.id });
        onSaved?.(ref.id);
      } else await updateDoc(doc(db, "post_folders", boardToEdit.id), { name: name.trim(), description: desc.trim(), isPrivate: priv });
      onDismiss();
    } catch { setSaving(false); }
  };
  return (
    <Dialog title={boardToEdit ? "Редактировать доску" : "Создать доску"} onDismiss={onDismiss}
      actions={<><Button variant="text" onClick={onDismiss}>Отмена</Button><Button variant="tonal" onClick={save} loading={saving} disabled={!name.trim()}>Сохранить</Button></>}>
      <TextField label="Название доски" value={name} onChange={(e) => setName(e.target.value)} placeholder="например: Идеи, Рецепты, Любимое" />
      <TextField label="Описание (необязательно)" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <label className="flex cursor-pointer items-center justify-between">
        <span><span className="block text-sm font-semibold">Приватная доска</span><span className="block text-xs text-fg/50">Видна только вам</span></span>
        <button role="switch" aria-checked={priv} onClick={() => setPriv(!priv)} className={cn("h-8 w-[52px] rounded-full p-1 transition-colors", priv ? "bg-primary" : "bg-fg/30")}>
          <span className="block h-6 w-6 rounded-full bg-white transition-transform" style={{ transform: priv ? "translateX(20px)" : "none" }} />
        </button>
      </label>
    </Dialog>
  );
}

/** «Сохранить в доску»: список своих досок, нажатие добавляет/убирает пост */
export function AddToBoardDialog({ post, myUsername, onDismiss }: { post: Post; myUsername: string; onDismiss: () => void }) {
  const [boards, setBoards] = useState<PostBoard[]>([]);
  const [loading, setLoading] = useState(true);
  const [create, setCreate] = useState(false);
  useEffect(() => onSnapshot(query(collection(db, "post_folders"), where("ownerUsername", "==", myUsername)),
    (s) => { setBoards(s.docs.map((d) => toBoard(d.id, d.data()))); setLoading(false); }, () => setLoading(false)), [myUsername]);
  const cover = postCover(post);
  return (<>
    {create && <CreateEditBoardDialog myUsername={myUsername} initialPostId={post.id} onDismiss={() => setCreate(false)}
      onSaved={(id) => { if (cover) void updateDoc(doc(db, "post_folders", id), { coverUrl: cover }); }} />}
    <Dialog title="Сохранить в доску" onDismiss={onDismiss}
      actions={<Button variant="text" onClick={onDismiss}>Готово</Button>}>
      <button className="-mt-12 mb-2 flex items-center gap-1 self-end text-sm text-primary" onClick={() => setCreate(true)}><Icon name="plus" size={18} />Создать</button>
      {loading ? <div className="flex h-36 items-center justify-center"><Spinner className="h-8 w-8" /></div>
        : boards.length === 0 ? (
          <div className="flex flex-col items-center py-5 text-center">
            <Icon name="folder" size={48} className="text-primary" />
            <p className="mt-3 font-semibold">У вас пока нет досок</p>
            <p className="mt-1 text-xs text-fg/60">Создайте первую доску, чтобы упорядочить посты</p>
            <Button variant="tonal" className="mt-4" onClick={() => setCreate(true)}>Создать доску</Button>
          </div>
        ) : (
          <div className="no-scrollbar flex max-h-[300px] flex-col gap-2 overflow-y-auto">
            {boards.map((b) => {
              const inBoard = b.postIds.includes(post.id);
              return (
                <button key={b.id} className={cn("tap flex items-center gap-3 rounded-xl p-3 text-left", inBoard ? "bg-primary/20" : "bg-fg/[.05]")}
                  onClick={() => {
                    const ref = doc(db, "post_folders", b.id);
                    if (inBoard) void updateDoc(ref, { postIds: arrayRemove(post.id) });
                    else { void updateDoc(ref, { postIds: arrayUnion(post.id) }); if (!b.coverUrl && cover) void updateDoc(ref, { coverUrl: cover }); }
                  }}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/10 text-primary">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {b.coverUrl ? <img src={b.coverUrl} alt="" className="h-full w-full object-cover" /> : <Icon name="folder" size={20} />}
                  </span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{b.name}</span><span className="text-xs text-fg/60">{b.postIds.length} постов</span></span>
                  {inBoard && <Icon name="check" size={20} className="text-primary" />}
                </button>
              );
            })}
          </div>
        )}
    </Dialog>
  </>);
}

/** Просмотр доски: обложка, описание, посты (посты подгружаются пачками по 10 — лимит whereIn) */
export function BoardDetailDialog({ board, myUsername, cardProps, onDismiss }: { board: PostBoard; myUsername: string; cardProps: Omit<PostCardProps, "post" | "me">; onDismiss: () => void }) {
  const [cur, setCur] = useState(board);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(false);
  useEffect(() => onSnapshot(doc(db, "post_folders", board.id), (s) => s.exists() && setCur(toBoard(s.id, s.data())), () => {}), [board.id]);
  const key = cur.postIds.join(",");
  useEffect(() => {
    let alive = true;
    if (!cur.postIds.length) { setPosts([]); setLoading(false); return; }
    setLoading(true);
    const chunks: string[][] = []; for (let i = 0; i < cur.postIds.length; i += 10) chunks.push(cur.postIds.slice(i, i + 10));
    Promise.all(chunks.map((c) => getDocs(query(collection(db, "zhirpem_posts"), where(documentId(), "in", c))).catch(() => null))).then((r) => {
      if (!alive) return;
      const map = new Map<string, Post>(); r.forEach((s) => s?.docs.forEach((d) => map.set(d.id, toPost(d.id, d.data()))));
      setPosts(cur.postIds.map((id) => map.get(id)).filter((p): p is Post => !!p).reverse()); setLoading(false);
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line
  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-bg animate-slide-in-right">
      {edit && <CreateEditBoardDialog myUsername={myUsername} boardToEdit={cur} onDismiss={() => setEdit(false)} />}
      <header className="flex items-center gap-2 bg-surface px-2 pb-2 pt-[calc(8px+env(safe-area-inset-top))]">
        <button onClick={onDismiss} aria-label="Назад" className="tap p-3"><Icon name="back" size={24} /></button>
        <div className="min-w-0 flex-1"><div className="truncate text-lg font-bold">{cur.name}</div><div className="text-xs text-fg/50">{cur.postIds.length} постов</div></div>
        {myUsername === cur.ownerUsername && <button onClick={() => setEdit(true)} aria-label="Редактировать" className="tap p-3"><Icon name="edit" size={22} /></button>}
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-10 pt-2">
        <div className="rounded-[20px] bg-fg/[.05] p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cur.coverUrl && <img src={cur.coverUrl} alt="" className="mb-3 h-40 w-full rounded-2xl object-cover" />}
          {cur.description && <p className="mb-2 text-sm">{cur.description}</p>}
          <div className="flex items-center gap-1.5 text-xs text-fg/60">{cur.isPrivate && <Icon name="lock" size={16} />}Доска пользователя @{cur.ownerUsername}</div>
        </div>
        {loading ? <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
          : posts.length === 0 ? <div className="flex h-60 flex-col items-center justify-center text-fg/50"><Icon name="folder" size={56} /><p className="mt-3">В этой доске пока нет постов 📌</p></div>
          : posts.map((p) => <PostCard key={p.id} post={p} me={myUsername} {...cardProps} />)}
      </div>
    </div>
  );
}

/** Удаление доски с подтверждением (используется в профиле) */
export function DeleteBoardDialog({ board, onDismiss }: { board: PostBoard; onDismiss: () => void }) {
  return (
    <Dialog title="Удалить доску?" onDismiss={onDismiss}
      actions={<><Button variant="text" onClick={onDismiss}>Отмена</Button>
        <Button variant="text" className="!text-danger" onClick={() => { void deleteDoc(doc(db, "post_folders", board.id)); onDismiss(); }}>Удалить</Button></>}>
      <p className="text-fg/80">Доска «{board.name}» будет удалена. Сами посты останутся.</p>
    </Dialog>
  );
}
