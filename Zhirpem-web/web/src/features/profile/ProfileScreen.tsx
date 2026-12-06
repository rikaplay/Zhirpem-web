"use client";
import { useEffect, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getCountFromServer, getDocs, onSnapshot, orderBy, query, limit as qLimit, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl as av } from "@/lib/cloudinary";
import { notifyFollowed } from "@/lib/notify";
import { openOrCreateChat } from "@/lib/chat";
import { onAvatarChanged } from "@/lib/avatarSync";
import { uploadToCloudinary } from "@/lib/upload";
import { usePresenceText } from "@/lib/presence";
import { parseAndroidColor, toBoard, toPost, type Post, type PostBoard } from "@/lib/types";
import { toast } from "@/lib/toast";
import { usePref } from "@/lib/prefs";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { VerifiedBadge } from "@/components/ui/Badges";
import { ShimmerPostItem } from "@/components/ui/Shimmer";
import { PostCard } from "@/features/feed/PostCard";
import { usePostCardProps } from "@/features/feed/PostActions";
import { BoardCard, BoardDetailDialog, CreateBoardCard, CreateEditBoardDialog, DeleteBoardDialog } from "@/features/boards/Boards";
import { CommunityAvatar } from "@/features/communities/CommunitiesScreen";
import { RatingBadge, ReputationProgressBanner } from "@/features/reputation/RatingBadge";
import { ColorPicker } from "./ColorPicker";
import { FramedAvatar } from "@/features/shop/AvatarFrame";
import { ShopBannerArt } from "@/features/shop/ShopBannerArt";
import { FollowListDialog } from "./FollowListDialog";

interface P {
  name: string; avatarUrl: string | null; blueBadge: boolean; yellowBadge: boolean; bannerColor: string; bio: string;
  reputation: number; reputationPoints: number; equippedFrame: string | null; equippedBanner: string | null;
  joinedCommunityId: string | null; joinedCommunityAvatar: string | null; status: string; bannerUrl: string | null; hideFollows: boolean;
}
const EMPTY: P = { name: "Загрузка...", avatarUrl: null, blueBadge: false, yellowBadge: false, bannerColor: "#808080", bio: "", reputation: 0, reputationPoints: 0,
  equippedFrame: null, equippedBanner: null, joinedCommunityId: null, joinedCommunityAvatar: null, status: "", bannerUrl: null, hideFollows: false };

export interface ProfileProps {
  username: string; me: string; onBack: () => void;
  onOpenChat: (chatId: string) => void; onOpenProfile: (u: string) => void; onOpenCommunity?: (id: string) => void;
}

