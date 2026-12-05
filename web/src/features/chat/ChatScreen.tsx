"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, limitToLast, onSnapshot, orderBy, query, setDoc, updateDoc, writeBatch, deleteDoc, deleteField } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { avatarUrl } from "@/lib/cloudinary";
import { peerOf, sendMediaMessage, sendTextMessage } from "@/lib/chatRepo";
import { calculateWeeklyStatus, censorText, containsProhibitedContent, getWarningStatus, processViolation, warningText } from "@/lib/rules";
import { usePresenceText } from "@/lib/presence";
import { usePeerTyping } from "@/lib/typing";
import { playSound } from "@/lib/sound";
import { toast } from "@/lib/toast";
import { toChat, toMessage, type Chat, type Message, type MediaType } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { Button, Spinner } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { PresenceDot } from "@/components/ui/PresenceDot";
import { DateHeader, MessageBubble } from "./MessageBubble";
import { ChatInputBar } from "./ChatInputBar";
import { ChatProfileOverlay, ChatSettingsDialog, ForwardMessageDialog, MessageContextMenu, PostViewDialog } from "./ChatDialogs";
import { feedImage } from "@/lib/cloudinary";
import { FallingLeaves } from "@/components/FallingLeaves";
import { useRecorder, type RecResult } from "./useRecorder";
import { VideoRecordOverlay } from "./RecordUi";
import { renderChatMedia } from "./MediaBubbles";

export interface ChatScreenProps {
  chatId: string; me: string; myName: string; onBack: () => void; onOpenProfile: (u: string) => void;
  onOpenShort?: (id: string) => void;
  /** Подключаются в 6.2 / 6.3: голосовые и кружки; звонки */
  renderMedia?: (m: Message) => React.ReactNode; renderInputExtra?: (ctx: { canSend: () => boolean; peerRestricts: () => boolean }) => { extra?: React.ReactNode; emptyAction?: React.ReactNode };
  onStartCall?: (type: "AUDIO" | "VIDEO") => void; callActive?: boolean;
}

