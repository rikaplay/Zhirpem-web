"use client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/** Ссылка из QR: /u/ник → запоминаем профиль и открываем приложение, оно покажет профиль после входа */
export default function ProfileLink() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  useEffect(() => {
    const u = decodeURIComponent(String(username ?? "")).replace(/@/g, "").trim();
    if (u) sessionStorage.setItem("pending_profile", u);
    router.replace("/");
  }, [username, router]);
  return <div className="min-h-[100dvh] bg-bg" />;
}
