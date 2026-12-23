import { Skeleton } from "@/components/ui/Skeleton";
import { HOME_GRID } from "./layout";

export function HomeSkeleton() {
  return (
    <main className={HOME_GRID} aria-busy>
      <span className="sr-only" role="status">Loading your pet</span>
      <Skeleton className="h-[52dvh] min-h-80 rounded-[2rem] lg:h-auto lg:min-h-[34rem]" />
      <Skeleton className="h-96 rounded-[2rem] lg:h-auto" />
    </main>
  );
}
