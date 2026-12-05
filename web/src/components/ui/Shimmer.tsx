import { cn } from "@/lib/cn";
export const Shimmer = ({ className }: { className?: string }) => <div className={cn("shimmer rounded-xl", className)} />;

/** ShimmerPostItem: заглушка поста при загрузке */
export function ShimmerPostItem() {
  return (
    <div className="mx-4 rounded-3xl bg-surface p-5">
      <div className="flex gap-3">
        <Shimmer className="h-[46px] w-[46px] !rounded-full" />
        <div className="flex-1 space-y-2"><Shimmer className="h-4 w-1/3" /><Shimmer className="h-3 w-1/4" /></div>
      </div>
      <Shimmer className="mt-4 h-4 w-full" /><Shimmer className="mt-2 h-4 w-4/5" /><Shimmer className="mt-4 h-40 w-full" />
    </div>
  );
}
