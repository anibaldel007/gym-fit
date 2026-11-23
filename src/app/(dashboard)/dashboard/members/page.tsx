import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { SearchX, Users } from "lucide-react";
import { z } from "zod";

import { MemberCreateButton } from "@/components/members/member-create-button";
import { MembersFilters } from "@/components/members/members-filters";
import { MembersTable } from "@/components/members/members-table";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/session";
import {
  MEMBERS_PAGE_SIZE,
  getMembershipOptions,
  getMembersPage,
} from "@/services/members";
import type { MemberListFilters } from "@/types/members";

export const instant = false;

export const metadata: Metadata = {
  title: "Miembros",
  description: "Registro y administración de los miembros del gimnasio.",
};

type MembersPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    status?: string | string[];
    plan?: string | string[];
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

export default async function MembersPage({ searchParams }: MembersPageProps) {
  await connection();
  await requireUser();
  const params = await searchParams;

  const statusParam = firstValue(params.status);
  const planParam = firstValue(params.plan);

  const filters: MemberListFilters = {
    query: firstValue(params.q).slice(0, 80),
    status:
      statusParam === "active" || statusParam === "inactive"
        ? statusParam
        : "all",
    membershipId: z.uuid().safeParse(planParam).success ? planParam : "all",
    page: parsePage(firstValue(params.page)),
  };

  const [result, memberships] = await Promise.all([
    getMembersPage(filters),
    getMembershipOptions(),
  ]);

  const hasFilters =
    filters.query !== "" ||
    filters.status !== "all" ||
    filters.membershipId !== "all";

  const start = result.total === 0 ? 0 : (result.page - 1) * MEMBERS_PAGE_SIZE + 1;
  const end = Math.min(result.page * MEMBERS_PAGE_SIZE, result.total);

  function buildHref(page: number): string {
    const search = new URLSearchParams();

    if (filters.query) {
      search.set("q", filters.query);
    }

    if (filters.status !== "all") {
      search.set("status", filters.status);
    }

    if (filters.membershipId !== "all") {
      search.set("plan", filters.membershipId);
    }

    if (page > 1) {
      search.set("page", String(page));
    }

    const query = search.toString();
    return query ? `/dashboard/members?${query}` : "/dashboard/members";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Miembros"
        description="Busca por nombre, CI o teléfono, filtra por estado o plan y administra los datos de cada miembro."
      >
        <MemberCreateButton />
      </PageHeader>

      <MembersFilters
        initialQuery={filters.query}
        initialStatus={filters.status}
        initialMembershipId={filters.membershipId}
        memberships={memberships}
      />

      {result.items.length === 0 ? (
        <EmptyState
          icon={hasFilters ? SearchX : Users}
          title={hasFilters ? "Sin resultados" : "Todavía no hay miembros"}
          description={
            hasFilters
              ? "Ningún miembro coincide con la búsqueda o los filtros aplicados. Prueba con otros criterios."
              : "Registra el primer miembro para comenzar a operar el gimnasio. La CI es obligatoria y única."
          }
          action={
            hasFilters ? (
              <Button asChild variant="outline">
                <Link href="/dashboard/members">Limpiar filtros</Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <MembersTable members={result.items} />

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              Mostrando {start}–{end} de {result.total}{" "}
              {result.total === 1 ? "miembro" : "miembros"}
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
