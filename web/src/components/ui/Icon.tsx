import { ICONS } from "./iconData";

/** Порт SolarIcons.get(name, bold): линия 1.5 (bold 1.9 + заливка 22% у fillable). Неизвестное имя → «user» */
export function Icon({ name, bold = false, size = 24, className, style }:
  { name: string; bold?: boolean; size?: number; className?: string; style?: React.CSSProperties }) {
  const spec = ICONS[name] ?? ICONS.user;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} style={style} aria-hidden fill="none"
      stroke="currentColor" strokeWidth={bold ? 1.9 : 1.5} strokeLinecap="round" strokeLinejoin="round">
      {spec.paths.map((d, i) => <path key={i} d={d} fill={bold && spec.fillable ? "currentColor" : "none"} fillOpacity={bold && spec.fillable ? 0.22 : 0} />)}
    </svg>
  );
}
