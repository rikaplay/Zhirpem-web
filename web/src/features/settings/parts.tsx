"use client";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { vibrate } from "@/lib/prefs";

export function ScreenHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <header className="flex shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
      <button onClick={onBack} aria-label="Назад" className="tap rounded-full p-3"><Icon name="back" size={24} /></button>
      <h1 className="flex-1 text-xl font-bold">{title}</h1>{right}
    </header>
  );
}
export const Section = ({ title }: { title: string }) => <h2 className="mb-2 mt-6 pl-2 text-sm font-bold text-primary">{title}</h2>;
export const Group = ({ children }: { children: React.ReactNode }) => <div className="overflow-hidden rounded-[20px] bg-surface">{children}</div>;
const Divider = () => <hr className="mx-4 border-fg/5" />;

export function IconBox({ icon, color }: { icon: string; color: string }) {
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: color }}><Icon name={icon} size={22} /></span>;
}
export function Item({ icon, color, title, subtitle, trailing, onClick, danger }: { icon: string; color: string; title: string; subtitle?: string; trailing?: string; onClick: () => void; danger?: boolean }) {
  return (<>
    <button onClick={() => { vibrate(8); onClick(); }} className="flex w-full items-center gap-4 px-4 py-3 text-left active:bg-fg/5">
      <IconBox icon={icon} color={color} />
      <span className="min-w-0 flex-1"><span className={cn("block text-base font-medium", danger && "text-danger")}>{title}</span>{subtitle && <span className="block truncate text-xs text-fg/55">{subtitle}</span>}</span>
      {trailing && <span className="text-sm text-fg/60">{trailing}</span>}
      <Icon name="back" size={16} className="rotate-180 text-fg/30" />
    </button><Divider />
  </>);
}
export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={checked} disabled={disabled} onClick={() => { vibrate(15); onChange(!checked); }}
      className={cn("h-8 w-[52px] shrink-0 rounded-full p-1 transition-colors disabled:opacity-40", checked ? "bg-primary" : "bg-fg/30")}>
      <span className="block h-6 w-6 rounded-full bg-white shadow transition-transform duration-200" style={{ transform: checked ? "translateX(20px)" : "none" }} />
    </button>
  );
}
export function SwitchItem({ icon, color, title, subtitle, checked, onChange, children }: { icon: string; color: string; title: string; subtitle?: string; checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  return (<>
    <div className="flex items-center gap-4 px-4 py-3"><IconBox icon={icon} color={color} />
      <span className="min-w-0 flex-1"><span className="block text-base font-medium">{title}</span>{subtitle && <span className="block text-xs text-fg/55">{subtitle}</span>}</span>
      <Toggle checked={checked} onChange={onChange} /></div>
    {children && <div className="pb-3 pl-[72px] pr-4 animate-fade-in">{children}</div>}<Divider />
  </>);
}
export function Slider({ value, min, max, step, onChange }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return <input type="range" min={min} max={max} step={step ?? 0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[rgb(var(--primary))]" />;
}
export function RadioRow({ checked, label, onClick }: { checked: boolean; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left">
      <span className="flex h-5 w-5 items-center justify-center rounded-full border-2" style={{ borderColor: checked ? "rgb(var(--primary))" : "rgb(var(--on-surface) / .5)" }}>{checked && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}</span>{label}
    </button>
  );
}
