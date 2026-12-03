import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Download, FileBarChart2, ShieldAlert } from "lucide-react";

import { ReportChart } from "@/components/reports/report-chart";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportMetrics } from "@/components/reports/report-metrics";
import { ReportRanking } from "@/components/reports/report-ranking";
import { ReportSelector } from "@/components/reports/report-selector";
import { ReportTable } from "@/components/reports/report-table";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth/session";
import { formatISODate } from "@/lib/utils/date";
import {
  DEFAULT_REPORT_SLUG,
  reportSlugSchema,
  resolveReportRange,
} from "@/lib/validations/report";
import { getGymConfig } from "@/services/gym-config";
import { getReportData, ReportTooLargeError } from "@/services/reports";
import {
  REPORT_TABLE_ROW_LIMIT,
  type ReportData,
  type ReportSlug,
} from "@/types/reports";

export const instant = false;

export const metadata: Metadata = {
  title: "Reportes",
  description:
    "Informes operativos del gimnasio calculados con datos reales, con rango de fechas y exportación CSV.",
};

type ReportsPageProps = {
  searchParams: Promise<{
    report?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
};

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

/** Un reporte sin filas propias (p. ej. pagos por método) se considera vacío. */
function isReportEmpty(data: ReportData): boolean {
  if (data.table.total === 0) {
    return true;
  }

  if (
    data.distribution &&
    data.distribution.every((slice) => slice.value === 0)
  ) {
    return true;
  }

  return false;
}

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  await connection();
  await requireAdmin();

  const params = await searchParams;
  const reportParam = firstValue(params.report).trim();
  const fromParam = firstValue(params.from).trim();
  const toParam = firstValue(params.to).trim();

  const parsedSlug = reportSlugSchema.safeParse(
    reportParam || DEFAULT_REPORT_SLUG,
  );
  const slug: ReportSlug = parsedSlug.success
    ? parsedSlug.data
    : DEFAULT_REPORT_SLUG;

  const config = await getGymConfig();
  const timezone = config?.timezone ?? "America/La_Paz";
  const resolved = resolveReportRange(
    { from: fromParam, to: toParam },
    timezone,
  );
  const range = resolved.range;

  let data: ReportData | null = null;
  let tooLargeMessage: string | null = null;

  if (!resolved.error) {
    try {
      data = await getReportData(slug, range);
    } catch (error) {
      if (error instanceof ReportTooLargeError) {
        tooLargeMessage = error.message;
      } else {
        throw error;
      }
    }
  }

  const canExport = !resolved.error && tooLargeMessage === null;
  const exportHref = `/api/reports/${slug}/export?from=${encodeURIComponent(
    range.from,
  )}&to=${encodeURIComponent(range.to)}`;
  const disabledReason = resolved.error
    ? "Corrige el rango de fechas para exportar."
    : (tooLargeMessage ?? undefined);

  const visibleTable = data
    ? {
        ...data.table,
        rows: data.table.rows.slice(0, REPORT_TABLE_ROW_LIMIT),
      }
    : null;
  const empty = data ? isReportEmpty(data) : false;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reportes"
        description="Analiza la operación del gimnasio con datos reales. Los importes se calculan solo con pagos confirmados y el rango se aplica en la zona horaria del gimnasio."
      >
        {canExport ? (
          <Button asChild variant="outline">
            <a href={exportHref}>
              <Download aria-hidden="true" />
              Exportar CSV
            </a>
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled
            title={disabledReason}
            aria-disabled="true"
          >
            <Download aria-hidden="true" />
            Exportar CSV
          </Button>
        )}
      </PageHeader>

      <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <ReportSelector value={slug} from={fromParam} to={toParam} />
          <ReportFilters
            report={slug}
            initialFrom={fromParam}
            initialTo={toParam}
            error={resolved.error}
          />
        </div>
      </div>

      {resolved.error ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <p className="font-semibold">Rango de fechas inválido</p>
          <p className="mt-1 text-xs leading-relaxed">{resolved.error}</p>
          <p className="mt-2 text-xs leading-relaxed">
            No se ejecutó la consulta. Corrige las fechas o pulsa «Limpiar» para
            volver al rango por defecto.
          </p>
        </div>
      ) : tooLargeMessage ? (
        <EmptyState
          icon={ShieldAlert}
          title="El reporte supera el límite de filas"
          description={`${tooLargeMessage}. Acota el rango de fechas para consultarlo y exportarlo.`}
          action={
            <Button asChild variant="outline">
              <Link href={`/dashboard/reports?report=${slug}`}>
                Volver al rango por defecto
              </Link>
            </Button>
          }
        />
      ) : data ? (
        <>
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold">{data.title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {data.description}
            </p>
            {slug === "class-attendance" ? (
              <p className="text-xs text-muted-foreground">
                Las sesiones de hoy aún no asistidas cuentan como confirmadas.
              </p>
            ) : null}
          </div>

          {empty ? (
            <EmptyState
              icon={FileBarChart2}
              title="Sin datos para este reporte"
              description={`No hay registros de «${data.title}» entre ${formatISODate(
                range.from,
              )} y ${formatISODate(range.to)}. Prueba con otro rango de fechas.`}
              action={
                <Button asChild variant="outline">
                  <Link href={`/dashboard/reports?report=${slug}`}>
                    Limpiar fechas
                  </Link>
                </Button>
              }
            />
          ) : (
            <>
              <ReportMetrics metrics={data.metrics} />

              {data.series ? (
                <section
                  className="rounded-xl border border-border bg-card p-3 sm:p-4"
                  aria-label="Evolución del reporte"
                >
                  <h2 className="text-sm font-semibold">Evolución</h2>
                  <ReportChart
                    series={data.series}
                    format={data.seriesFormat ?? "integer"}
                  />
                </section>
              ) : null}

              {data.distribution ? (
                <section
                  className="rounded-xl border border-border bg-card p-3 sm:p-4"
                  aria-label="Distribución del reporte"
                >
                  <h2 className="text-sm font-semibold">Distribución</h2>
                  <ReportChart
                    distribution={data.distribution}
                    format={data.distributionFormat ?? "integer"}
                  />
                </section>
              ) : null}

              {data.ranking ? (
                <ReportRanking ranking={data.ranking} timezone={timezone} />
              ) : null}

              {visibleTable ? (
                <ReportTable table={visibleTable} timezone={timezone} />
              ) : null}
            </>
          )}
        </>
      ) : null}

      {!resolved.error ? (
        <p className="text-xs text-muted-foreground">
          Rango consultado: {formatISODate(range.from)} –{" "}
          {formatISODate(range.to)} · zona {timezone}. La tabla muestra hasta{" "}
          {REPORT_TABLE_ROW_LIMIT} filas; el CSV incluye todas.
        </p>
      ) : null}
    </div>
  );
}
