"use client";
import { activateEnergySaver, deactivateEnergySaver, setEnergyAuto, setEnergyThreshold, useEnergy } from "@/lib/energy";
import { Button } from "@/components/ui/Button";
import { Slider, ScreenHeader, Toggle } from "./parts";

/** Порт EnergySaverScreen: авторежим по заряду, ручное включение, список того, что отключается */
export function EnergyScreen({ onBack }: { onBack: () => void }) {
  const e = useEnergy();
  const Row = ({ t, s }: { t: string; s: string }) => <div className="flex items-center justify-between py-2"><div><div className="font-semibold">{t}</div><div className="text-xs text-fg/50">{s}</div></div><Toggle checked disabled onChange={() => {}} /></div>;
  return (
    <div className="flex h-full flex-col bg-bg">
      <ScreenHeader title="Энергосбережение" onBack={onBack} />
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-24">
        <div className="rounded-[20px] p-5" style={{ background: e.active ? "rgb(var(--primary) / .2)" : "rgb(var(--on-surface) / .07)" }}>
          <div className="text-lg font-bold">{e.active ? "Режим энергосбережения активен" : "Обычный режим потребления"}</div>
          <div className="mt-1 text-sm text-fg/60">{e.level === null ? "Заряд батареи недоступен в этом браузере" : `Текущий заряд: ${e.level}%`}</div>
        </div>
        <h2 className="pt-2 text-sm font-bold text-primary">Автоматизация</h2>
        <div className="rounded-2xl bg-surface p-4">
          <div className="flex items-center justify-between"><div><div className="font-semibold">Автоэнергосбережение</div><div className="text-xs text-fg/50">Автоматическое управление питанием</div></div>
            <Toggle checked={e.auto} onChange={setEnergyAuto} disabled={e.level === null} /></div>
          {e.auto && e.level !== null && (<div className="mt-3 animate-fade-in"><div className="text-sm">Включать при заряде ≤ {e.threshold}%</div><Slider value={e.threshold} min={5} max={50} step={1} onChange={setEnergyThreshold} /></div>)}
        </div>
        <h2 className="pt-2 text-sm font-bold text-primary">Параметры экономии</h2>
        <div className="rounded-2xl bg-surface px-4 py-2">
          <Row t="Отключение эффекта стекла" s="Убирает размытие для экономии GPU" /><Row t="Переключение на тёмную тему" s="Экономит заряд на OLED-экранах" />
          <Row t="Отключение анимаций" s="Упрощает интерфейс для снижения нагрузки" /><Row t="Отключение персонализации" s="Использование стандартных цветов" />
        </div>
        <Button onClick={() => (e.active ? deactivateEnergySaver() : activateEnergySaver())} className={e.active ? "" : ""}>{e.active ? "Выключить принудительно" : "Включить сейчас"}</Button>
      </div>
    </div>
  );
}
