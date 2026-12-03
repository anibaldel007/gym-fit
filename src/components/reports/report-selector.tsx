"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  REPORT_SLUGS,
  REPORT_TITLES,
  type ReportSlug,
} from "@/types/reports";

type ReportSelectorProps = {
  value: ReportSlug;
  /** Fechas actuales de la URL; se conservan al cambiar de reporte. */
  from: string;
  to: string;
};

export function ReportSelector({ value, from, to }: ReportSelectorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function navigate(next: string) {
    const params = new URLSearchParams({ report: next });

    if (from) {
      params.set("from", from);
    }

    if (to) {
      params.set("to", to);
    }

    startTransition(() => {
      router.push(`/dashboard/reports?${params.toString()}`);
    });
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor="report-select" className="text-xs">
        Reporte
      </Label>
      <div className="flex items-center gap-2">
        <Select value={value} onValueChange={navigate} disabled={isPending}>
          <SelectTrigger id="report-select" className="h-9 w-full sm:w-72">
            <SelectValue placeholder="Selecciona un reporte" />
          </SelectTrigger>
          <SelectContent>
            {REPORT_SLUGS.map((slug) => (
              <SelectItem key={slug} value={slug}>
                {REPORT_TITLES[slug]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isPending ? (
          <LoaderCircle
            className="size-4 shrink-0 animate-spin text-muted-foreground"
            aria-label="Cargando reporte"
          />
        ) : null}
      </div>
    </div>
  );
}
