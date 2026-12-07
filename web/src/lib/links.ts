/** Ссылки «О себе»: только http/https, не больше 5, длины ограничены */
export interface BioLink { title: string; url: string }
export const MAX_BIO_LINKS = 5;

export function normalizeUrl(raw: string): string | null {
  let s = (raw ?? "").trim();
  if (!s || s.length > 300 || /\s/.test(s)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.toString() : null;
  } catch { return null; }
}

export function sanitizeLinks(v: unknown): BioLink[] {
  if (!Array.isArray(v)) return [];
  const out: BioLink[] = [];
  for (const x of v) {
    const url = normalizeUrl(String(x?.url ?? ""));
    if (url) out.push({ title: String(x?.title ?? "").trim().slice(0, 40) || new URL(url).hostname.replace(/^www\./, ""), url });
    if (out.length >= MAX_BIO_LINKS) break;
  }
  return out;
}
