import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  CalendarCheck2,
  Clock3,
  ReceiptText,
  SearchX,
  Wallet,
} from "lucide-react";
import { z } from "zod";

import { StatCard } from "@/components/dashboard/stat-card";
import { PaymentCreateButton } from "@/components/payments/payment-create-button";
import { PaymentsFilters } from "@/components/payments/payments-filters";
import { PaymentsTable } from "@/components/payments/payments-table";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/session";
import { isValidISODate } from "@/lib/validations/class";
import {
  paymentFiltersSchema,
  paymentMethodFilterSchema,
  paymentStatusFilterSchema,
} from "@/lib/validations/payment";
import { formatCurrencyBs } from "@/lib/utils/format";
import {
  getActivePlanOptions,
  getPaymentsPage,
  getPaymentStats,
} from "@/services/payments";
import type { PaymentListFilters } from "@/types/payments";

export const instant = false;

export const metadata: Metadata = {
  title: "Pagos",
  description:
    "Registro y consulta de los pagos manuales del gimnasio en bolivianos.",
};

type PaymentsPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    method?: string | string[];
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

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export default async function PaymentsPage({
  searchParams,
}: PaymentsPageProps) {
  await connection();
  const user = await requireUser();
  const canManage = user.role === "admin";
  const params = await searchParams;

  const queryParam = firstValue(params.q);
  const methodParam = firstValue(params.method);
  const statusParam = firstValue(params.status);
  const fromParam = firstValue(params.from);
  const toParam = firstValue(params.to);
  const pageParam = firstValue(params.page);

  const parsed = paymentFiltersSchema.safeParse({
    query: queryParam,
    method: methodParam || "all",
    status: statusParam || "all",
    from: fromParam,
    to: toParam,
    page: pageParam || "1",
  });

  const filters: PaymentListFilters = parsed.success
    ? parsed.data
    : {
        query: queryParam.trim().slice(0, 120),
        method: paymentMethodFilterSchema.safeParse(methodParam).data ?? "all",
        status: paymentStatusFilterSchema.safeParse(statusParam).data ?? "all",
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

  const [result, stats, plans] = await Promise.all([
    getPaymentsPage(filters),
    getPaymentStats(),
    getActivePlanOptions(),
  ]);

  const hasFilters =
    filters.query !== "" ||
    filters.method !== "all" ||
    filters.status !== "all" ||
    filters.from !== "" ||
    filters.to !== "";

  const start =
    result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const end = Math.min(result.page * result.pageSize, result.total);

  function buildHref(page: number): string {
    const search = new URLSearchParams();

    if (filters.query) {
      search.set("q", filters.query);
    }

    if (filters.method !== "all") {
      search.set("method", filters.method);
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
    return query ? `/dashboard/payments?${query}` : "/dashboard/payments";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pagos"
        description="Registra y consulta los cobros manuales en bolivianos. Solo los pagos confirmados activan o renuevan una membresía."
      >
        <PaymentCreateButton plans={plans} />
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Cobrado hoy"
          value={formatCurrencyBs(stats.todayAmount)}
          hint={pluralize(stats.todayCount, "pago confirmado", "pagos confirmados")}
          icon={Wallet}
          tone="brand"
        />
        <StatCard
          label="Cobrado este mes"
          value={formatCurrencyBs(stats.monthAmount)}
          hint={pluralize(stats.monthCount, "pago confirmado", "pagos confirmados")}
          icon={CalendarCheck2}
          tone="info"
        />
        <StatCard
          label="Pendiente por cobrar"
          value={formatCurrencyBs(stats.pendingAmount)}
          hint={pluralize(stats.pendingCount, "pago pendiente", "pagos pendientes")}
          icon={Clock3}
          tone="warning"
        />
      </div>

      <PaymentsFilters
        initialQuery={filters.query}
        initialMethod={filters.method}
        initialStatus={filters.status}
        initialFrom={filters.from}
        initialTo={filters.to}
        error={filterError}
      />

      {result.items.length === 0 ? (
        <EmptyState
          icon={hasFilters ? SearchX : ReceiptText}
          title={hasFilters ? "Sin resultados" : "Todavía no hay pagos"}
          description={
            hasFilters
              ? "Ningún pago coincide con la búsqueda o los filtros aplicados. Prueba con otros criterios o amplía el rango de fechas."
              : "Los cobros manuales aparecerán aquí en cuanto se registren."
          }
          action={
            hasFilters ? (
              <Button asChild variant="outline">
                <Link href="/dashboard/payments">Limpiar filtros</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <PaymentsTable
            payments={result.items}
            plans={plans}
            paidTotal={result.paidTotal}
            canManage={canManage}
          />

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              Mostrando {start}–{end} de {result.total}{" "}
              {result.total === 1 ? "pago" : "pagos"}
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
