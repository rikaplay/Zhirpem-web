"use client";
import { useEffect, useState } from "react";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { generateSecretKey, verifyTotp } from "@/lib/totp";
import { toast } from "@/lib/toast";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { QrSvg } from "@/features/profile/QrPanel";
import { Toggle, ScreenHeader } from "./parts";

const otpUri = (secret: string, user: string) => `otpauth://totp/Zhirpem:${encodeURIComponent(user)}?secret=${secret}&issuer=Zhirpem`;

/** Порт SecuritySettingsScreen: Backup Code и двухфакторная аутентификация (TOTP) */
export function SecurityScreen({ me, onBack }: { me: string; onBack: () => void }) {
  const [code, setCode] = useState<string | null>(null); const [show, setShow] = useState(false);
  const [enabled, setEnabled] = useState(false); const [secret, setSecret] = useState(""); const [tgl, setTgl] = useState(false); const [vis, setVis] = useState(true);
  const [saving, setSaving] = useState(false); const [verify, setVerify] = useState(false); const [v, setV] = useState(""); const [bad, setBad] = useState(false); const [loading, setLoading] = useState(true);
  useEffect(() => onSnapshot(doc(db, "users", me), (s) => {
    const d = s.data() ?? {}; setCode(d.backupCode ?? "Не создан"); setEnabled(!!d.is2faEnabled); setSecret(d.totpSecret ?? ""); setTgl(!!d.is2faEnabled && !!d.totpSecret); setLoading(false);
  }), [me]);
  const ref = doc(db, "users", me);

  const save = async () => {
    if (tgl) { setVerify(true); return; }
    setSaving(true); try { await updateDoc(ref, { totpSecret: secret, is2faEnabled: false }); toast("Настройки сохранены"); } catch { toast("Не удалось сохранить"); } setSaving(false);
  };
  const confirm = async () => {
    if (await verifyTotp(secret, v)) { await updateDoc(ref, { totpSecret: secret, is2faEnabled: true }); setVerify(false); setV(""); toast("2FA успешно включена!"); } else setBad(true);
  };
  const Card = ({ children }: { children: React.ReactNode }) => <div className="rounded-2xl bg-fg/[.07] p-4">{children}</div>;

  return (
    <div className="flex h-full flex-col bg-bg">
      <ScreenHeader title="Безопасность" onBack={onBack} />
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-24">
        <h2 className="text-lg font-bold">Код восстановления</h2>
        <p className="text-sm text-fg/70">Используйте этот код, если забудете пароль. Никому не сообщайте его!</p>
        <Card><div className="flex items-center justify-between">
          <div><div className="text-xs text-primary">Ваш Backup Code</div>
            {loading ? <Spinner className="mt-1 h-5 w-5" /> : <div className="mt-1 text-2xl font-bold tracking-[6px]">{show ? code : "******"}</div>}</div>
          <button onClick={() => setShow(!show)} className="tap rounded-full p-2 text-fg/70" aria-label={show ? "Скрыть" : "Показать"}>{show ? "🙈" : "👁"}</button>
        </div></Card>
        {!loading && code === "Не создан" && <Button onClick={() => updateDoc(ref, { backupCode: String(100000 + Math.floor(Math.random() * 900000)) })}>Сгенерировать код</Button>}

        <h2 className="pt-4 text-lg font-bold">Двухфакторная аутентификация</h2>
        <p className="text-sm text-fg/70">Дополнительная защита вашего аккаунта при входе через приложение-аутентификатор (Google Authenticator, Authy и др.)</p>
        {!secret ? <Button onClick={() => { setSecret(generateSecretKey()); setTgl(false); }}>Сгенерировать ключ 2FA</Button> : (
          <Card>
            <div className="flex items-center justify-between"><span className="text-xs text-primary">Ваш секретный ключ:</span>
              <button className="tap p-1" onClick={() => setVis(!vis)} aria-label="Показать или скрыть">{vis ? "🙈" : "👁"}</button></div>
            <button className="mt-1 block w-full break-all text-left font-mono text-base" onClick={() => { if (vis) { void navigator.clipboard?.writeText(secret); toast("Ключ скопирован!"); } else toast("Сначала сделайте ключ видимым"); }}>
              {vis ? secret : "• ".repeat(secret.length / 2).trim()}</button>
            <div className="text-[11px] text-fg/50">{vis ? "(Нажмите на ключ, чтобы скопировать)" : "(Ключ скрыт)"}</div>
            {vis && <div className="mx-auto mt-3 aspect-square w-[200px] rounded-2xl bg-white p-3"><QrSvg text={otpUri(secret, me)} /></div>}
            <a href={vis ? otpUri(secret, me) : undefined} onClick={() => !vis && toast("Сначала сделайте ключ видимым")} className="tap mt-3 block rounded-xl border border-fg/30 py-2.5 text-center text-sm font-medium text-primary">Открыть в аутентификаторе</a>
          </Card>
        )}
        <div className="flex items-center justify-between py-2"><span className="font-medium">Включить 2FA (TOTP)</span><Toggle checked={tgl} onChange={setTgl} disabled={!secret} /></div>
        <Button loading={saving} disabled={!secret} onClick={save}>Сохранить настройки 2FA</Button>
        {enabled && <p className="text-center text-xs text-primary">2FA сейчас включена</p>}
      </div>
      {verify && (
        <Dialog title="Подтверждение 2FA" onDismiss={() => setVerify(false)} actions={<><Button variant="text" onClick={() => setVerify(false)}>Отмена</Button><Button variant="tonal" onClick={confirm}>Подтвердить</Button></>}>
          <p>Введите 6-значный код из вашего приложения-аутентификатора, чтобы подтвердить настройку.</p>
          <TextField label="Код подтверждения" inputMode="numeric" value={v} onChange={(e) => { setV(e.target.value.slice(0, 6)); setBad(false); }} />
          {bad && <p className="text-xs text-danger">Неверный код. Попробуйте еще раз.</p>}
        </Dialog>)}
    </div>
  );
}
