import { Trophy } from "lucide-react";

import { ReportTable } from "@/components/reports/report-table";
import type { ReportTable as ReportTableData } from "@/types/reports";

type ReportRankingProps = {
  ranking: ReportTableData;
  timezone: string;
};

export function ReportRanking({ ranking, timezone }: ReportRankingProps) {
  return (
    <section className="space-y-2" aria-label="Ranking de ingresos">
      <div className="flex items-center gap-2">
        <Trophy className="size-4 text-brand" aria-hidden="true" />
        <h2 className="text-sm font-semibold">Ranking top 10 por ingresos</h2>
      </div>
      <ReportTable table={ranking} timezone={timezone} />
    </section>
  );
}
