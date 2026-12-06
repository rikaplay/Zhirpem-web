"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { toast } from "@/lib/toast";

const HASH = (process.env.NEXT_PUBLIC_ADMIN_PASSWORD_SHA256 || "").toLowerCase();
async function sha256(s: string) { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join(""); }

/**
 * Вход в админку (15 нажатий по логотипу). Пароль в код НЕ зашит: в `NEXT_PUBLIC_ADMIN_PASSWORD_SHA256` лежит только его SHA-256.
 * Это лишь «замок на двери»: настоящая защита админских действий — правила Firestore.
 */
export function AdminPasswordDialog({ onSuccess, onDismiss }: { onSuccess: () => void; onDismiss: () => void }) {
  const [p, setP] = useState(""); const [bad, setBad] = useState(false);
  return (
    <Dialog title="Доступ администратора" onDismiss={onDismiss} actions={<><Button variant="text" onClick={onDismiss}>Отмена</Button>
      <Button variant="tonal" onClick={async () => { if (!HASH) { toast("Админка не настроена (нет NEXT_PUBLIC_ADMIN_PASSWORD_SHA256)"); return; } if ((await sha256(p)) === HASH) onSuccess(); else setBad(true); }}>Войти</Button></>}>
      <TextField label="Пароль" type="password" value={p} onChange={(e) => { setP(e.target.value); setBad(false); }} />{bad && <p className="text-xs text-danger">Неверный пароль</p>}
    </Dialog>
  );
}
