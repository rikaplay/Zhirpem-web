"use client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

// Состояния MainScreen из MainActivity.kt: admin / leaderboard / search / chat / notifications / chats_list / shorts / feed
export type MainTab = "feed" | "search" | "shorts" | "notifications" | "chats_list";
export type OverlayType = "profile" | "settings" | "bookmarks" | "communities" | "stats" | "security" | "optimization" | "energy" | "news" | "shop" | "community";
export interface Overlay { type: OverlayType; id?: string }

interface Nav {
  tab: MainTab;
  activeChatId: string | null;
  leaderboardOpen: boolean;
  adminOpen: boolean;
  searchQuery: string;
  overlays: Overlay[];
  drawerOpen: boolean;
  composeOpen: boolean;
  cameraOpen: boolean;
  shortsFullscreen: boolean;
  selectTab: (t: MainTab) => void;
  openChat: (id: string | null) => void;
  openHashtag: (tag: string) => void;
  setLeaderboardOpen: (v: boolean) => void;
  setAdminOpen: (v: boolean) => void;
  setDrawerOpen: (v: boolean) => void;
  setComposeOpen: (v: boolean) => void;
  setCameraOpen: (v: boolean) => void;
  setShortsFullscreen: (v: boolean) => void;
  push: (o: Overlay) => void;
  pop: () => void;
  openProfile: (username: string) => void;
}
const Ctx = createContext<Nav | null>(null);
export const useNav = () => { const c = useContext(Ctx); if (!c) throw new Error("NavProvider missing"); return c; };

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [tab, setTab] = useState<MainTab>("feed");
  const [activeChatId, setChat] = useState<string | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [shortsFullscreen, setShortsFullscreen] = useState(false);

  // Логика onTabSelected из MainActivity: любая вкладка закрывает рейтинг и открытый чат
  const selectTab = useCallback((t: MainTab) => {
    setLeaderboardOpen(false);
    setChat(null);
    if (t === "search") setSearchQuery("");
    setTab(t);
  }, []);
  const openHashtag = useCallback((tag: string) => { setSearchQuery(tag); setLeaderboardOpen(false); setChat(null); setOverlays([]); setTab("search"); }, []);
  const push = useCallback((o: Overlay) => setOverlays((s) => [...s, o]), []);
  const pop = useCallback(() => setOverlays((s) => s.slice(0, -1)), []);
  const openProfile = useCallback((username: string) => { setLeaderboardOpen(false); setOverlays((s) => [...s, { type: "profile", id: username }]); }, []);

  const value = useMemo<Nav>(() => ({
    tab, activeChatId, leaderboardOpen, adminOpen, searchQuery, overlays, drawerOpen, composeOpen, cameraOpen, shortsFullscreen,
    selectTab, openChat: (id: string | null) => { if (id) setOverlays([]); setChat(id); }, openHashtag, setLeaderboardOpen, setAdminOpen, setDrawerOpen, setComposeOpen, setCameraOpen,
    setShortsFullscreen, push, pop, openProfile,
  }), [tab, activeChatId, leaderboardOpen, adminOpen, searchQuery, overlays, drawerOpen, composeOpen, cameraOpen, shortsFullscreen,
    selectTab, openHashtag, push, pop, openProfile]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
