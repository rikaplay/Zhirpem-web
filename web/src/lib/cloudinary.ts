// Порт CloudinaryUrls.kt: сжатие картинок на лету
const canTransform = (u: string) =>
  u.includes("res.cloudinary.com") && u.includes("/upload/") && !/\.gif$/i.test(u.split("?")[0]) && !/\/upload\/[a-z]{1,3}_[^/]*\//.test(u);

export function feedImage(url?: string | null, width = 900): string | null | undefined {
  if (!url || !canTransform(url)) return url;
  return url.replace("/upload/", `/upload/w_${width},c_limit,q_auto,f_auto/`);
}
export function avatarUrl(url?: string | null, size = 160): string | null | undefined {
  if (!url || !canTransform(url)) return url;
  return url.replace("/upload/", `/upload/w_${size},h_${size},c_fill,q_auto,f_auto/`);
}
