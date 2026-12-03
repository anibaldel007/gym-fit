"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, LoaderCircle, RotateCcw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ReportSlug } from "@/types/reports";

type ReportFiltersProps = {
  report: ReportSlug;
  initialFrom: string;
  initialTo: string;
  error?: string | null;
};

export function ReportFilters({
  report,
  initialFrom,
  initialTo,
  error,
}: ReportFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  const hasCustomRange = from !== "" || to !== "";

  function navigate(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams({ report });

    if (nextFrom) {
      params.set("from", nextFrom);
    }

    if (nextTo) {
      params.set("to", nextTo);
    }

    startTransition(() => {
      router.push(`/dashboard/reports?${params.toString()}`);
    });
  }

  function clearRange() {
    setFrom("");
    setTo("");
    navigate("", "");
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        navigate(from, to);
      }}
      className="flex-1 space-y-3"
      role="search"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="report-from" className="text-xs">
            Desde
          </Label>
          <Input
            id="report-from"
            name="from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
            className="h-9 w-full sm:w-40"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="report-to" className="text-xs">
            Hasta
          </Label>
          <Input
            id="report-to"
            name="to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
            className="h-9 w-full sm:w-40"
          />
        </div>

        <div className="flex items-center gap-2 sm:ml-auto">
          <Button type="submit" className="h-9" disabled={isPending}>
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Search aria-hidden="true" />
            )}
            Aplicar
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-9"
            onClick={clearRange}
            disabled={isPending || (!hasCustomRange && !error)}
          >
            <RotateCcw aria-hidden="true" />
            Limpiar
          </Button>
        </div>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarRange className="size-3.5" aria-hidden="true" />
        {hasCustomRange
          ? "El rango es inclusivo y no puede superar 366 días."
          : "Sin fechas: se aplican los últimos 30 días del gimnasio."}
      </p>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
