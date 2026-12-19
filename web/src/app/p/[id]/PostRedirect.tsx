"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function PostRedirect({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => { if (id) sessionStorage.setItem("pending_post", decodeURIComponent(id)); router.replace("/"); }, [id, router]);
  return <div className="min-h-[100dvh] bg-bg" />;
}
