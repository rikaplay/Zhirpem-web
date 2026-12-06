"use client";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";

/**
 * Рисует детей прямо в <body>. Полноэкранные слои (комментарии, диалоги) не должны зависеть от того,
 * в каком слое наложения лежит их родитель: иначе нижняя панель (z-30) и кнопка «+» перекрывают
 * их нижнюю часть, где как раз поле ввода. Рендер синхронный, поэтому ref'ы внутри доступны сразу.
 */
export function Portal({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
