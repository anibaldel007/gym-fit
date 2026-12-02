import { Skeleton } from "@/components/ui/skeleton";

export default function AccessControlLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-9 w-72" />
          </div>
          <Skeleton className="h-9 w-44" />
        </div>

        <Skeleton className="h-4 w-full max-w-2xl" />

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col items-center gap-6 rounded-xl border border-border p-5 sm:p-8">
            <Skeleton className="size-36 rounded-full sm:size-44" />
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-16 w-full max-w-sm" />
            <Skeleton className="h-12 w-full max-w-sm" />
          </div>

          <div className="space-y-3 rounded-xl border border-border p-5 sm:p-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-full" />
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {Array.from({ length: 12 }).map((_, index) => (
                <Skeleton key={index} className="h-14 rounded-lg sm:h-16" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
