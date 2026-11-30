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
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "@/types/domain";

type PaymentsFiltersProps = {
  initialQuery: string;
  initialMethod: string;
  initialStatus: string;
  initialFrom: string;
  initialTo: string;
  error?: string | null;
};

type FilterValues = {
  query: string;
  method: string;
  status: string;
  from: string;
  to: string;
};

export function PaymentsFilters({
  initialQuery,
  initialMethod,
  initialStatus,
  initialFrom,
  initialTo,
  error,
}: PaymentsFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState<FilterValues>({
    query: initialQuery,
    method: initialMethod,
    status: initialStatus,
    from: initialFrom,
    to: initialTo,
  });

  function navigate(next: FilterValues) {
    const params = new URLSearchParams();

    if (next.query.trim()) {
      params.set("q", next.query.trim());
    }

    if (next.method !== "all") {
      params.set("method", next.method);
    }

    if (next.status !== "all") {
      params.set("status", next.status);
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
        search ? `/dashboard/payments?${search}` : "/dashboard/payments",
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
    values.method !== "all" ||
    values.status !== "all" ||
    values.from !== "" ||
    values.to !== "";

  function clearFilters() {
    setValues({
      query: "",
      method: "all",
      status: "all",
      from: "",
      to: "",
    });
    startTransition(() => {
      router.push("/dashboard/payments");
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
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,11rem)_minmax(0,10rem)]">
        <div className="space-y-1.5">
          <Label htmlFor="payment-search" className="text-xs">
            Buscar miembro
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="payment-search"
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
          <Label htmlFor="payment-method" className="text-xs">
            Método
          </Label>
          <Select
            value={values.method}
            onValueChange={(value) => updateAndNavigate({ method: value })}
          >
            <SelectTrigger id="payment-method" className="h-9 w-full">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los métodos</SelectItem>
              {PAYMENT_METHODS.map((method) => (
                <SelectItem key={method} value={method}>
                  {PAYMENT_METHOD_LABELS[method]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="payment-status" className="text-xs">
            Estado
          </Label>
          <Select
            value={values.status}
            onValueChange={(value) => updateAndNavigate({ status: value })}
          >
            <SelectTrigger id="payment-status" className="h-9 w-full">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              {PAYMENT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {PAYMENT_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="payment-from" className="text-xs">
            Desde
          </Label>
          <Input
            id="payment-from"
            name="from"
            type="date"
            value={values.from}
            max={values.to || undefined}
            onChange={(event) => update({ from: event.target.value })}
            className="h-9 w-full sm:w-40"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="payment-to" className="text-xs">
            Hasta
          </Label>
          <Input
            id="payment-to"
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
            Sin fechas: todos los pagos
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
