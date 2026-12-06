"use client";
import { useState } from "react";
import { Icon } from "./Icon";
import { Dialog } from "./Dialog";
import { Button } from "./Button";

/** VerifiedBadge: синяя галочка и жёлтая звезда, по нажатию — пояснение */
export function VerifiedBadge({ blue, yellow }: { blue?: boolean; yellow?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  if (!blue && !yellow) return null;
  return (
    <span className="inline-flex items-center gap-1">
      {text && (
        <Dialog title="" onDismiss={() => setText(null)} actions={<Button variant="text" onClick={() => setText(null)}>Понятно</Button>}>
          <p className="whitespace-pre-line text-center">{text}</p>
        </Dialog>
      )}
      {blue && (
        <button aria-label="Blue Check" onClick={(e) => { e.stopPropagation(); setText("Это синяя галочка: знак, подтверждающий что пользователь с которым вы общаетесь — подтвердил свою личность кружком в Telegram. Чтобы сделать также — обратитесь в сообщения Telegram канала Жирпем-1.\n\nhttps://t.me/+M0X7pUKnlKs0NWNi"); }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#0000FF"><path d="M23 12l-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.5 6.71 4.69 3.1 5.5l.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12zm-12.91 4.72l-3.8-3.81 1.48-1.48 2.32 2.33 5.85-5.87 1.48 1.48-7.33 7.35z" /></svg>
        </button>
      )}
      {yellow && (
        <button aria-label="Yellow Check" style={{ color: "#FFD700" }} onClick={(e) => { e.stopPropagation(); setText("Это желтая галочка. Она обозначает участника команды Жирпем-1. Получить ее можно только одним способом — быть постоянным участником команды Жирпем-1."); }}>
          <Icon name="star" bold size={18} />
        </button>
      )}
    </span>
  );
}
