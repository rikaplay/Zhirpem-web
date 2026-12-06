"use client";
import { useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { clearSession, type Session } from "@/lib/session";
import { useMyProfile, usePresence } from "@/lib/useMyProfile";
import { addOrUpdateAccount } from "@/lib/accounts";
import { useEffect } from "react";
import { useNav, type MainTab, type Overlay } from "@/features/nav/NavContext";
import { BottomBar } from "@/features/nav/BottomBar";
import { Drawer } from "@/features/nav/Drawer";
import { Fab } from "@/features/nav/Fab";
import { AccountSwitcher } from "@/features/nav/AccountSwitcher";
import { ScreenStub } from "./ScreenStub";
import { usePref } from "@/lib/prefs";
import { FeedScreen } from "@/features/feed/FeedScreen";
import { PostActionsProvider } from "@/features/feed/PostActions";
import { BookmarksScreen } from "@/features/bookmarks/BookmarksScreen";
import { CommunitiesScreen } from "@/features/communities/CommunitiesScreen";
import { CommunityDetails } from "@/features/communities/CommunityDetails";
import { ProfileScreen } from "@/features/profile/ProfileScreen";
import { NotificationsScreen } from "@/features/notifications/NotificationsScreen";
import { CallHost } from "@/features/call/CallHost";
import { callManager, useCall } from "@/lib/call/CallManager";
import { SearchScreen } from "@/features/search/SearchScreen";
import { LeaderboardScreen } from "@/features/leaderboard/LeaderboardScreen";
import { SettingsScreen } from "@/features/settings/SettingsScreen";
import { SecurityScreen } from "@/features/settings/SecurityScreen";
import { OptimizationScreen } from "@/features/settings/OptimizationScreen";
import { EnergyScreen } from "@/features/settings/EnergyScreen";
import { NewsScreen } from "@/features/news/NewsScreen";
import { AdminScreen } from "@/features/admin/AdminScreen";
import { AdminPasswordDialog } from "@/features/admin/AdminPasswordDialog";
import { BannedScreen } from "@/features/ban/BannedScreen";
import { calculateWeeklyStatus } from "@/lib/rules";
import { ShortsHost } from "@/features/shorts/ShortsHost";
import { openShortLink } from "@/lib/shorts";
import { ShopScreen } from "@/features/shop/ShopScreen";
import { StatsScreen } from "@/features/stats/StatsScreen";
import { ChatScreen } from "@/features/chat/ChatScreen";
import { ChatsListScreen } from "@/features/chat/ChatsListScreen";
import { initDynamicRules } from "@/lib/rules";
import { syncAvatarOnce } from "@/lib/avatarSync";
import { checkDailyLogin } from "@/lib/reputation";
import { ComposePostDialog } from "@/features/compose/ComposePostDialog";

const OVERLAY_TITLES: Record<Overlay["type"], [string, number]> = {
  profile: ["Профиль", 5], settings: ["Настройки", 8], bookmarks: ["Закладки", 4], communities: ["Сообщества", 4],
  stats: ["Аналитика", 7], security: ["Безопасность", 8], optimization: ["Оптимизация", 8], energy: ["Энергосбережение", 8],
  news: ["Обновления", 8], shop: ["Магазин", 7], community: ["Сообщество", 4],
};

export function MainShell({ session }: { session: Session }) {
  const nav = useNav();
  const profile = useMyProfile(session.username);
  const [anim] = usePref("low_perf_mode");
  const [switcher, setSwitcher] = useState(false);
  const call = useCall();
  const [adminDlg, setAdminDlg] = useState(false);
  // Блокировка: isBanned или 3 предупреждения за неделю или активный bannedUntil
  const [ban, setBan] = useState<{ banned: boolean; reason: string | null }>({ banned: false, reason: null });
  useEffect(() => onSnapshot(doc(db, "users", session.username), (snap) => {
    const d = snap.data(); if (!d) return;
    const st = calculateWeeklyStatus(d.warningsCount ?? 0, d.warningsWeekStart ?? Date.now(), d.bannedUntil ?? null);
    if (st.isAccessRestricted || d.isBanned) {
      const reason = d.banReason?.trim() ? d.banReason : st.bannedUntil && st.bannedUntil > Date.now()
        ? `Блокировка аккаунта за нарушения правил сообщества Жирпем до ${new Date(st.bannedUntil).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}`
        : st.count >= 3 ? "Превышен лимит нарушений правил сообщества (получено 3 предупреждения за неделю). Ваша переписка отправлена на рассмотрение модерации." : "Превышен лимит нарушений правил сообщества Жирпем.";
      setBan({ banned: true, reason });
    } else setBan({ banned: false, reason: null });
  }, () => {}), [session.username]);
  usePresence(session.username);
  useEffect(() => initDynamicRules(), []);

  // +100 репутации за первый вход за день, разовая синхронизация аватарки по постам
  useEffect(() => { checkDailyLogin(session.username); }, [session.username]);
  useEffect(() => { syncAvatarOnce(session.username, profile?.avatarUrl); }, [session.username, profile?.avatarUrl]);
  // Открытие профиля по QR-ссылке /u/ник
  useEffect(() => {
    const u = sessionStorage.getItem("pending_profile");
    if (u) { sessionStorage.removeItem("pending_profile"); nav.openProfile(u); }
  }, []); // eslint-disable-line

  // привязываем текущий аккаунт к списку «Сменить аккаунт»
  useEffect(() => {
    addOrUpdateAccount({ username: session.username, name: profile?.name || session.name, avatarUrl: profile?.avatarUrl ?? null });
  }, [session.username, session.name, profile?.name, profile?.avatarUrl]);

  // Какая вкладка подсвечена в нижней панели (selectedLabel в MainActivity)
  const selected: MainTab | null = nav.activeChatId ? null : nav.leaderboardOpen || nav.adminOpen ? "feed" : nav.tab;

  // Состояние main-экрана → ключ для анимации перехода (scale .98→1 + fade, как AnimatedContent)
  const screenKey = nav.adminOpen ? "admin" : nav.leaderboardOpen ? "leaderboard" : nav.activeChatId ? `chat:${nav.activeChatId}` : nav.tab;

  const barVisible = !nav.cameraOpen && !nav.activeChatId && !(nav.tab === "shorts" && nav.shortsFullscreen);
  const fabVisible = nav.tab === "feed" && !nav.leaderboardOpen && !nav.activeChatId && !nav.adminOpen
    || (nav.tab === "shorts" && !nav.shortsFullscreen && !nav.leaderboardOpen && !nav.activeChatId && !nav.adminOpen);

  const renderMain = () => {
    if (nav.adminOpen) return <AdminScreen onBack={() => nav.setAdminOpen(false)} />;
    if (nav.leaderboardOpen) return <LeaderboardScreen me={session.username} onBack={() => nav.setLeaderboardOpen(false)} onUserClick={nav.openProfile} />;
    if (nav.activeChatId) return <ChatScreen chatId={nav.activeChatId} me={session.username} myName={profile?.name || session.name} onBack={() => nav.openChat(null)} onOpenProfile={nav.openProfile} onOpenShort={(id) => { openShortLink(id); nav.openChat(null); nav.selectTab("shorts"); }}
      callActive={call.active} onStartCall={(type) => void callManager.startOutgoing(nav.activeChatId!, type)} />;
    switch (nav.tab) {
      case "search": return <SearchScreen me={session.username} initialQuery={nav.searchQuery} onUserClick={nav.openProfile} />;
      case "shorts": return <ShortsHost me={session.username} />;
      case "notifications": return <NotificationsScreen me={session.username} onUserClick={nav.openProfile} />;
      case "chats_list": return <ChatsListScreen me={session.username} onChatClick={nav.openChat} />;
      default: return (
        <FeedScreen me={session.username} name={session.name} profile={profile}
          onMenu={() => nav.setDrawerOpen(true)} onUserClick={nav.openProfile} onHashtagClick={nav.openHashtag}
          onShop={() => nav.push({ type: "shop" })} onWhatsNew={() => nav.push({ type: "news" })}
          onAdminAccess={() => setAdminDlg(true)} onSecurity={() => nav.push({ type: "security" })} />
      );
    }
  };

  if (ban.banned) return <BannedScreen username={session.username} reason={ban.reason} onLogout={clearSession} />;

  return (
    <PostActionsProvider me={session.username}>
    <div className="relative mx-auto h-[100dvh] w-full max-w-3xl overflow-hidden bg-bg">
      <Drawer
        open={nav.drawerOpen} onOpen={() => nav.setDrawerOpen(true)} onClose={() => nav.setDrawerOpen(false)}
        username={session.username} name={session.name} profile={profile}
        onProfile={() => nav.openProfile(session.username)}
        onSettings={() => nav.push({ type: "settings" })} onBookmarks={() => nav.push({ type: "bookmarks" })}
        onCommunities={() => nav.push({ type: "communities" })} onStats={() => nav.push({ type: "stats" })}
        onLeaderboard={() => nav.setLeaderboardOpen(true)}
        onSwitchAccount={() => setSwitcher(true)} onLogout={clearSession} />
      {switcher && <AccountSwitcher current={session.username} onDismiss={() => setSwitcher(false)} />}

      {/* Контент: AnimatedContent (scaleIn .98 + fadeIn) */}
      <div key={screenKey} className={anim ? "h-full" : "h-full main-enter"}>{renderMain()}</div>

      {/* Капсула навигации: плавно уезжает вниз (spring 0.8).
          Раньше скрытая панель оставалась кликабельной «призраком»: pointer-events:none на обёртке
          перебивался pointer-events-auto у самой капсулы, а translateY(120%) от нулевой высоты обёртки
          (внутри всё absolute) никуда не сдвигал. visibility:hidden убирает панель из хит-теста и
          из дерева доступности целиком; сдвиг задан в пикселях. */}
      <div aria-hidden={!barVisible} style={{
        transform: barVisible ? "none" : "translateY(160px)", opacity: barVisible ? 1 : 0,
        visibility: barVisible ? "visible" : "hidden",
        transition: barVisible
          ? "transform .45s cubic-bezier(.34,1.3,.5,1), opacity .3s, visibility 0s"
          : "transform .26s ease, opacity .2s ease, visibility 0s linear .26s",
      }} className="pointer-events-none absolute inset-x-0 bottom-0 z-30">
        <BottomBar selected={selected} onSelect={nav.selectTab} />
      </div>

      <Fab visible={fabVisible} onClick={() => (nav.tab === "shorts" ? nav.setCameraOpen(true) : nav.setComposeOpen(true))} />

      <CallHost username={session.username} />
      {adminDlg && <AdminPasswordDialog onDismiss={() => setAdminDlg(false)} onSuccess={() => { setAdminDlg(false); nav.setAdminOpen(true); }} />}
      {nav.composeOpen && <ComposePostDialog name={profile?.name || session.name} username={session.username} onDismiss={() => nav.setComposeOpen(false)} />}

      {/* Экраны поверх (профиль, настройки, магазин…) — стек, въезд справа */}
      {nav.overlays.map((o, i) => {
        const [title, stage] = OVERLAY_TITLES[o.type];
        return (
          <div key={i} className="absolute inset-0 z-[45] animate-slide-in-right bg-bg">
            {o.type === "bookmarks" ? <BookmarksScreen me={session.username} onBack={nav.pop} />
              : o.type === "communities" ? <CommunitiesScreen me={session.username} onBack={nav.pop} onOpen={(id) => nav.push({ type: "community", id })} />
              : o.type === "profile" ? <ProfileScreen username={o.id!} me={session.username} onBack={nav.pop} onOpenChat={nav.openChat}
                  onOpenProfile={nav.openProfile} onOpenCommunity={(id) => nav.push({ type: "community", id })} />
              : o.type === "settings" ? <SettingsScreen me={session.username} name={session.name} onBack={nav.pop} onSecurity={() => nav.push({ type: "security" })}
                  onOptimization={() => nav.push({ type: "optimization" })} onEnergy={() => nav.push({ type: "energy" })} onNews={() => nav.push({ type: "news" })} />
              : o.type === "security" ? <SecurityScreen me={session.username} onBack={nav.pop} />
              : o.type === "optimization" ? <OptimizationScreen onBack={nav.pop} />
              : o.type === "energy" ? <EnergyScreen onBack={nav.pop} />
              : o.type === "news" ? <NewsScreen me={session.username} onBack={nav.pop} />
              : o.type === "shop" ? <ShopScreen me={session.username} onBack={nav.pop} />
              : o.type === "stats" ? <StatsScreen me={session.username} onBack={nav.pop} />
              : o.type === "community" ? <CommunityDetails id={o.id!} me={session.username} onBack={nav.pop} />
              : <ScreenStub title={o.id ? `${title} @${o.id}` : title} stage={stage} onBack={nav.pop} />}
          </div>
        );
      })}
    </div>
    </PostActionsProvider>
  );
}
