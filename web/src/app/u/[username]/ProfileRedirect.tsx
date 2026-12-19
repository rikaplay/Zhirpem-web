"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Запоминает профиль и открывает приложение, оно покажет профиль после входа */
export function ProfileRedirect({ username }: { username: string }) {
  const router = useRouter();
  useEffect(() => {
    const u = decodeURIComponent(username).replace(/@/g, "").trim();
    if (u) sessionStorage.setItem("pending_profile", u);
    router.replace("/");
  }, [username, router]);
  return <div className="min-h-[100dvh] bg-bg" />;
}
