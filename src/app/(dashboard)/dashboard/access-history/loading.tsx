import { Skeleton } from "@/components/ui/skeleton";

export default function AccessHistoryLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="grid gap-3 lg:grid-cols-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
        <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row">
          <Skeleton className="h-14 w-full sm:w-40" />
          <Skeleton className="h-14 w-full sm:w-40" />
          <Skeleton className="h-9 w-28 sm:ml-auto" />
        </div>
      </div>

      <Skeleton className="h-4 w-72" />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Skeleton className="h-10 w-full rounded-none" />
        <div className="space-y-px p-3">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      </div>

      <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-56" />
      </div>
    </div>
  );
}
