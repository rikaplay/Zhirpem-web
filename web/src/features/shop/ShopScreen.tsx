"use client";
import { useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { POINTS_PER_LEVEL } from "@/lib/reputation";
import { BANNERS, FRAMES, RARITY, type AvatarFrame, type Rarity, type ShopBanner } from "@/lib/shopData";
import { PURCHASE_MESSAGE, buyBanner, buyFrame, equipBanner, equipFrame } from "@/lib/shop";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { FramedAvatar } from "./AvatarFrame";
import { ShopBannerArt } from "./ShopBannerArt";

const STEPS = [
  ["🛍️", "Добро пожаловать в магазин!", "Здесь очки репутации можно потратить на украшения для профиля. Сейчас доступны рамки для аватарки и баннеры профиля, дальше будет больше."],
  ["⭐", "Чем платить", "Платите очками репутации: их дают за ежедневный вход, посты, комментарии и лайки. Покупка уменьшает ваши очки, а вместе с ними может снизиться и уровень репутации."],
  ["💎", "Редкость и цена", "Чем реже предмет, тем он дороже:\n• Обычный (серый)\n• Необычный (синий)\n• Редкий (зелёный)\n• Эпический (фиолетовый)\n• Легендарный (оранжевый)"],
  ["🚫", "Важное условие", "Если ваша репутация отрицательная, покупать предметы нельзя. Сначала выйдите в плюс, а потом возвращайтесь за покупками."],
  ["🖼️", "Как надеть", "Купленная рамка или баннер надеваются сразу. Сменить или снять их можно в магазине в любой момент, а увидят их все в вашем профиле. Надетый баннер показывается вместо загруженного."],
];

function Tutorial({ onFinish }: { onFinish: () => void }) {
  const [i, setI] = useState(0); const last = i === STEPS.length - 1; const [emoji, title, text] = STEPS[i];
  return (
    <Dialog title={title} onDismiss={onFinish} actions={<>{!last && <Button variant="text" onClick={onFinish}>Пропустить</Button>}<Button variant="text" onClick={() => (last ? onFinish() : setI(i + 1))}>{last ? "Понятно!" : "Далее"}</Button></>}>
      <div className="text-center text-4xl">{emoji}</div>
      <p className="whitespace-pre-line text-[15px]">{text}</p>
      <div className="flex justify-center gap-1.5">{STEPS.map((_, k) => <span key={k} className="rounded-full transition-all" style={{ width: k === i ? 9 : 7, height: k === i ? 9 : 7, background: k === i ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .2)" }} />)}</div>
    </Dialog>
  );
}

export function ShopScreen({ me, onBack }: { me: string; onBack: () => void }) {
  const [points, setPoints] = useState(0); const [owned, setOwned] = useState<string[]>([]); const [ownedB, setOwnedB] = useState<string[]>([]);
  const [eqF, setEqF] = useState<string | null>(null); const [eqB, setEqB] = useState<string | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null); const [name, setName] = useState(""); const [bannerColor, setBannerColor] = useState("#808080");
  const [tab, setTab] = useState(0); const [rarity, setRarity] = useState<Rarity | null>(null);
  const [buyF, setBuyF] = useState<AvatarFrame | null>(null); const [buyB, setBuyB] = useState<ShopBanner | null>(null); const [tutorial, setTutorial] = useState(false);

  useEffect(() => { if (!localStorage.getItem("shop_tutorial_seen")) setTutorial(true); }, []);
  useEffect(() => onSnapshot(doc(db, "users", me), (s) => {
    const d = s.data(); if (!d) return;
    setPoints(d.reputationPoints ?? (d.reputation ?? 0) * POINTS_PER_LEVEL); setOwned(d.ownedFrames ?? []); setOwnedB(d.ownedBanners ?? []);
    setEqF(d.equippedFrame || null); setEqB(d.equippedBanner || null); setAvatar(d.avatarUrl ?? null); setName(d.name ?? me); setBannerColor(d.bannerColor ?? "#808080");
  }), [me]);

  const neg = points < 0;
  const frames = useMemo(() => FRAMES.filter((f) => !rarity || f.rarity === rarity), [rarity]);
  const banners = useMemo(() => BANNERS.filter((b) => !rarity || b.rarity === rarity), [rarity]);
  const finishTutorial = () => { localStorage.setItem("shop_tutorial_seen", "1"); setTutorial(false); };
  const confirm = async (kind: "frame" | "banner") => {
    const id = kind === "frame" ? buyF!.id : buyB!.id; const nm = kind === "frame" ? buyF!.name : buyB!.name;
    kind === "frame" ? setBuyF(null) : setBuyB(null);
    const r = await (kind === "frame" ? buyFrame(me, id) : buyBanner(me, id));
    toast(r === "OK" ? `Куплено и надето: ${nm}` : PURCHASE_MESSAGE[r]);
  };

  const Action = ({ isOwned, equipped, price, color, onEquip, onUnequip, onBuy }: { isOwned: boolean; equipped: boolean; price: number; color: string; onEquip: () => void; onUnequip: () => void; onBuy: () => void }) => (
    <div className="mt-2.5">
      {equipped ? <button onClick={onUnequip} className="tap rounded-[14px] border border-fg/30 px-3.5 py-1.5 text-sm font-medium text-primary">Снять</button>
        : isOwned ? <button onClick={onEquip} className="tap rounded-[14px] bg-primary px-3.5 py-1.5 text-sm font-medium text-onprimary">Надеть</button>
        : <button onClick={onBuy} className="tap flex items-center gap-1.5 rounded-[14px] px-3.5 py-1.5 text-sm font-bold text-white" style={{ background: color }}>{neg && <Icon name="lock" size={14} />}{price} очков</button>}
      {!isOwned && !neg && points < price && <div className="mt-1 text-xs text-fg/50">Не хватает {price - points}</div>}
    </div>
  );
  const Badge = ({ r }: { r: Rarity }) => <span className="rounded-lg px-2 py-0.5 text-[11px] font-bold" style={{ background: `${RARITY[r].color}26`, color: RARITY[r].color }}>{RARITY[r].title}</span>;

  return (
    <div className="flex h-full flex-col bg-bg">
      {tutorial && <Tutorial onFinish={finishTutorial} />}
      {buyF && <Dialog title={`Купить «${buyF.name}»?`} onDismiss={() => setBuyF(null)} actions={<><Button variant="text" onClick={() => setBuyF(null)}>Отмена</Button><Button variant="text" onClick={() => confirm("frame")}>Купить</Button></>}>
        <p>Будет списано {buyF.price} очков репутации. Останется {points - buyF.price}. Уровень репутации может понизиться.</p></Dialog>}
      {buyB && <Dialog title={`Купить баннер «${buyB.name}»?`} onDismiss={() => setBuyB(null)} actions={<><Button variant="text" onClick={() => setBuyB(null)}>Отмена</Button><Button variant="text" onClick={() => confirm("banner")}>Купить</Button></>}>
        <p>Будет списано {buyB.price} очков репутации. Останется {points - buyB.price}. Уровень репутации может понизиться. Пока баннер надет, он показывается вместо вашего загруженного баннера.</p></Dialog>}
      <header className="flex shrink-0 items-center gap-1 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
        <h1 className="flex-1 text-xl font-bold">Магазин</h1>
        <button onClick={() => setTutorial(true)} aria-label="Как это работает" className="tap rounded-full p-3 text-fg/70"><span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-current text-sm font-bold">?</span></button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-20">
        <div className={cn("rounded-[20px] p-4", neg ? "bg-[var(--error-container)]" : "bg-fg/[.07]")}>
          <div className="text-[13px] text-fg/60">Ваш баланс</div>
          <div className="text-2xl font-extrabold">{points} очков репутации</div>
          {neg && <p className="mt-2 text-[13px]">У вас отрицательная репутация, поэтому покупки недоступны. Набирайте очки (посты, комментарии, ежедневный вход), чтобы выйти в плюс.</p>}
        </div>
        <div className="flex gap-2">
          {[`Рамки (${FRAMES.length})`, `Баннеры (${BANNERS.length})`].map((l, i) => (
            <button key={l} onClick={() => setTab(i)} className={cn("rounded-lg border px-3.5 py-1.5 text-sm", tab === i ? "border-transparent bg-primary/25" : "border-fg/25")}>{l}</button>
          ))}
        </div>
        <h2 className="pt-1 text-lg font-bold">{tab === 0 ? "Рамки для аватарки" : "Баннеры профиля"}</h2>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          <button onClick={() => setRarity(null)} className={cn("shrink-0 rounded-lg border px-3 py-1 text-[13px]", !rarity ? "border-transparent bg-primary/25" : "border-fg/25")}>Все</button>
          {(Object.keys(RARITY) as Rarity[]).map((r) => (
            <button key={r} onClick={() => setRarity(rarity === r ? null : r)} className="shrink-0 rounded-lg border px-3 py-1 text-[13px]"
              style={rarity === r ? { background: `${RARITY[r].color}40`, color: RARITY[r].color, borderColor: "transparent" } : { borderColor: "rgb(var(--on-surface) / .25)" }}>{RARITY[r].title}</button>
          ))}
        </div>

        {tab === 0 && frames.map((f) => (
          <div key={f.id} className="flex items-center gap-3.5 rounded-[20px] bg-surface p-3.5" style={{ border: `1.5px solid ${RARITY[f.rarity].color}99` }}>
            <FramedAvatar size={84} src={avatar} fallback={name || me} frameId={f.id} bannerColor={bannerColor} />
            <div className="min-w-0 flex-1">
              <div className="text-base font-bold">{f.name}</div><div className="mt-1"><Badge r={f.rarity} /></div>
              <p className="mt-1.5 text-[13px] text-fg/60">{f.description}</p>
              <Action isOwned={owned.includes(f.id)} equipped={eqF === f.id} price={f.price} color={RARITY[f.rarity].color}
                onEquip={() => void equipFrame(me, f.id)} onUnequip={() => void equipFrame(me, null)} onBuy={() => (neg ? toast(PURCHASE_MESSAGE.NEGATIVE_REPUTATION) : setBuyF(f))} />
            </div>
          </div>
        ))}
        {tab === 1 && banners.map((b) => (
          <div key={b.id} className="rounded-[20px] bg-surface p-3.5" style={{ border: `1.5px solid ${RARITY[b.rarity].color}99` }}>
            <div className="relative h-24 overflow-hidden rounded-2xl"><ShopBannerArt bannerId={b.id} /></div>
            <div className="mt-2.5 flex items-center justify-between"><span className="text-base font-bold">{b.name}</span><Badge r={b.rarity} /></div>
            <p className="mt-1 text-[13px] text-fg/60">{b.description}</p>
            <Action isOwned={ownedB.includes(b.id)} equipped={eqB === b.id} price={b.price} color={RARITY[b.rarity].color}
              onEquip={() => void equipBanner(me, b.id)} onUnequip={() => void equipBanner(me, null)} onBuy={() => (neg ? toast(PURCHASE_MESSAGE.NEGATIVE_REPUTATION) : setBuyB(b))} />
          </div>
        ))}
        <p className="py-3 text-center text-[13px] text-fg/50">Скоро в магазине появятся новые предметы</p>
      </div>
    </div>
  );
}
