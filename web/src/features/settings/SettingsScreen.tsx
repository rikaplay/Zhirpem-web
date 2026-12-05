"use client";
import { useEffect, useRef, useState } from "react";
import { collection, doc, getDocs, onSnapshot, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { clearSession, saveSession, readSession } from "@/lib/session";
import { getNum, setNum, usePref, useGlassAlpha } from "@/lib/prefs";
import { uploadToCloudinary } from "@/lib/upload";
import { PASTELS, THEME_LABELS, setCustomColor, setFontScale, setThemeMode, setThemeType, useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import type { UserDoc } from "@/lib/types";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Group, Item, RadioRow, ScreenHeader, Section, Slider, SwitchItem } from "./parts";
import { cn } from "@/lib/cn";

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "1.8.2 (web)";
const PRIVACY: [string, string][] = [["all", "Все"], ["friends", "Мои друзья (взаимно)"], ["none", "Никто"]];
const PRIV_LABEL = Object.fromEntries(PRIVACY);
const NOTIFY: [string, string][] = [["all", "Все"], ["following", "Читаемые"], ["none", "Никто"]];
const CHAT_THEMES: [string, string][] = [["DEFAULT", "rgb(var(--primary))"], ["BLUE", "#2196F3"], ["GREEN", "#4CAF50"], ["PURPLE", "#9C27B0"], ["ORANGE", "#FF9800"]];

const FAQ: [string, string][] = [
  ["Как изменить аватар?", "Перейдите в свой профиль и нажмите на область аватара. Выберите фото из галереи или сделайте новое."],
  ["Забыл пароль, что делать?", "На экране входа нажмите 'Забыли пароль?'. Вы сможете сбросить его с помощью 6-значного Backup Code, который был выдан при регистрации."],
  ["Как получить галочку верификации?", "Верификация выдается активным пользователям, авторам контента или по усмотрению администрации. Напишите в поддержку для деталей."],
  ["Не приходят уведомления", "Проверьте, включены ли уведомления в настройках приложения (раздел Система) и в настройках телефона для Zhirpem."],
  ["Что такое Эффект стекла?", "Это визуальный эффект размытия (Blur), который делает интерфейс более современным. Можно настроить прозрачность или выключить для экономии заряда."],
  ["Как скрыть время последнего захода?", "В настройках зайдите в раздел 'Конфиденциальность' -> 'Последняя активность' и выберите 'Никто'."],
];

type Dlg = null | "theme" | "username" | "name" | "hex" | "lastSeen" | "photo" | "notify" | "chats" | "support" | "faq";

export function SettingsScreen({ me, name, onBack, onSecurity, onOptimization, onEnergy, onNews }:
  { me: string; name: string; onBack: () => void; onSecurity: () => void; onOptimization: () => void; onEnergy: () => void; onNews: () => void }) {
  const th = useTheme(); const alpha = useGlassAlpha();
  const [glass, setGlass] = usePref("glass_enabled"); const [leaves, setLeaves] = usePref("falling_leaves_enabled"); const [low, setLow] = usePref("low_perf_mode");
  const [splash, setSplash] = usePref("splash_screen_enabled"); const [splashSound, setSplashSound] = usePref("splash_sound_enabled"); const [vib, setVib] = usePref("vibration_enabled");
  const [u, setU] = useState<UserDoc & Record<string, any>>({});
  const [dlg, setDlg] = useState<Dlg>(null); const [val, setVal] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [readReceipts, setReadReceipts] = useState(true); const wall = useRef<HTMLInputElement>(null);

  useEffect(() => onSnapshot(doc(db, "users", me), (s) => { const d = (s.data() ?? {}) as any; setU(d); setReadReceipts(d.readReceipts !== false); }), [me]);
  const upd = (data: Record<string, any>) => updateDoc(doc(db, "users", me), data).catch(() => toast("Не удалось сохранить"));
  const close = () => { setDlg(null); setErr(""); };

  const saveUsername = async () => {
    const n = val.trim().toLowerCase().replace(/@/g, "").replace(/ /g, ""); if (!n) return;
    setBusy(true);
    try {
      const ex = await getDocs(query(collection(db, "users"), where("username", "==", n)));
      if (!ex.empty && n !== me) { setErr("Этот юзернейм уже занят"); setBusy(false); return; }
      await updateDoc(doc(db, "users", me), { username: n }); toast("Юзернейм обновлён"); close();
    } catch { setErr("Ошибка сети"); }
    setBusy(false);
  };
  const saveName = async () => {
    const n = val.trim(); if (!n) return;
    await upd({ name: n }); const s = readSession(); if (s) saveSession({ ...s, name: n }); close();
  };
  const applyToAllChats = async (data: Record<string, any>) => {
    setBusy(true);
    try {
      const s = await getDocs(query(collection(db, "chats"), where("participants", "array-contains", me)));
      for (let i = 0; i < s.docs.length; i += 400) { const b = writeBatch(db); s.docs.slice(i, i + 400).forEach((d) => b.update(d.ref, data)); await b.commit(); }
      toast("Оформление применено ко всем чатам");
    } catch { toast("Не удалось применить"); }
    setBusy(false);
  };
  const invite = async () => {
    const text = "Привет! Скачай классное приложение Zhirpem по ссылке: https://github.com/rikaplay/zhirpem-app/releases/latest";
    try { if (navigator.share) await navigator.share({ title: "Приложение Zhirpem", text }); else { await navigator.clipboard.writeText(text); toast("Ссылка скопирована"); } } catch {}
  };

  const customOn = th.type !== "DEFAULT";
  return (
    <div className="flex h-full flex-col bg-bg">
      <ScreenHeader title="Настройки" onBack={onBack} />
      <div className="flex-1 overflow-y-auto px-4 pb-28">
        <Section title="Аккаунт" />
        <Group>
          <Item icon="user" color="#34C759" title="Имя" subtitle={u.name || name} onClick={() => { setVal(u.name || name); setDlg("name"); }} />
          <Item icon="star" color="#007AFF" title="Юзернейм" subtitle={`@${u.username || me}`} onClick={() => { setVal(u.username || me); setDlg("username"); }} />
          <Item icon="lock" color="#FF3B30" title="Безопасность" subtitle="Код восстановления доступа" onClick={onSecurity} />
        </Group>

        <Section title="Конфиденциальность" />
        <Group>
          <Item icon="bell" color="#5856D6" title="Последняя активность" subtitle="Кто видит, когда вы были в сети" trailing={PRIV_LABEL[u.privacyLastSeen ?? "all"]} onClick={() => setDlg("lastSeen")} />
          <Item icon="gallery" color="#FF2D55" title="Фото профиля" trailing={PRIV_LABEL[u.privacyPhoto ?? "all"]} onClick={() => setDlg("photo")} />
          <SwitchItem icon="group" color="#00C7BE" title="Скрыть подписки" subtitle="Не показывать список ваших читателей" checked={!!u.hideFollows} onChange={(v) => upd({ hideFollows: v })} />
          <SwitchItem icon="check" color="#32ADE6" title="Отчеты о прочтении" subtitle="Видно ли, что вы прочитали сообщение" checked={readReceipts}
            onChange={(v) => { setReadReceipts(v); localStorage.setItem("read_receipts", v ? "1" : "0"); void upd({ readReceipts: v }); }} />
        </Group>

        <Section title="Внешний вид" />
        <Group>
          <Item icon="settings" color="#AF52DE" title="Тема оформления" trailing={THEME_LABELS.find(([m]) => m === th.mode)?.[1].replace(/^\S+ /, "")} onClick={() => setDlg("theme")} />
          <SwitchItem icon="star" color="#FF2D55" title="Своя палитра" subtitle="Цвета в стиле Material You" checked={customOn} onChange={(v) => setThemeType(v ? "material_you_dark" : "DEFAULT")}>
            {customOn && (<>
              <div className="flex overflow-hidden rounded-full border border-fg/30">
                {([["material_you_light", "Светлая"], ["material_you_dark", "Темная"]] as const).map(([t, l], i) => (
                  <button key={t} onClick={() => setThemeType(t)} className={cn("flex-1 py-1.5 text-xs", i > 0 && "border-l border-fg/30", th.type === t ? "bg-primary/25" : "")}>{l}</button>))}
              </div>
              <div className="mt-3 flex items-center gap-2">
                {PASTELS.map(([hex, n]) => <button key={hex} aria-label={n} onClick={() => setCustomColor(hex)} className="h-8 w-8 rounded-2xl" style={{ background: hex, outline: th.color.toLowerCase() === hex.toLowerCase() ? "2px solid rgb(var(--primary))" : "none" }} />)}
                <button aria-label="Свой цвет" onClick={() => { setVal(th.color); setDlg("hex"); }} className="flex h-8 w-8 items-center justify-center rounded-2xl bg-fg/10 text-primary"><span className="text-base">🎨</span></button>
              </div>
            </>)}
          </SwitchItem>
          <SwitchItem icon="grid" color="#5AC8FA" title="Эффект стекла" checked={glass} onChange={setGlass}>
            {glass && <Slider value={alpha} min={0.1} max={0.9} onChange={(v) => setNum("glass_alpha", v)} />}
          </SwitchItem>
          <SwitchItem icon="repost" color="#FF9500" title="Осенний листопад" subtitle="Падающие листья на фоне" checked={leaves} onChange={setLeaves} />
          <SwitchItem icon="bolt" color="#5856D6" title="Низкая производительность" subtitle="Упрощенные анимации" checked={low} onChange={setLow} />
          <div className="px-4 py-3"><div className="flex items-center justify-between"><span className="text-base">Размер шрифта</span><b className="text-primary">{Math.round(th.font * 100)}%</b></div>
            <Slider value={th.font} min={0.8} max={1.5} step={0.05} onChange={setFontScale} /></div>
        </Group>

        <Section title="Запуск" />
        <Group>
          <SwitchItem icon="play" color="#FF9500" title="Splash Screen" subtitle="Логотип при старте" checked={splash} onChange={setSplash} />
          {splash && <SwitchItem icon="music" color="#FF2D55" title="Звук запуска" checked={splashSound} onChange={setSplashSound} />}
        </Group>

        <Section title="Чаты и Звонки" />
        <Group>
          <Item icon="chat" color="#007AFF" title="Оформление чатов" subtitle="Темы и обои для всех" onClick={() => setDlg("chats")} />
          <SwitchItem icon="verified" color="#34C759" title="Только проверенные" subtitle="Сообщения только от верифицированных" checked={!!u.isOnlyVerifiedMessages} onChange={(v) => upd({ isOnlyVerifiedMessages: v })} />
        </Group>

        <Section title="Система" />
        <Group>
          <Item icon="bell" color="#FF3B30" title="Уведомления" trailing={NOTIFY.find(([v]) => v === (u.notificationSetting ?? "all"))?.[1]} onClick={() => setDlg("notify")} />
          <SwitchItem icon="bolt" color="#8E8E93" title="Вибрация" subtitle="Отклик на нажатия" checked={vib} onChange={setVib} />
          <Item icon="trash" color="#34C759" title="Оптимизация" subtitle="Очистка кэша" onClick={onOptimization} />
          <Item icon="bolt" color="#FFCC00" title="Энергосбережение" subtitle="Авторежим по заряду" onClick={onEnergy} />
        </Group>

        <Section title="Поддержка и О приложении" />
        <Group>
          <Item icon="send" color="#007AFF" title="Написать в поддержку" subtitle="Связь с разработчиками" onClick={() => setDlg("support")} />
          <Item icon="flag" color="#FF9500" title="FAQ / База знаний" subtitle="Ответы на вопросы" onClick={() => setDlg("faq")} />
          <Item icon="refresh" color="#5856D6" title="Обновления" subtitle="Что нового в приложении" onClick={onNews} />
          <Item icon="share" color="#34C759" title="Пригласить друзей" subtitle="Поделиться ссылкой на приложение" onClick={invite} />
        </Group>
        <button onClick={clearSession} className="tap mt-6 h-[54px] w-full rounded-2xl font-bold" style={{ background: "var(--error-container)", color: "rgb(var(--error))" }}>Выйти из аккаунта</button>
        <p className="py-6 text-center text-xs text-fg/40">Версия: {APP_VERSION}</p>
      </div>

      {dlg === "theme" && (
        <Dialog title="Выберите тему" onDismiss={close} actions={<Button variant="text" onClick={close}>Закрыть</Button>}>
          {THEME_LABELS.map(([m, l]) => <RadioRow key={m} checked={th.mode === m} label={l} onClick={() => { setThemeMode(m); close(); }} />)}
        </Dialog>)}
      {(dlg === "username" || dlg === "name") && (
        <Dialog title={dlg === "name" ? "Отображаемое имя" : "Изменить юзернейм"} onDismiss={close}
          actions={<><Button variant="text" onClick={close}>Отмена</Button><Button variant="tonal" loading={busy} onClick={dlg === "name" ? saveName : saveUsername}>Сохранить</Button></>}>
          <TextField label={dlg === "name" ? "Ваше имя" : "Новый юзернейм (без @)"} value={val} onChange={(e) => setVal(e.target.value)} />
          {err && <p className="text-xs text-danger">{err}</p>}
        </Dialog>)}
      {dlg === "hex" && (
        <Dialog title="Кастомный цвет (HEX)" onDismiss={close} actions={<><Button variant="text" onClick={close}>Отмена</Button>
          <Button variant="tonal" onClick={() => { if (/^#[0-9a-f]{6}$/i.test(val.trim())) { setCustomColor(val.trim()); close(); } else setErr("Формат: #RRGGBB"); }}>Применить</Button></>}>
          <TextField label="#FFFFFF" value={val} onChange={(e) => setVal(e.target.value)} />{err && <p className="text-xs text-danger">{err}</p>}
        </Dialog>)}
      {(dlg === "lastSeen" || dlg === "photo") && (
        <Dialog title={dlg === "lastSeen" ? "Кто видит время захода?" : "Кто видит моё фото?"} onDismiss={close} actions={<Button variant="text" onClick={close}>Отмена</Button>}>
          {PRIVACY.map(([v, l]) => <RadioRow key={v} checked={(dlg === "lastSeen" ? u.privacyLastSeen : u.privacyPhoto) === v || (!(dlg === "lastSeen" ? u.privacyLastSeen : u.privacyPhoto) && v === "all")} label={l}
            onClick={() => { void upd(dlg === "lastSeen" ? { privacyLastSeen: v } : { privacyPhoto: v }); close(); }} />)}
        </Dialog>)}
      {dlg === "notify" && (
        <Dialog title="Уведомления" onDismiss={close} actions={<Button variant="text" onClick={close}>Закрыть</Button>}>
          <p className="text-sm text-fg/60">От кого показывать уведомления</p>
          {NOTIFY.map(([v, l], i) => <RadioRow key={v} checked={(u.notificationSetting ?? "all") === v} label={l} onClick={() => { void upd({ notificationSetting: v }); localStorage.setItem("notification_mode", String(i)); close(); }} />)}
        </Dialog>)}
      {dlg === "chats" && (
        <Dialog title="Оформление всех чатов" onDismiss={close} actions={<Button variant="text" disabled={busy} onClick={close}>Закрыть</Button>}>
          <p className="text-sm text-fg/70">Выберите действие, которое применится ко всем вашим перепискам:</p>
          <input ref={wall} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); try { await applyToAllChats({ wallpaperUrl: await uploadToCloudinary(f, "IMAGE") }); } catch { toast("Не удалось загрузить"); } setBusy(false); e.target.value = ""; }} />
          <Button variant="tonal" loading={busy} onClick={() => wall.current?.click()}>Установить общие обои</Button>
          <div className="text-sm font-bold">Выберите общую тему:</div>
          <div className="flex gap-3">{CHAT_THEMES.map(([t, c]) => <button key={t} aria-label={t} disabled={busy} onClick={() => applyToAllChats({ theme: t })} className="h-10 w-10 rounded-full" style={{ background: c }} />)}</div>
        </Dialog>)}
      {dlg === "support" && (
        <Dialog title="Связаться с нами" onDismiss={close} actions={<Button variant="text" onClick={close}>Отмена</Button>}>
          <p>Выберите удобный способ связи:</p>
          <a className="rounded-xl bg-primary/15 p-3.5 text-center font-medium text-primary" href="mailto:zhirpem1@gmail.com">Основная почта (zhirpem1@...)</a>
          <a className="rounded-xl bg-primary/15 p-3.5 text-center font-medium text-primary" href="mailto:richikcat51@gmail.com">Почта разработчика (richikcat51@...)</a>
          <a className="rounded-xl bg-primary/15 p-3.5 text-center font-medium text-primary" href="https://t.me/zhirpem1" target="_blank" rel="noreferrer">Telegram Канал</a>
        </Dialog>)}
      {dlg === "faq" && (
        <Dialog title="FAQ — Вопросы и Ответы" onDismiss={close} actions={<Button variant="text" onClick={close}>Закрыть</Button>}>
          <div className="no-scrollbar max-h-[55dvh] space-y-4 overflow-y-auto">
            {FAQ.map(([q, a]) => <div key={q}><div className="text-[15px] font-bold text-primary">Q: {q}</div><div className="text-sm text-fg/80">A: {a}</div></div>)}
            <p className="text-sm">Остались вопросы? Загляните в наш Telegram канал:</p>
            <a className="block rounded-xl bg-primary/15 p-3 text-center font-medium text-primary" href="https://t.me/zhirpem1" target="_blank" rel="noreferrer">Перейти в Telegram</a>
          </div>
        </Dialog>)}
    </div>
  );
}
void getNum;