export function ChatScreen(p: ChatScreenProps) {
  const { chatId, me } = p;
  const peer = peerOf(chatId, me);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chat, setChat] = useState<Chat | null>(null);
  const [limit, setLimit] = useState(10);
  const [reply, setReply] = useState<Message | null>(null);
  const [menuFor, setMenuFor] = useState<Message | null>(null);
  const [forwardFor, setForwardFor] = useState<Message | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [callType, setCallType] = useState(false);
  const [postView, setPostView] = useState<string | null>(null);
  const [editFor, setEditFor] = useState<Message | null>(null); const [editText, setEditText] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [peerName, setPeerName] = useState(peer || "Чат"); const [peerAvatar, setPeerAvatar] = useState<string | null>(null);
  const [peerOnlyVerified, setPeerOnlyVerified] = useState(false); const [meVerified, setMeVerified] = useState(false);
  const [banner, setBanner] = useState<string | null>(null); const [bannerDismissed, setBannerDismissed] = useState(false);
  const [restr, setRestr] = useState({ newChats: false, access: false });
  const sendReceipts = useRef(true);
  const [searchOpen, setSearchOpen] = useState(false); const [searchQ, setSearchQ] = useState(""); const [searchIdx, setSearchIdx] = useState(0);
  const [forwardNames, setForwardNames] = useState<Record<string, string>>({});
  const typing = usePeerTyping(chatId, peer); const presence = usePresenceText(peer);
  const scroller = useRef<HTMLDivElement>(null); const seen = useRef<Set<string>>(new Set()); const first = useRef(true); const nearBottom = useRef(true);

  // собеседник и я
  useEffect(() => {
    if (peer) getDoc(doc(db, "users", peer)).then((d) => { setPeerName(d.data()?.name ?? peer); setPeerAvatar(d.data()?.avatarUrl ?? null); setPeerOnlyVerified(!!d.data()?.isOnlyVerifiedMessages); }).catch(() => {});
    getDoc(doc(db, "users", me)).then((d) => setMeVerified(!!(d.data()?.blueBadge || d.data()?.yellowBadge))).catch(() => {});
  }, [peer, me]);
  // предупреждения за нарушения → плашка и ограничения
  useEffect(() => onSnapshot(doc(db, "users", me), (s) => {
    const d = s.data() ?? {}; sendReceipts.current = d.readReceipts !== false; const st = calculateWeeklyStatus(d.warningsCount ?? 0, d.warningsWeekStart ?? Date.now(), d.bannedUntil ?? null);
    setRestr({ newChats: st.isRestrictedNewChats, access: st.isAccessRestricted });
    if (st.count > 0) setBanner(warningText(st.count)); else setBanner(null);
  }), [me]);
  // на каком я экране (нужно для уведомлений)
  useEffect(() => { void updateDoc(doc(db, "users", me), { currentScreen: `ChatScreen_${peer}` }).catch(() => {}); return () => { void updateDoc(doc(db, "users", me), { currentScreen: "" }).catch(() => {}); }; }, [me, peer]);
  // документ чата
  useEffect(() => onSnapshot(doc(db, "chats", chatId), (s) => s.exists() && setChat(toChat(s.id, s.data())), () => {}), [chatId]);
  // сообщения (последние N)
  useEffect(() => onSnapshot(query(collection(db, "chats", chatId, "messages"), orderBy("timestamp"), limitToLast(limit)), (s) => {
    const now = Date.now();
    const list = s.docs.map((d) => toMessage(d.id, d.data())).filter((m) => !(m.expiresAt != null && m.expiresAt < now));
    if (!first.current) { const fresh = list.filter((m) => m.senderId !== me && !seen.current.has(m.id)); if (fresh.length) playSound("msg_receive"); }
    list.forEach((m) => seen.current.add(m.id)); first.current = false; setMessages(list);
  }), [chatId, limit, me]);
  useEffect(() => { first.current = true; seen.current = new Set(); setLimit(10); }, [chatId]);
  // прочитано
  useEffect(() => {
    const unread = messages.filter((m) => m.senderId !== me && !m.isRead);
    if (!unread.length || !sendReceipts.current) return;
    const b = writeBatch(db); unread.forEach((m) => b.update(doc(db, "chats", chatId, "messages", m.id), { isRead: true })); void b.commit().catch(() => {});
  }, [messages, me, chatId]);
  // имена тех, от кого переслали
  useEffect(() => { messages.forEach((m) => { const f = m.forwardedFrom; if (f && !forwardNames[f]) getDoc(doc(db, "users", f)).then((d) => setForwardNames((n) => ({ ...n, [f]: d.data()?.name ?? f }))).catch(() => {}); }); }, [messages]); // eslint-disable-line

  // прокрутка: вниз при открытии и при новом сообщении (если я внизу или оно моё)
  const lastId = messages[messages.length - 1]?.id; const lastMine = messages[messages.length - 1]?.senderId === me;
  const initial = useRef(true);
  useEffect(() => { const el = scroller.current; if (!el || !lastId) return; if (initial.current || nearBottom.current || lastMine) { el.scrollTo({ top: el.scrollHeight, behavior: initial.current ? "auto" : "smooth" }); initial.current = false; } }, [lastId, lastMine]);
  useEffect(() => { initial.current = true; }, [chatId]);

  const searchMatches = useMemo(() => (searchQ.trim().length >= 2 ? messages.filter((m) => m.text.toLowerCase().includes(searchQ.trim().toLowerCase())).map((m) => m.id) : []), [messages, searchQ]);
  useEffect(() => setSearchIdx(Math.max(0, searchMatches.length - 1)), [searchQ]); // eslint-disable-line
  const currentMatch = searchMatches[searchIdx];
  useEffect(() => { if (currentMatch) document.getElementById(`msg-${currentMatch}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [currentMatch]);

  const canSend = useCallback((): boolean => {
    if (restr.access) { toast("Вам ограничен доступ в Жирпем из-за нарушений правил сообщества."); return false; }
    if (restr.newChats && messages.length === 0) { toast("Вам ограничена возможность писать людям, с которыми вы еще не общались (2 предупреждения за неделю)"); return false; }
    return true;
  }, [restr, messages.length]);
  const peerRestricts = useCallback((): boolean => { if (peerOnlyVerified && !meVerified) { toast("Пользователь ограничил получение сообщений"); return true; } return false; }, [peerOnlyVerified, meVerified]);

  const sendText = (raw: string): boolean => {
    const text = raw.trim(); if (!text || !canSend() || peerRestricts()) return false;
    let final = text;
    if (containsProhibitedContent(text)) { final = censorText(text); void processViolation(me, chatId, text).then((r) => { setBanner(r.text); setBannerDismissed(false); }); }
    const replyRef = reply; setReply(null);
    void sendTextMessage(chatId, me, final, { reply: replyRef ? { id: replyRef.id, text: replyRef.text || "Медиафайл" } : null, expiresAt: chat && chat.disappearingDuration > 0 ? Date.now() + chat.disappearingDuration : null });
    playSound("msg_send");
    return true;
  };
  const sendMedia = async (file: File) => {
    if (!canSend() || peerRestricts()) return;
    setSending(true);
    setProgress(0);
    try { await sendMediaMessage({ chatId, senderId: me, file, kind: file.type.startsWith("video") ? "video_square" : "image", onProgress: setProgress }); playSound("msg_send"); }
    catch (e: any) { toast(e?.message || "Не удалось отправить файл"); }
    setSending(false);
  };
  const sendRecorded = async (r: RecResult) => {
    setSending(true); setProgress(0);
    try { await sendMediaMessage({ chatId, senderId: me, file: r.blob, kind: r.kind, durationMs: r.durationMs, audioPeaks: r.peaks, onProgress: setProgress }); playSound("msg_send"); }
    catch (e: any) { toast(e?.message || "Не удалось отправить сообщение"); }
    setSending(false);
  };
  const recorder = useRecorder({ canStart: () => canSend() && !peerRestricts(), onFinished: sendRecorded });

  const report = async (m: Message) => {
    const now = Date.now(); const id = `rep_${m.senderId}_${now}`;
    await setDoc(doc(db, "moderation_reports", id), { id, userId: m.senderId, chatId, triggerMessage: m.text || "Медиафайл", timestamp: now, status: "PENDING" }).catch(() => {});
    toast("Жалоба отправлена на рассмотрение модераторам");
  };
  const forward = async (target: string, hide: boolean) => {
    const m = forwardFor; if (!m || !canSend()) return;
    const ref = doc(db, "chats", target); const mref = doc(collection(ref, "messages")); const now = Date.now();
    const b = writeBatch(db);
    b.set(mref, { senderId: me, text: m.text, timestamp: now, mediaUrl: m.mediaUrl, mediaType: m.mediaType, forwardedPostId: m.forwardedPostId, forwardedFrom: hide ? null : m.senderId, replyToId: null, replyToText: null, isRead: false });
    b.update(ref, { lastMessage: m.mediaUrl ? "📎 Переслано: Медиафайл" : `📎 Переслано: ${m.text}`, lastMessageTimestamp: now });
    await b.commit().then(() => toast("Сообщение переслано")).catch(() => toast("Не удалось переслать"));
    setForwardFor(null);
  };
  const inputExtra = p.renderInputExtra?.({ canSend, peerRestricts });

  const mediaView = (m: Message) => p.renderMedia?.(m) ?? renderChatMedia(m, m.senderId === me);
  const wallpaper = chat?.wallpaperUrl;

  return (
    <div className="relative flex h-full flex-col bg-bg">
      {wallpaper && <div className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-60" style={{ backgroundImage: `url(${feedImage(wallpaper, 1000)})` }} />}
      <FallingLeaves />
      {/* Шапка */}
      <header className="relative z-10 flex shrink-0 items-center gap-1 bg-bg/90 px-1 pt-[env(safe-area-inset-top)] backdrop-blur" style={{ height: "calc(60px + env(safe-area-inset-top))" }}>
        <button onClick={() => (searchOpen ? (setSearchOpen(false), setSearchQ("")) : p.onBack())} aria-label="Назад" className="tap p-3"><Icon name="back" size={24} /></button>
        {searchOpen ? (
          <div className="flex flex-1 items-center rounded-[20px] bg-fg/[.07] px-3.5 py-2 animate-fade-in">
            <Icon name="search" size={18} className="text-fg/50" />
            <input autoFocus value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Поиск по сообщениям" className="mx-2 min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
            {searchQ.trim().length >= 2 && <span className="text-xs text-fg/60">{searchMatches.length === 0 ? "Не найдено" : `${searchIdx + 1} из ${searchMatches.length}`}</span>}
            {searchQ && <button className="ml-1.5" onClick={() => setSearchQ("")} aria-label="Очистить"><Icon name="close" size={18} /></button>}
          </div>
        ) : (
          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setProfileOpen(true)}>
            <span className="relative h-9 w-9 shrink-0">
              <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-primary/10 text-sm font-bold text-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {peerAvatar ? <img src={avatarUrl(peerAvatar, 80) ?? ""} alt="" className="h-full w-full object-cover" /> : peerName.slice(0, 1).toUpperCase()}
              </span>
              <PresenceDot username={peer} className="absolute -bottom-0.5 -right-0.5 scale-75" />
            </span>
            <span className="min-w-0"><span className="block truncate font-bold">{peerName}</span>
              {typing ? <span className="block text-xs text-primary">печатает...</span> : presence.text ? <span className="block text-xs" style={{ color: presence.online ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .5)" }}>{presence.text}</span> : null}</span>
          </button>
        )}
        {searchOpen ? (<>
          <button className="tap p-2" aria-label="Выше" onClick={() => searchMatches.length && setSearchIdx((searchIdx - 1 + searchMatches.length) % searchMatches.length)}><Icon name="back" size={22} className="rotate-90" /></button>
          <button className="tap p-2" aria-label="Ниже" onClick={() => searchMatches.length && setSearchIdx((searchIdx + 1) % searchMatches.length)}><Icon name="back" size={22} className="-rotate-90" /></button>
        </>) : (<>
          {p.onStartCall && <button className="tap p-3" aria-label="Позвонить" disabled={p.callActive} onClick={() => setCallType(true)}><Icon name="phone" size={22} /></button>}
          <button className="tap p-3" aria-label="Поиск по сообщениям" onClick={() => setSearchOpen(true)}><Icon name="search" size={22} /></button>
        </>)}
      </header>

      {banner && !bannerDismissed && (
        <div className="relative z-10 mx-3 my-1.5 rounded-2xl bg-[#D32F2F] p-3 text-white shadow-lg animate-slide-up">
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-bold"><Icon name="flag" size={20} className="text-yellow-300" />Нарушение правил сообщества Жирпем</span>
            <button onClick={() => setBannerDismissed(true)} aria-label="Закрыть"><Icon name="close" size={18} /></button></div>
          <p className="mt-1.5 text-xs" style={{ opacity: 0.95 }}>{banner}</p>
        </div>
      )}

      {/* Сообщения */}
      <div ref={scroller} className="relative z-[1] min-h-0 flex-1 overflow-y-auto px-4 py-4" onScroll={(e) => { const t = e.currentTarget; nearBottom.current = t.scrollHeight - t.scrollTop - t.clientHeight < 120; }}
        style={{ filter: menuFor || profileOpen ? "blur(8px)" : undefined, transition: "filter .25s" }}>
        <div className="flex flex-col gap-2">
          {messages.length >= limit && <div className="flex justify-center"><Button variant="text" onClick={() => setLimit((l) => l + 10)}>Загрузить предыдущие сообщения</Button></div>}
          {messages.map((m, i) => {
            const prev = messages[i - 1]; const newDay = !prev || new Date(prev.timestamp).toDateString() !== new Date(m.timestamp).toDateString();
            const hl = searchQ.trim().length >= 2 && searchMatches.includes(m.id);
            return (
              <div key={m.id} className="msg-in">
                {newDay && <DateHeader ts={m.timestamp} />}
                <div className="rounded-[14px]" style={hl ? { background: `rgb(var(--primary) / ${m.id === currentMatch ? 0.22 : 0.08})` } : undefined}>
                  <MessageBubble m={m} me={me} chatId={chatId} theme={chat?.theme ?? "DEFAULT"} forwardedName={m.forwardedFrom ? forwardNames[m.forwardedFrom] : undefined} renderMedia={mediaView}
                    onLongPress={setMenuFor} onReply={setReply}
                    onReplyClick={(id) => document.getElementById(`msg-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" })}
                    onOpenForwarded={(id) => (id.startsWith("short:") ? (p.onOpenShort ? p.onOpenShort(id.slice(6)) : toast("Shorts откроются на этапе 8")) : setPostView(id))} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="relative z-10">
        {sending && progress > 0 && progress < 1 && <div className="h-1 bg-primary/20"><div className="h-full bg-primary transition-[width]" style={{ width: `${progress * 100}%` }} /></div>}
        <ChatInputBar recorder={recorder} chatId={chatId} me={me} reply={reply} onCancelReply={() => setReply(null)} sending={sending} onSendText={sendText} onPickMedia={sendMedia} extra={inputExtra?.extra} emptyAction={inputExtra?.emptyAction} />
      </div>

      {recorder.state !== "IDLE" && recorder.mode === "VIDEO" && <VideoRecordOverlay rec={recorder} />}
      {menuFor && (
        <MessageContextMenu m={menuFor} mine={menuFor.senderId === me} myReaction={menuFor.reactions[me]} onClose={() => setMenuFor(null)}
          onReaction={(e) => updateDoc(doc(db, "chats", chatId, "messages", menuFor.id), { [`reactions.${me}`]: menuFor.reactions[me] === e ? deleteField() : e }).catch(() => {})}
          onReply={() => setReply(menuFor)} onCopy={() => { void navigator.clipboard?.writeText(menuFor.text); toast("Скопировано"); }} onPin={() => toast("Закреплено")}
          onForward={() => setForwardFor(menuFor)} onReport={() => report(menuFor)} onSelect={() => toast("Выбрано")}
          onDelete={() => void deleteDoc(doc(db, "chats", chatId, "messages", menuFor.id))} onEdit={() => { setEditFor(menuFor); setEditText(menuFor.text); }} />
      )}
      {forwardFor && <ForwardMessageDialog me={me} onForward={forward} onDismiss={() => setForwardFor(null)} />}
      {profileOpen && <ChatProfileOverlay peer={peer} name={peerName} avatar={peerAvatar} onClose={() => setProfileOpen(false)}
        onProfile={() => { setProfileOpen(false); p.onOpenProfile(peer); }} onCall={p.onStartCall ? () => { setProfileOpen(false); setCallType(true); } : undefined} onSettings={() => { setProfileOpen(false); setSettingsOpen(true); }} />}
      {settingsOpen && <ChatSettingsDialog chatId={chatId} chat={chat} onDismiss={() => setSettingsOpen(false)} />}
      {postView && <PostViewDialog postId={postView} me={me} onClose={() => setPostView(null)} />}
      {editFor && (
        <Dialog title="Редактировать сообщение" onDismiss={() => setEditFor(null)} actions={<><Button variant="text" onClick={() => setEditFor(null)}>Отмена</Button>
          <Button variant="tonal" onClick={() => { void updateDoc(doc(db, "chats", chatId, "messages", editFor.id), { text: editText }); setEditFor(null); }}>Сохранить</Button></>}>
          <textarea value={editText} onChange={(e) => setEditText(e.target.value)} className="min-h-[90px] w-full rounded-xl border border-fg/30 bg-transparent p-3 outline-none focus:border-primary" />
        </Dialog>
      )}
      {callType && (
        <Dialog title="Тип звонка" onDismiss={() => setCallType(false)} actions={<Button variant="text" onClick={() => setCallType(false)}>Отмена</Button>}>
          <p className="text-center text-fg/70">Как вы хотите позвонить {peerName}?</p>
          <div className="flex gap-3"><Button variant="tonal" className="flex-1" onClick={() => { setCallType(false); p.onStartCall?.("AUDIO"); }}>Аудио</Button>
            <Button variant="tonal" className="flex-1" onClick={() => { setCallType(false); p.onStartCall?.("VIDEO"); }}>Видео</Button></div>
        </Dialog>
      )}
    </div>
  );
}

/** Медиа в пузыре по умолчанию: фото / GIF / видео (голосовые и кружки подключаются в 6.2) */
function defaultMedia(url: string, type: MediaType) {
  if (type === "VIDEO") return <video src={url} controls playsInline preload="metadata" className="max-h-[400px] w-full bg-black" />;
  /* eslint-disable-next-line @next/next/no-img-element */
  return <img src={type === "GIF" ? url : feedImage(url, 700) ?? url} alt="" className="max-h-[400px] w-full object-cover" loading="lazy" />;
}
export { Spinner, getWarningStatus };
