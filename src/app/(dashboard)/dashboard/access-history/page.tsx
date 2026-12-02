import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  History,
  ScanLine,
  SearchX,
  UserRoundCheck,
  UserRoundX,
} from "lucide-react";
import { z } from "zod";

import { AccessHistoryFilters } from "@/components/access-control/access-history-filters";
import { AccessHistoryTable } from "@/components/access-control/access-history-table";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/session";
import { isValidISODate } from "@/lib/validations/class";
import {
  accessDecisionFilterSchema,
  accessHistoryFiltersSchema,
  accessMethodFilterSchema,
} from "@/lib/validations/access";
import { todayISO } from "@/lib/utils/date";
import {
  ACCESS_HISTORY_PAGE_SIZE,
  getAccessHistoryPage,
  getAccessStats,
} from "@/services/access";
import { getGymConfig } from "@/services/gym-config";
import type { AccessHistoryFilters as AccessHistoryFiltersValue } from "@/types/access";

export const instant = false;

export const metadata: Metadata = {
  title: "Historial de accesos",
  description:
    "Registro de intentos de ingreso al gimnasio con resultado, motivo, método y usuario responsable.",
};

type AccessHistoryPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    decision?: string | string[];
    method?: string | string[];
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

export default async function AccessHistoryPage({
  searchParams,
}: AccessHistoryPageProps) {
  await connection();
  await requireUser();
  const params = await searchParams;

  const queryParam = firstValue(params.q);
  const decisionParam = firstValue(params.decision);
  const methodParam = firstValue(params.method);
  const fromParam = firstValue(params.from);
  const toParam = firstValue(params.to);
  const pageParam = firstValue(params.page);

  const parsed = accessHistoryFiltersSchema.safeParse({
    query: queryParam,
    decision: decisionParam || "all",
    method: methodParam || "all",
    from: fromParam,
    to: toParam,
    page: pageParam || "1",
  });

  const filters: AccessHistoryFiltersValue = parsed.success
    ? parsed.data
    : {
        query: queryParam.trim().slice(0, 80),
        decision:
          accessDecisionFilterSchema.safeParse(decisionParam).data ?? "all",
        method: accessMethodFilterSchema.safeParse(methodParam).data ?? "all",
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

  const config = await getGymConfig();
  const timezone = config?.timezone ?? "America/La_Paz";
  const today = todayISO(timezone);

  const [result, stats] = await Promise.all([
    getAccessHistoryPage(filters),
    getAccessStats(today),
  ]);

  const hasFilters =
    filters.query !== "" ||
    filters.decision !== "all" ||
    filters.method !== "all" ||
    filters.from !== "" ||
    filters.to !== "";

  const start =
    result.total === 0 ? 0 : (result.page - 1) * ACCESS_HISTORY_PAGE_SIZE + 1;
  const end = Math.min(result.page * ACCESS_HISTORY_PAGE_SIZE, result.total);

  const todayLabel = new Intl.DateTimeFormat("es-BO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: timezone,
  }).format(new Date());

  function buildHref(page: number): string {
    const search = new URLSearchParams();

    if (filters.query) {
      search.set("q", filters.query);
    }

    if (filters.decision !== "all") {
      search.set("decision", filters.decision);
    }

    if (filters.method !== "all") {
      search.set("method", filters.method);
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
    return query
      ? `/dashboard/access-history?${query}`
      : "/dashboard/access-history";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Historial de accesos"
        description="Consulta cada intento de ingreso con su resultado, motivo, método de identificación y usuario responsable. Los registros se generan desde Control de acceso."
      >
        <Button asChild>
          <Link href="/dashboard/access-control">
            <ScanLine aria-hidden="true" />
            Ir a recepción
          </Link>
        </Button>
      </PageHeader>

      <section aria-label="Accesos de hoy">
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard
            label="Intentos de hoy"
            value={stats.total}
            hint={`${todayLabel} · zona ${timezone}`}
            icon={ScanLine}
            tone="neutral"
          />
          <StatCard
            label="Permitidos hoy"
            value={stats.allowed}
            hint="Ingresos autorizados"
            icon={UserRoundCheck}
            tone="info"
          />
          <StatCard
            label="Denegados hoy"
            value={stats.denied}
            hint="Intentos rechazados"
            icon={UserRoundX}
            tone="danger"
          />
        </div>
      </section>

      <AccessHistoryFilters
        initialQuery={filters.query}
        initialDecision={filters.decision}
        initialMethod={filters.method}
        initialFrom={filters.from}
        initialTo={filters.to}
        error={filterError}
      />

      <p className="text-xs text-muted-foreground">
        Los horarios se muestran en la zona horaria del gimnasio ({timezone}).
      </p>

      {result.items.length === 0 ? (
        <EmptyState
          icon={hasFilters ? SearchX : History}
          title={
            hasFilters ? "Sin resultados" : "Todavía no hay ingresos registrados"
          }
          description={
            hasFilters
              ? "Ningún intento de acceso coincide con la búsqueda o los filtros aplicados. Prueba con otros criterios o amplía el rango de fechas."
              : "Los intentos se registran automáticamente al verificar un CI en la pantalla de recepción."
          }
          action={
            hasFilters ? (
              <Button asChild variant="outline">
                <Link href="/dashboard/access-history">Limpiar filtros</Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link href="/dashboard/access-control">
                  Ir a control de acceso
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <AccessHistoryTable entries={result.items} timezone={timezone} />

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              Mostrando {start}–{end} de {result.total}{" "}
              {result.total === 1 ? "intento" : "intentos"}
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
