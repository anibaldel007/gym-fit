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
import { BOOKING_STATUS_LABELS, BOOKING_STATUSES } from "@/types/domain";
import type { ClassCatalogItem } from "@/types/classes";

type BookingsFiltersProps = {
  initialQuery: string;
  initialClassId: string;
  initialStatus: string;
  initialFrom: string;
  initialTo: string;
  classes: ClassCatalogItem[];
  error?: string | null;
};

type FilterValues = {
  query: string;
  classId: string;
  status: string;
  from: string;
  to: string;
};

export function BookingsFilters({
  initialQuery,
  initialClassId,
  initialStatus,
  initialFrom,
  initialTo,
  classes,
  error,
}: BookingsFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState<FilterValues>({
    query: initialQuery,
    classId: initialClassId,
    status: initialStatus,
    from: initialFrom,
    to: initialTo,
  });

  function navigate(next: FilterValues) {
    const params = new URLSearchParams();

    if (next.query.trim()) {
      params.set("q", next.query.trim());
    }

    if (next.classId !== "all") {
      params.set("class", next.classId);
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
        search ? `/dashboard/bookings?${search}` : "/dashboard/bookings",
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
    values.classId !== "all" ||
    values.status !== "all" ||
    values.from !== "" ||
    values.to !== "";

  function clearFilters() {
    setValues({
      query: "",
      classId: "all",
      status: "all",
      from: "",
      to: "",
    });
    startTransition(() => {
      router.push("/dashboard/bookings");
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
          <Label htmlFor="booking-search" className="text-xs">
            Buscar miembro
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="booking-search"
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
          <Label htmlFor="booking-class" className="text-xs">
            Clase
          </Label>
          <Select
            value={values.classId}
            onValueChange={(value) => updateAndNavigate({ classId: value })}
          >
            <SelectTrigger id="booking-class" className="h-9 w-full">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las clases</SelectItem>
              {classes.map((gymClass) => (
                <SelectItem key={gymClass.id} value={gymClass.id}>
                  {gymClass.name}
                  {gymClass.isActive ? "" : " (inactiva)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="booking-status" className="text-xs">
            Estado
          </Label>
          <Select
            value={values.status}
            onValueChange={(value) => updateAndNavigate({ status: value })}
          >
            <SelectTrigger id="booking-status" className="h-9 w-full">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              {BOOKING_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {BOOKING_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="booking-from" className="text-xs">
            Desde
          </Label>
          <Input
            id="booking-from"
            name="from"
            type="date"
            value={values.from}
            max={values.to || undefined}
            onChange={(event) => update({ from: event.target.value })}
            className="h-9 w-full sm:w-40"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="booking-to" className="text-xs">
            Hasta
          </Label>
          <Input
            id="booking-to"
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
            Sin fechas: hoy y los próximos 29 días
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
