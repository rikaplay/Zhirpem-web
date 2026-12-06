"use client";
import { useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { saveSession } from "@/lib/session";
import type { UserDoc } from "@/lib/types";
import { Button, Spinner } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { TwoFactorDialog, ForgotDialog } from "./dialogs";

export function AuthScreen({ onAuthSuccess }: { onAuthSuccess?: () => void }) {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<{ username: string; name: string; blueBadge: boolean; secret: string } | null>(null);
  const [forgot, setForgot] = useState<null | "backup" | "totp">(null);
  const [menu, setMenu] = useState(false);

  const finish = (s: { username: string; name: string; blueBadge: boolean }) => {
    saveSession(s);
    onAuthSuccess?.();
  };

  const process = async () => {
    (document.activeElement as HTMLElement | null)?.blur();
    if (!username || !password || (!isLogin && !name)) return setError("Пожалуйста, заполните все поля!");
    const clean = username.toLowerCase().trim().replace(/@/g, "");
    setLoading(true); setError("");
    try {
      const ref = doc(db, "users", clean);
      const snap = await getDoc(ref);
      if (isLogin) {
        const u = snap.data() as UserDoc | undefined;
        setLoading(false);
        if (!snap.exists() || u?.password !== password) return setError("Неверный юзернейм или пароль!");
        const info = { username: clean, name: u?.name ?? "", blueBadge: !!u?.blueBadge };
        if (u?.is2faEnabled && u.totpSecret) setPending({ ...info, secret: u.totpSecret });
        else finish(info);
      } else {
        if (snap.exists()) { setLoading(false); return setError("Этот юзернейм уже занят!"); }
        const backupCode = String(100000 + Math.floor(Math.random() * 900000));
        try {
          await setDoc(ref, { name: name.trim(), username: clean, password, backupCode });
          setLoading(false);
          finish({ username: clean, name: name.trim(), blueBadge: false });
        } catch { setLoading(false); setError("Не удалось создать аккаунт."); }
      }
    } catch { setLoading(false); setError("Ошибка сети. Проверьте интернет."); }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col items-center justify-center p-7 animate-fade-in">
      {pending && (
        <TwoFactorDialog username={pending.username} secret={pending.secret}
          onDismiss={() => setPending(null)}
          onSuccess={() => finish({ username: pending.username, name: pending.name, blueBadge: pending.blueBadge })} />
      )}
      {forgot && <ForgotDialog mode={forgot} onDismiss={() => setForgot(null)} />}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/jirpem_logo.png" alt="Логотип" className="mb-4 h-[60px]" />
      <h1 className="text-2xl font-extrabold">{isLogin ? "С возвращением!" : "Создать аккаунт"}</h1>
      <div className="h-6" />

      {/* AnimatedVisibility(fadeIn + expandVertically) */}
      <div className="grid w-full transition-all duration-300 ease-out"
        style={{ gridTemplateRows: isLogin ? "0fr" : "1fr", opacity: isLogin ? 0 : 1 }}>
        <div className="overflow-hidden">
          <TextField label="Как вас зовут?" className="mb-3" value={name} onChange={(e) => setName(e.target.value)}
            tabIndex={isLogin ? -1 : 0} />
        </div>
      </div>
      <TextField label="Юзернейм (без @)" className="mb-3 w-full" value={username} autoCapitalize="none" autoCorrect="off"
        onChange={(e) => setUsername(e.target.value.replace(/ /g, ""))} />
      <TextField label="Пароль" type="password" className="mb-4 w-full" value={password}
        onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && process()} />

      {error && <p className="mb-4 self-start text-sm text-danger animate-fade-in">{error}</p>}

      {loading ? <Spinner className="h-10 w-10" /> : (<>
        <Button onClick={process}>{isLogin ? "Войти" : "Присоединиться"}</Button>
        <Button variant="text" className="mt-4" onClick={() => { setIsLogin(!isLogin); setError(""); }}>
          {isLogin ? "Создать новый аккаунт" : "Уже есть профиль? Войти"}
        </Button>
        {isLogin && (
          <div className="relative">
            <Button variant="text" onClick={() => setMenu(true)}>Забыли пароль?</Button>
            {menu && (<>
              <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
              <div className="absolute left-1/2 top-full z-50 w-64 -translate-x-1/2 overflow-hidden rounded-xl bg-surface py-2 shadow-2xl animate-pop">
                <button className="block w-full px-4 py-3 text-left hover:bg-fg/10" onClick={() => { setMenu(false); setForgot("backup"); }}>Сброс через Backup Code</button>
                <button className="block w-full px-4 py-3 text-left hover:bg-fg/10" onClick={() => { setMenu(false); setForgot("totp"); }}>Сброс через TOTP (2FA)</button>
              </div>
            </>)}
          </div>
        )}
      </>)}
    </div>
  );
}
