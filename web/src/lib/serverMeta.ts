import type { Metadata } from "next";

const PID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const SITE = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");

/** Читает документ Firestore по REST (без SDK, только на сервере). Кэш 5 минут. Ошибка/нет документа → null */
export async function fsDoc(path: string): Promise<Record<string, any> | null> {
  if (!PID || !KEY) return null;
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents/${path}?key=${KEY}`, { next: { revalidate: 300 } });
    if (!r.ok) return null;
    const j = await r.json();
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries<any>(j.fields ?? {})) out[k] = v.stringValue ?? (v.integerValue != null ? Number(v.integerValue) : v.booleanValue ?? v.doubleValue ?? undefined);
    return out;
  } catch { return null; }
}

const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
/** Cloudinary: квадратная/широкая версия под превью соцсетей */
const og = (u: string, w: number, h: number) => u.includes("res.cloudinary.com") && u.includes("/upload/") ? u.replace("/upload/", `/upload/w_${w},h_${h},c_fill,q_auto,f_jpg/`) : u;

export function buildMeta(title: string, description: string, image: string | undefined, path: string): Metadata {
  const img = image || "/icon-512.png";
  return {
    ...(SITE ? { metadataBase: new URL(SITE) } : {}),
    title, description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "Жирпем", locale: "ru_RU", type: "website", images: [{ url: img }] },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: [img] },
  };
}

export async function profileMeta(username: string): Promise<Metadata> {
  const u = decodeURIComponent(username).replace(/@/g, "").trim().toLowerCase();
  const d = u ? await fsDoc(`users/${encodeURIComponent(u)}`) : null;
  if (!d) return buildMeta("Жирпем", "Жирпем — социальная сеть: лента, шортсы, чаты и сообщества", undefined, `/u/${u}`);
  const name = d.name || u;
  const status = d.status ? ` · ${clip(String(d.status), 90)}` : "";
  return buildMeta(`${name} (@${u})`, `Профиль ${name} в Жирпеме${status}. Подписывайтесь и общайтесь!`, d.avatarUrl ? og(String(d.avatarUrl), 600, 600) : undefined, `/u/${u}`);
}

export async function postMeta(id: string): Promise<Metadata> {
  const d = id ? await fsDoc(`zhirpem_posts/${encodeURIComponent(id)}`) : null;
  if (!d) return buildMeta("Жирпем", "Жирпем — социальная сеть: лента, шортсы, чаты и сообщества", undefined, `/p/${id}`);
  const author = d.author || "Жирпем";
  const text = d.text ? clip(String(d.text), 200) : "Пост в Жирпеме";
  const img = d.imageUrl || (d.mediaType === "IMAGE" || d.mediaType === "GIF" ? d.mediaUrl : "") || d.authorAvatarUrl || undefined;
  return buildMeta(`${author} в Жирпеме`, text, img ? og(String(img), 1200, 630) : undefined, `/p/${id}`);
}
