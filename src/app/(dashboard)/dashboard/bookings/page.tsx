import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarX2, SearchX } from "lucide-react";
import { z } from "zod";

import { BookingsFilters } from "@/components/bookings/bookings-filters";
import { BookingsTable } from "@/components/bookings/bookings-table";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/session";
import { isValidISODate } from "@/lib/validations/class";
import {
  bookingFiltersSchema,
  bookingStatusFilterSchema,
} from "@/lib/validations/booking";
import { BOOKINGS_PAGE_SIZE, getBookingsPage } from "@/services/bookings";
import { getClassesCatalog } from "@/services/classes";
import type { BookingListFilters } from "@/types/bookings";

export const instant = false;

export const metadata: Metadata = {
  title: "Reservas",
  description: "Listado de reservas de clases con filtros y acciones.",
};

type BookingsPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    class?: string | string[];
    status?: string | string[];
    from?: string | string[];
    to?: string | string[];
    page?: string | string[];
  }>;
};

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function parsePage(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export default async function BookingsPage({
  searchParams,
}: BookingsPageProps) {
  await connection();
  await requireUser();
  const params = await searchParams;

  const queryParam = firstValue(params.q);
  const classParam = firstValue(params.class);
  const statusParam = firstValue(params.status);
  const fromParam = firstValue(params.from);
  const toParam = firstValue(params.to);
  const pageParam = firstValue(params.page);

  const parsed = bookingFiltersSchema.safeParse({
    query: queryParam,
    classId: classParam || "all",
    status: statusParam || "all",
    from: fromParam,
    to: toParam,
    page: pageParam || "1",
  });

  const filters: BookingListFilters = parsed.success
    ? parsed.data
    : {
        query: queryParam.trim().slice(0, 120),
        classId: z.uuid().safeParse(classParam).success ? classParam : "all",
        status: bookingStatusFilterSchema.safeParse(statusParam).data ?? "all",
        from: isValidISODate(fromParam) ? fromParam : "",
        to: isValidISODate(toParam) ? toParam : "",
        page: parsePage(pageParam),
      };

  const fieldErrors = parsed.success
    ? null
    : z.flattenError(parsed.error).fieldErrors;
  const filterError = fieldErrors
    ? (fieldErrors.to?.[0] ??
      fieldErrors.from?.[0] ??
      fieldErrors.query?.[0] ??
      "Revisa los filtros aplicados.")
    : null;

  const [result, classes] = await Promise.all([
    getBookingsPage(filters),
    getClassesCatalog(),
  ]);

  const hasFilters =
    filters.query !== "" ||
    filters.classId !== "all" ||
    filters.status !== "all" ||
    filters.from !== "" ||
    filters.to !== "";

  const start =
    result.total === 0 ? 0 : (result.page - 1) * BOOKINGS_PAGE_SIZE + 1;
  const end = Math.min(result.page * BOOKINGS_PAGE_SIZE, result.total);

  function buildHref(page: number): string {
    const search = new URLSearchParams();

    if (filters.query) {
      search.set("q", filters.query);
    }

    if (filters.classId !== "all") {
      search.set("class", filters.classId);
    }

    if (filters.status !== "all") {
      search.set("status", filters.status);
    }

    if (filters.from) {
      search.set("from", filters.from);
    }

    if (filters.to) {
      search.set("to", filters.to);
    }

    if (page > 1) {
      search.set("page", String(page));
    }

    const query = search.toString();
    return query ? `/dashboard/bookings?${query}` : "/dashboard/bookings";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reservas"
        description="Consulta las reservas de clases por miembro, clase, estado y fecha. Registra asistencia o cancela una reserva desde aquí."
      />

      <BookingsFilters
        initialQuery={filters.query}
        initialClassId={filters.classId}
        initialStatus={filters.status}
        initialFrom={filters.from}
        initialTo={filters.to}
        classes={classes}
        error={filterError}
      />

      {!hasFilters ? (
        <p className="text-xs text-muted-foreground">
          Sin un rango de fechas se muestran las reservas de hoy y los próximos
          29 días. Usa «Desde» y «Hasta» para consultar otro período.
        </p>
      ) : null}

      {result.items.length === 0 ? (
        <EmptyState
          icon={hasFilters ? SearchX : CalendarX2}
          title={hasFilters ? "Sin resultados" : "Todavía no hay reservas"}
          description={
            hasFilters
              ? "Ninguna reserva coincide con la búsqueda o los filtros aplicados. Prueba con otros criterios o amplía el rango de fechas."
              : "Las reservas se registran desde el detalle de una sesión, en la pestaña «Calendario» de Clases."
          }
          action={
            hasFilters ? (
              <Button asChild variant="outline">
                <Link href="/dashboard/bookings">Limpiar filtros</Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link href="/dashboard/classes">Ir a clases</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <BookingsTable bookings={result.items} />

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              Mostrando {start}–{end} de {result.total}{" "}
              {result.total === 1 ? "reserva" : "reservas"}
            </p>

            <div className="flex items-center gap-2">
              {result.page > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={buildHref(result.page - 1)}>Anterior</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Anterior
                </Button>
              )}
              <span className="text-xs tabular-nums text-muted-foreground">
                Página {result.page} de {result.totalPages}
              </span>
              {result.page < result.totalPages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={buildHref(result.page + 1)}>Siguiente</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Siguiente
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
