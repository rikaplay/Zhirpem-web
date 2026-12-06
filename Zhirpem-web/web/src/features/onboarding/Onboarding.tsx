"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

// Тексты и порядок 1:1 из OnboardingActivity.kt
const PAGES = [
  { img: "/onboarding/1.jpg", title: "Удобная лента и посты", text: "Читайте публикации, следите за обновлениями друзей и будьте в курсе всех событий в единой интерактивной ленте." },
  { img: "/onboarding/2.jpg", title: "Личный профиль", text: "Настраивайте свой профиль, набирайте читателей и делитесь важными моментами своей жизни." },
  { img: "/onboarding/3.jpg", title: "Делитесь контентом", text: "Публикуйте мысли, прикрепляйте фото, видео, GIF-анимации и создавайте опросы в пару кликов." },
  { img: "/onboarding/4.jpg", title: "Личные чаты", text: "Общайтесь с друзьями тет-а-тет, отправляйте стикеры, медиафайлы и голосовые сообщения." },
  { img: "/onboarding/5.jpg", title: "Полная кастомизация", text: "Гибко настраивайте внешний вид: выбирайте акцентные цвета, темы оформления и эффект жидкого стекла под себя." },
];

export function Onboarding({ onFinish }: { onFinish: () => void }) {
  const [page, setPage] = useState(0);
  const pager = useRef<HTMLDivElement>(null);
  const last = page === PAGES.length - 1;

  const go = (i: number) => pager.current?.scrollTo({ left: i * pager.current.clientWidth, behavior: "smooth" });

  return (
    <div className="fixed inset-0 flex flex-col bg-[#121212] text-white">
      <div ref={pager} className="no-scrollbar flex flex-1 snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {PAGES.map((p) => (
          <section key={p.title} className="flex h-full w-full shrink-0 snap-center flex-col items-center justify-center p-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.img} alt="" className="min-h-0 w-full max-w-xs flex-1 rounded-3xl object-cover" style={{ aspectRatio: "9/16", maxHeight: "58dvh" }} />
            <h2 className="mt-8 text-center text-2xl font-bold">{p.title}</h2>
            <p className="mt-4 max-w-sm text-center text-base text-[#CCCCCC]">{p.text}</p>
          </section>
        ))}
      </div>
      <div className="flex flex-col items-center gap-5 px-8 pb-8 pt-2">
        <div className="flex gap-2">
          {PAGES.map((_, i) => (
            <span key={i} className="h-2 rounded-full bg-primary transition-all duration-300"
              style={{ width: i === page ? 20 : 8, opacity: i === page ? 1 : 0.35 }} />
          ))}
        </div>
        <Button onClick={() => (last ? onFinish() : go(page + 1))}>{last ? "Начать" : "Далее"}</Button>
      </div>
    </div>
  );
}
