// Порт TotpUtils.kt: RFC 6238, HMAC-SHA1, 30 c, 6 цифр, окно ±1
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeBase32(s: string): Uint8Array {
  const clean = s.toUpperCase().replace(/[ -]/g, "");
  let buffer = 0, bits = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const v = B32.indexOf(ch);
    if (v === -1) continue;
    buffer = (buffer << 5) | v;
    bits += 5;
    if (bits >= 8) { out.push((buffer >> (bits - 8)) & 0xff); bits -= 8; }
  }
  return new Uint8Array(out);
}

export function generateSecretKey(): string {
  const r = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(r, (n) => B32[n % 32]).join("");
}

async function codeAt(secret: string, timeSec: number): Promise<string> {
  let counter = Math.floor(timeSec / 30);
  const buf = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) { buf[i] = counter & 0xff; counter = Math.floor(counter / 256); }
  const key = await crypto.subtle.importKey("raw", decodeBase32(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
  const o = h[h.length - 1] & 0x0f;
  const bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(bin % 1_000_000).padStart(6, "0");
}

export const generateTotp = (secret: string) => codeAt(secret, Date.now() / 1000);

export async function verifyTotp(secret: string, code: string, window = 1): Promise<boolean> {
  for (let i = -window; i <= window; i++) {
    if ((await codeAt(secret, Date.now() / 1000 + i * 30)) === code) return true;
  }
  return false;
}
