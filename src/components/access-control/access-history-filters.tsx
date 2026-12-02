"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, LoaderCircle, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ACCESS_DECISIONS,
  ACCESS_DECISION_LABELS,
  ACCESS_METHOD_LABELS,
  ACCESS_METHODS,
} from "@/types/domain";

type AccessHistoryFiltersProps = {
  initialQuery: string;
  initialDecision: string;
  initialMethod: string;
  initialFrom: string;
  initialTo: string;
  error?: string | null;
};

type FilterValues = {
  query: string;
  decision: string;
  method: string;
  from: string;
  to: string;
};

export function AccessHistoryFilters({
  initialQuery,
  initialDecision,
  initialMethod,
  initialFrom,
  initialTo,
  error,
}: AccessHistoryFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState<FilterValues>({
    query: initialQuery,
    decision: initialDecision,
    method: initialMethod,
    from: initialFrom,
    to: initialTo,
  });

  function navigate(next: FilterValues) {
    const params = new URLSearchParams();

    if (next.query.trim()) {
      params.set("q", next.query.trim());
    }

    if (next.decision !== "all") {
      params.set("decision", next.decision);
    }

    if (next.method !== "all") {
      params.set("method", next.method);
    }

    if (next.from) {
      params.set("from", next.from);
    }

    if (next.to) {
      params.set("to", next.to);
    }

    const search = params.toString();
    startTransition(() => {
      router.push(
        search
          ? `/dashboard/access-history?${search}`
          : "/dashboard/access-history",
      );
    });
  }

  function update(next: Partial<FilterValues>) {
    setValues((current) => ({ ...current, ...next }));
  }

  function updateAndNavigate(next: Partial<FilterValues>) {
    const merged = { ...values, ...next };
    setValues(merged);
    navigate(merged);
  }

  const hasFilters =
    values.query.trim() !== "" ||
    values.decision !== "all" ||
    values.method !== "all" ||
    values.from !== "" ||
    values.to !== "";

  function clearFilters() {
    setValues({
      query: "",
      decision: "all",
      method: "all",
      from: "",
      to: "",
    });
    startTransition(() => {
      router.push("/dashboard/access-history");
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        navigate(values);
      }}
      className="rounded-xl border border-border bg-card p-3 sm:p-4"
      role="search"
    >
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,11rem)_minmax(0,11rem)]">
        <div className="space-y-1.5">
          <Label htmlFor="access-search" className="text-xs">
            Buscar miembro
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="access-search"
              name="q"
              value={values.query}
              onChange={(event) => update({ query: event.target.value })}
              placeholder="Nombre o CI del miembro"
              className="h-9 pl-8"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="access-decision" className="text-xs">
            Resultado
          </Label>
          <Select
            value={values.decision}
            onValueChange={(value) => updateAndNavigate({ decision: value })}
          >
            <SelectTrigger id="access-decision" className="h-9 w-full">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los resultados</SelectItem>
              {ACCESS_DECISIONS.map((decision) => (
                <SelectItem key={decision} value={decision}>
                  {ACCESS_DECISION_LABELS[decision]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="access-method" className="text-xs">
            Método
          </Label>
          <Select
            value={values.method}
            onValueChange={(value) => updateAndNavigate({ method: value })}
          >
            <SelectTrigger id="access-method" className="h-9 w-full">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los métodos</SelectItem>
              {ACCESS_METHODS.map((method) => (
                <SelectItem key={method} value={method}>
                  {ACCESS_METHOD_LABELS[method]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="access-from" className="text-xs">
            Desde
          </Label>
          <Input
            id="access-from"
            name="from"
            type="date"
            value={values.from}
            max={values.to || undefined}
            onChange={(event) => update({ from: event.target.value })}
            className="h-9 w-full sm:w-40"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="access-to" className="text-xs">
            Hasta
          </Label>
          <Input
            id="access-to"
            name="to"
            type="date"
            value={values.to}
            min={values.from || undefined}
            onChange={(event) => update({ to: event.target.value })}
            className="h-9 w-full sm:w-40"
          />
        </div>

        <div className="flex flex-1 items-center gap-2 sm:justify-between">
          <p className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <CalendarRange className="size-3.5" aria-hidden="true" />
            Sin fechas: historial completo
          </p>

          <div className="flex items-center gap-2">
            <Button type="submit" className="h-9" disabled={isPending}>
              {isPending ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <Search aria-hidden="true" />
              )}
              Buscar
            </Button>
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                className="h-9"
                onClick={clearFilters}
                disabled={isPending}
              >
                <X aria-hidden="true" />
                Limpiar
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
