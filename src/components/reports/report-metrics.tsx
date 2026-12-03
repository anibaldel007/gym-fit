import type { ReportMetric } from "@/types/reports";

type ReportMetricsProps = {
  metrics: ReportMetric[];
};

export function ReportMetrics({ metrics }: ReportMetricsProps) {
  if (metrics.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => (
        <div
          key={metric.label}
          className="rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(15,15,15,0.04)]"
        >
          <p className="truncate text-xs font-medium text-muted-foreground">
            {metric.label}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
            {metric.value}
          </p>
          {metric.hint ? (
            <p className="mt-2 text-[0.7rem] leading-relaxed text-muted-foreground">
              {metric.hint}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