export function ProfileScreen({ username, me, onBack, onOpenChat, onOpenProfile, onOpenCommunity }: ProfileProps) {
  const isMe = me === username;
  const card = usePostCardProps();
  const [low] = usePref("low_perf_mode");
  const [p, setP] = useState<P>(EMPTY);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reposts, setReposts] = useState<Post[]>([]);
  const [postsLimit, setPostsLimit] = useState(10);
  const [repostsLimit, setRepostsLimit] = useState(10);
  const [hasMorePosts, setHasMorePosts] = useState(true);
  const [hasMoreReposts, setHasMoreReposts] = useState(true);
  const [total, setTotal] = useState(0);
  const [boards, setBoards] = useState<PostBoard[]>([]);
  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followingCount, setFollowingCount] = useState(0);
  const [followersCount, setFollowersCount] = useState(0);
  const [followList, setFollowList] = useState<null | "followers" | "following">(null);
  const [menu, setMenu] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [editStatus, setEditStatus] = useState(false); const [tmpStatus, setTmpStatus] = useState("");
  const [editBio, setEditBio] = useState(false); const [tmpBio, setTmpBio] = useState("");
  const [colorDlg, setColorDlg] = useState(false); const [tmpColor, setTmpColor] = useState("#808080");
  const [boardOpen, setBoardOpen] = useState<PostBoard | null>(null);
  const [boardCreate, setBoardCreate] = useState(false);
  const [boardEdit, setBoardEdit] = useState<PostBoard | null>(null);
  const [boardDel, setBoardDel] = useState<PostBoard | null>(null);
  const bannerInput = useRef<HTMLInputElement>(null); const avatarInput = useRef<HTMLInputElement>(null);
  const sentinel = useRef<HTMLDivElement>(null); const scroller = useRef<HTMLDivElement>(null);
  const presence = usePresenceText(username);

  // Профиль, подписки, доски
  useEffect(() => {
    const offs: (() => void)[] = [];
    offs.push(onSnapshot(doc(db, "users", username), (s) => {
      if (!s.exists()) { setP((x) => ({ ...x, name: "Пользователь не найден" })); return; }
      const d = s.data();
      const pts = d.reputationPoints ?? (d.reputation ?? 0) * 1000;
      setP({
        name: d.name ?? "Без имени", avatarUrl: d.avatarUrl ?? null, blueBadge: !!d.blueBadge, yellowBadge: !!d.yellowBadge,
        bannerColor: d.bannerColor ?? "#808080", bio: d.bio ?? "", joinedCommunityId: d.joinedCommunityId ?? null,
        joinedCommunityAvatar: d.joinedCommunityAvatar ?? null, status: d.status ?? "", bannerUrl: d.bannerUrl ?? null, hideFollows: !!d.hideFollows,
        reputationPoints: pts, reputation: Math.max(-10, Math.min(10, d.reputation ?? Math.trunc(pts / 1000))),
        equippedFrame: d.equippedFrame || null, equippedBanner: d.equippedBanner || null,
      });
    }, () => {}));
    if (me && !isMe) offs.push(onSnapshot(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", username)), (s) => setIsFollowing(!s.empty), () => {}));
    offs.push(onSnapshot(query(collection(db, "post_folders"), where("ownerUsername", "==", username)),
      (s) => setBoards(s.docs.map((d) => toBoard(d.id, d.data())).filter((b) => !b.isPrivate || isMe)), () => {}));
    offs.push(onSnapshot(query(collection(db, "follows"), where("follower", "==", username)), (s) => setFollowingCount(s.size), () => {}));
    offs.push(onSnapshot(query(collection(db, "follows"), where("following", "==", username)), (s) => setFollowersCount(s.size), () => {}));
    return () => offs.forEach((o) => o());
  }, [username, me, isMe]);

  // Записи и репосты (лимит растёт при прокрутке)
  useEffect(() => onSnapshot(query(collection(db, "zhirpem_posts"), where("handle", "==", `@${username}`), orderBy("timestamp", "desc"), qLimit(postsLimit)),
    (s) => { setPosts(s.docs.map((d) => toPost(d.id, d.data()))); setHasMorePosts(s.size >= postsLimit); }, (e) => console.error(e)), [username, postsLimit]);
  useEffect(() => onSnapshot(query(collection(db, "zhirpem_posts"), where("repostedBy", "array-contains", username), orderBy("timestamp", "desc"), qLimit(repostsLimit)),
    (s) => { setReposts(s.docs.map((d) => toPost(d.id, d.data()))); setHasMoreReposts(s.size >= repostsLimit); setLoading(false); }, () => setLoading(false)), [username, repostsLimit]);
  useEffect(() => { getCountFromServer(query(collection(db, "zhirpem_posts"), where("handle", "==", `@${username}`))).then((c) => setTotal(c.data().count)).catch(() => {}); }, [username, posts.length]);

  const hasMore = tab === 0 ? hasMorePosts : tab === 2 ? hasMoreReposts : false;
  useEffect(() => {
    const el = sentinel.current; if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { if (tab === 0 && hasMorePosts) setPostsLimit((l) => l + 10); else if (tab === 2 && hasMoreReposts) setRepostsLimit((l) => l + 10); } }, { root: scroller.current, rootMargin: "300px" });
    io.observe(el); return () => io.disconnect();
  }, [tab, hasMorePosts, hasMoreReposts, loading]);

  const follow = async () => {
    await addDoc(collection(db, "follows"), { follower: me, following: username, timestamp: serverTimestamp() });
    notifyFollowed(me, username);
  };
  const unfollow = async () => { const s = await getDocs(query(collection(db, "follows"), where("follower", "==", me), where("following", "==", username))); s.forEach((d) => void deleteDoc(d.ref)); };
  const upload = async (file: File | undefined, kind: "avatar" | "banner") => {
    if (!file) return; setUploading(true);
    try {
      const url = await uploadToCloudinary(file, "IMAGE");
      await updateDoc(doc(db, "users", username), kind === "avatar" ? { avatarUrl: url } : { bannerUrl: url });
      if (kind === "avatar") void onAvatarChanged(username, url);
    } catch (e: any) { toast(e?.message || "Не удалось загрузить файл"); }
    setUploading(false);
  };

  const parsed = parseAndroidColor(p.bannerColor) ?? "rgb(var(--primary) / .3)";
  const list = tab === 0 ? posts : reposts;
  const hidden = p.hideFollows && !isMe;
  const showFollows = (t: "followers" | "following") => (hidden ? toast(t === "followers" ? "Пользователь скрыл список подписчиков" : "Пользователь скрыл список подписок") : setFollowList(t));

  return (
    <div className="flex h-full flex-col bg-bg">
      {followList && <FollowListDialog username={username} type={followList} onUserClick={onOpenProfile} onDismiss={() => setFollowList(null)} />}
      {boardOpen && <BoardDetailDialog board={boardOpen} myUsername={me} cardProps={card} onDismiss={() => setBoardOpen(null)} />}
      {boardCreate && <CreateEditBoardDialog myUsername={me} onDismiss={() => setBoardCreate(false)} />}
      {boardEdit && <CreateEditBoardDialog myUsername={me} boardToEdit={boardEdit} onDismiss={() => setBoardEdit(null)} />}
      {boardDel && <DeleteBoardDialog board={boardDel} onDismiss={() => setBoardDel(null)} />}
      {editStatus && (
        <Dialog title="Обновить статус" onDismiss={() => setEditStatus(false)}
          actions={<><Button variant="text" onClick={() => setEditStatus(false)}>Отмена</Button>
            <Button variant="tonal" onClick={() => { void updateDoc(doc(db, "users", username), { status: tmpStatus }); localStorage.setItem("my_status", tmpStatus); setEditStatus(false); }}>Сохранить</Button></>}>
          <input autoFocus value={tmpStatus} onChange={(e) => setTmpStatus(e.target.value)} placeholder="Ваш статус с эмодзи..." className="w-full rounded-xl border border-fg/30 bg-transparent px-4 py-3 outline-none focus:border-primary" />
        </Dialog>
      )}
      {colorDlg && (
        <Dialog title="Настройка баннера" onDismiss={() => setColorDlg(false)}
          actions={<><Button variant="text" onClick={() => setColorDlg(false)}>Отмена</Button>
            <Button variant="tonal" onClick={() => { void updateDoc(doc(db, "users", username), { bannerColor: tmpColor }); setColorDlg(false); }}>Применить</Button></>}>
          <ColorPicker initial={p.bannerColor} onChange={setTmpColor} />
        </Dialog>
      )}
      <input ref={bannerInput} type="file" accept="image/*" hidden onChange={(e) => { void upload(e.target.files?.[0], "banner"); e.target.value = ""; }} />
      <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => { void upload(e.target.files?.[0], "avatar"); e.target.value = ""; }} />

      {/* Верхняя панель */}
      <header className="flex shrink-0 items-center gap-1 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
        <div className="min-w-0 flex-1"><div className="truncate text-lg font-bold">{p.name}</div><div className="text-[13px] text-fg/50">{total} записей</div></div>
        {(isMe || isFollowing) && (
          <div className="relative">
            <button onClick={() => setMenu(true)} aria-label="Меню" className="tap rounded-full p-3 text-primary"><Icon name="more" size={24} /></button>
            {menu && (<>
              <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-full z-50 w-56 overflow-hidden rounded-xl bg-surface py-2 shadow-2xl animate-pop">
                {isMe ? (<>
                  <MI icon="edit" text="Цвет баннера" onClick={() => { setMenu(false); setTmpColor(p.bannerColor); setColorDlg(true); }} />
                  <MI icon="upload" text="Загрузить баннер" onClick={() => { setMenu(false); bannerInput.current?.click(); }} />
                  {p.bannerUrl && <MI icon="trash" text="Удалить баннер" onClick={() => { setMenu(false); void updateDoc(doc(db, "users", username), { bannerUrl: null }); }} />}
                  <MI icon="edit" text="Изменить аватар" onClick={() => { setMenu(false); avatarInput.current?.click(); }} />
                </>) : <MI icon="close" text="Перестать читать" danger onClick={() => { setMenu(false); void unfollow(); }} />}
              </div>
            </>)}
          </div>
        )}
      </header>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto pb-24">
        {/* Баннер + аватар */}
        <div className="relative px-4 py-2">
          <div className="h-[170px] overflow-hidden rounded-[28px]" style={{ background: parsed }}>
            {p.equippedBanner ? <div className="relative h-full w-full"><ShopBannerArt bannerId={p.equippedBanner} /></div>
              /* eslint-disable-next-line @next/next/no-img-element */
              : p.bannerUrl && <img src={p.bannerUrl} alt="" className="h-full w-full object-cover" />}
          </div>
          <div className="absolute bottom-0 left-9 h-[110px] w-[110px] translate-y-[55px]">
            <div className="h-full w-full rounded-full border-4 border-bg bg-bg">
              <FramedAvatar size={102} src={p.avatarUrl} fallback={p.name} frameId={p.equippedFrame} bannerColor={parseAndroidColor(p.bannerColor) ?? "#808080"} />
            </div>
            {p.joinedCommunityId && (
              <button className="absolute -right-1 top-1 h-8 w-8 rounded-full bg-bg p-0.5" onClick={() => onOpenCommunity?.(p.joinedCommunityId!)}><CommunityAvatar url={p.joinedCommunityAvatar} size={28} /></button>
            )}
            {isMe && (
              <button aria-label="Изменить" onClick={() => avatarInput.current?.click()} className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"><Icon name="edit" size={16} /></button>
            )}
            {uploading && <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50"><Spinner className="h-8 w-8" /></div>}
          </div>
        </div>
        <div className="h-[60px]" />

        <div className="px-6 py-3">
          <div className="flex items-center justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <h2 className="truncate text-[26px] font-extrabold">{p.name}</h2><VerifiedBadge blue={p.blueBadge} yellow={p.yellowBadge} />
            </div>
            {me && !isMe && (
              <div className="ml-2 flex shrink-0 items-center">
                <Button className="!h-10 !w-auto !rounded-[20px] !bg-fg/20 !px-4 !text-fg mr-1.5" onClick={async () => { try { onOpenChat(await openOrCreateChat(me, username)); } catch { toast("Ошибка сети"); } }}>Написать</Button>
                {!isFollowing && <Button className="!h-10 !w-auto !rounded-[20px] !px-4" onClick={follow}>Читать</Button>}
              </div>
            )}
          </div>
          <div className="mt-0.5 text-fg/60">@{username}</div>
          <div className="mt-1.5 flex items-center gap-1 text-sm text-fg/70">Рейтинг: <RatingBadge reputation={p.reputation} reputationPoints={p.reputationPoints} /></div>
          {presence.text && <div className="py-1 text-xs" style={{ color: presence.online ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .5)" }}>{presence.text}</div>}
          {(p.status || isMe) && (
            <button disabled={!isMe} className="block py-1 text-left text-[15px]" style={{ color: p.status ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .5)" }}
              onClick={() => { setTmpStatus(p.status); setEditStatus(true); }}>{p.status || "Установить статус..."}</button>
          )}

          {!bannerDismissed && <div className="mt-3"><ReputationProgressBanner reputationPoints={p.reputationPoints} reputationLevel={p.reputation} onDismiss={() => setBannerDismissed(true)} /></div>}

          <div className={cn("mt-5 rounded-2xl bg-fg/[.06] p-4", !low && "animate-fade-in")}>
            {editBio ? (<>
              <textarea autoFocus value={tmpBio} onChange={(e) => setTmpBio(e.target.value)} placeholder="О себе" className="min-h-[90px] w-full rounded-xl border border-fg/30 bg-transparent p-3 outline-none focus:border-primary" />
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="text" onClick={() => setEditBio(false)}>Отмена</Button>
                <Button variant="text" onClick={() => { void updateDoc(doc(db, "users", username), { bio: tmpBio }); setEditBio(false); }}>Сохранить</Button>
              </div>
            </>) : (
              <p className="whitespace-pre-wrap text-[15px]" style={{ color: p.bio ? undefined : "rgb(var(--on-surface) / .5)", cursor: isMe ? "pointer" : undefined }}
                onClick={() => { if (isMe) { setTmpBio(p.bio); setEditBio(true); } }}>
                {p.bio || "Добавьте описание профиля, чтобы о вас узнали больше ✨"}
              </p>
            )}
          </div>

          <div className="mt-6 flex items-center justify-around rounded-[20px] bg-fg/[.07] py-4">
            <button className="flex flex-col items-center" onClick={() => showFollows("following")}>
              <span className="text-xl font-extrabold text-primary">{followingCount}</span><span className="text-[13px] text-fg/60">подписок</span>
            </button>
            <span className="h-[30px] w-px bg-fg/10" />
            <button className="flex flex-col items-center" onClick={() => showFollows("followers")}>
              <span className="text-xl font-extrabold text-primary">{followersCount}</span><span className="text-[13px] text-fg/60">подписчиков</span>
            </button>
          </div>
        </div>

        {/* Вкладки */}
        <div className="relative flex border-b border-fg/10">
          {["Записи", "Доски", "Репосты"].map((t, i) => (
            <button key={t} onClick={() => setTab(i)} className="flex-1 py-3 text-sm" style={{ fontWeight: tab === i ? 800 : 700, color: tab === i ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .6)" }}>{t}</button>
          ))}
          <span className="absolute bottom-0 h-0.5 bg-primary transition-all duration-300" style={{ width: "33.333%", left: `${tab * 33.333}%` }} />
        </div>

        {loading ? <div className="space-y-4 pt-4">{[0, 1, 2].map((i) => <ShimmerPostItem key={i} />)}</div>
          : tab === 1 ? (
            boards.length === 0 && !isMe ? <Empty text="У пользователя пока нет досок 📌" />
            : (<div className="space-y-3 p-4">
                {isMe && <CreateBoardCard onClick={() => setBoardCreate(true)} />}
                {boards.length === 0 ? <p className="p-6 text-center text-sm text-fg/50">Создайте вашу первую доску, чтобы упорядочить посты! ✨</p>
                  : <div className="grid grid-cols-2 gap-3">{boards.map((b) => <BoardCard key={b.id} board={b} isOwner={isMe} onClick={() => setBoardOpen(b)} onEdit={() => setBoardEdit(b)} onDelete={() => setBoardDel(b)} />)}</div>}
              </div>)
          ) : list.length === 0 ? <Empty text={tab === 0 ? "У пользователя пока нет записей 🤷‍♂️" : "У пользователя пока нет репостов 🤷‍♂️"} />
          : <div className="flex flex-col gap-4 p-4">{list.map((x) => <PostCard key={x.id} post={x} me={me} {...card} onUserClick={(u) => u !== username && onOpenProfile(u)} />)}</div>}
        <div ref={sentinel} className="flex h-8 justify-center">{hasMore && !loading && tab !== 1 && <Spinner className="h-6 w-6" />}</div>
      </div>
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <div className="flex h-[200px] items-center justify-center px-6 text-center text-fg/50">{text}</div>;
function MI({ icon, text, danger, onClick }: { icon: string; text: string; danger?: boolean; onClick: () => void }) {
  return <button className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-fg/10", danger && "text-danger")} onClick={onClick}><Icon name={icon} size={20} />{text}</button>;
}
