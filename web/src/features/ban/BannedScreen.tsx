"use client";
import { useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";

/** Порт BannedUserScreen: причина блокировки, обращение в поддержку (support_tickets), выход */
export function BannedScreen({ username, reason, onLogout }: { username: string; reason: string | null; onLogout: () => void }) {
  const [appeal, setAppeal] = useState(false); const [text, setText] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-6 py-10 text-center animate-fade-in">
      <div className="flex h-[100px] w-[100px] items-center justify-center rounded-full bg-[var(--error-container)]" style={{ color: "rgb(var(--error))" }}><Icon name="lock" size={56} bold /></div>
      <h1 className="mt-6 text-2xl font-extrabold">Ваш аккаунт заблокирован</h1>
      <p className="mt-2 max-w-sm text-fg/70">Доступ к функциям приложения Жирпем ограничен из-за нарушения правил сообщества.</p>
      <div className="mt-6 w-full max-w-sm rounded-[20px] bg-fg/[.07] p-[18px] text-left"><div className="text-sm font-bold text-danger">Причина блокировки:</div><p className="mt-1.5">{reason ?? "Нарушение правил сообщества Жирпем."}</p></div>
      <div className="mt-8 flex w-full max-w-sm flex-col gap-3"><Button onClick={() => setAppeal(true)}>Написать в поддержку</Button>
        <button onClick={onLogout} className="tap h-[52px] rounded-2xl border border-fg/30 font-medium">Выйти из аккаунта</button></div>
      {appeal && (
        <Dialog title="Обращение в поддержку" onDismiss={() => setAppeal(false)} actions={<><Button variant="text" onClick={() => setAppeal(false)}>Отмена</Button>
          <Button variant="tonal" loading={busy} disabled={!text.trim()} onClick={async () => { setBusy(true); try { await addDoc(collection(db, "support_tickets"), { username, appealText: text.trim(), timestamp: Date.now(), status: "PENDING" }); toast("Ваше обращение отправлено в поддержку!"); setAppeal(false); } catch { toast("Ошибка отправки обращения"); } setBusy(false); }}>Отправить</Button></>}>
          <p className="text-left text-sm text-fg/70">Опишите вашу ситуацию или апелляцию. Модераторы проверят ваше обращение:</p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Текст обращения..." className="h-[120px] w-full rounded-xl border border-fg/30 bg-transparent p-3 outline-none focus:border-primary" />
        </Dialog>)}
    </div>
  );
}
