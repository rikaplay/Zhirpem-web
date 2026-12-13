import { EmptyState } from "@/components/ui/States";

export default function NotFound() {
  return <div className="flex min-h-[100dvh] items-center justify-center bg-bg text-fg"><EmptyState icon="search" title="Страница не найдена" text="Проверьте адрес или вернитесь в ленту" /></div>;
}
