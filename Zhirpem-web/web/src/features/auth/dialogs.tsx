"use client";
import { useState } from "react";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { verifyTotp } from "@/lib/totp";
import type { UserDoc } from "@/lib/types";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";

const cleanName = (s: string) => s.trim().toLowerCase().replace(/@/g, "");
const Err = ({ t }: { t: string }) => (t ? <p className="text-xs text-danger">{t}</p> : null);

/** Проверка 2FA при входе: TOTP или Backup Code (TwoFactorAuthDialog) */
export function TwoFactorDialog({ username, secret, onSuccess, onDismiss }:
  { username: string; secret: string; onSuccess: () => void; onDismiss: () => void }) {
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState("");
  const [isBackup, setIsBackup] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!isBackup) {
      (await verifyTotp(secret, code)) ? onSuccess() : setErr("Неверный код подтверждения");
      return;
    }
    setLoading(true);
    try {
      const s = await getDoc(doc(db, "users", username));
      setLoading(false);
      s.exists() && (s.data() as UserDoc).backupCode === backup ? onSuccess() : setErr("Неверный Backup Code");
    } catch { setLoading(false); setErr("Ошибка сети"); }
  };

  return (
    <Dialog
      title={isBackup ? "Вход по коду восстановления" : "Двухфакторная проверка"}
      onDismiss={onDismiss}
      actions={<>
        <Button variant="text" onClick={onDismiss}>Отмена</Button>
        <Button variant="tonal" onClick={submit} loading={loading}
          disabled={isBackup ? backup.length !== 6 : code.length !== 6}>Подтвердить</Button>
      </>}>
      <p className="text-sm text-fg/70">
        {isBackup
          ? "Введите ваш 6-значный Backup Code, полученный при регистрации или в настройках безопасности."
          : "Введите 6-значный код из вашего приложения для аутентификации (например, Google Authenticator)"}
      </p>
      {isBackup
        ? <TextField label="Backup Code" inputMode="numeric" value={backup} onChange={(e) => setBackup(e.target.value.slice(0, 6))} />
        : <TextField label="Код подтверждения" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.slice(0, 6))} />}
      <Err t={err} />
      <button className="self-end text-sm text-primary" onClick={() => { setIsBackup(!isBackup); setErr(""); }}>
        {isBackup ? "Использовать TOTP код" : "Нет доступа к аутентификатору?"}
      </button>
    </Dialog>
  );
}

/** Сброс пароля: mode="backup" (ForgotPasswordDialog) или mode="totp" (ForgotPasswordTotpDialog) */
export function ForgotDialog({ mode, onDismiss }: { mode: "backup" | "totp"; onDismiss: () => void }) {
  const [step, setStep] = useState(1);
  const [username, setUsername] = useState("");
  const [proof, setProof] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const next = async () => {
    if (step === 1) {
      if (!username || !proof) return setErr("Заполните все поля");
      setLoading(true);
      try {
        const s = await getDoc(doc(db, "users", username));
        setLoading(false);
        if (!s.exists()) return setErr("Пользователь не найден");
        const u = s.data() as UserDoc;
        if (mode === "backup") {
          if (u.backupCode == null) return setErr("Backup Code не настроен для этого аккаунта");
          if (u.backupCode !== proof) return setErr("Неверный код восстановления");
        } else {
          if (!u.totpSecret || !(await verifyTotp(u.totpSecret, proof))) return setErr("Неверный код или 2FA не настроена");
        }
        setErr(""); setStep(2);
      } catch { setLoading(false); setErr("Ошибка сети"); }
    } else {
      if (!pw || !pw2) return setErr("Заполните поля");
      if (pw !== pw2) return setErr("Пароли не совпадают");
      setLoading(true);
      try { await updateDoc(doc(db, "users", username), { password: pw }); onDismiss(); }
      catch { setLoading(false); setErr("Ошибка при обновлении"); }
    }
  };

  return (
    <Dialog title={step === 1 ? "Восстановление пароля" : "Новый пароль"} onDismiss={onDismiss}
      actions={<>
        <Button variant="text" onClick={onDismiss}>Отмена</Button>
        <Button variant="tonal" onClick={next} loading={loading}>{step === 1 ? "Далее" : "Сохранить"}</Button>
      </>}>
      {step === 1 ? (<>
        <TextField label="Юзернейм" value={username} onChange={(e) => setUsername(cleanName(e.target.value))} />
        <TextField label={mode === "backup" ? "Код восстановления" : "Код из аутентификатора"} inputMode="numeric"
          value={proof} onChange={(e) => setProof(e.target.value.trim())} />
      </>) : (<>
        <TextField label="Новый пароль" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <TextField label="Повторите пароль" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </>)}
      <Err t={err} />
    </Dialog>
  );
}
