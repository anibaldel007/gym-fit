import type { Metadata } from "next";
import { connection } from "next/server";
import { Info, Layers } from "lucide-react";

import { MembershipCard } from "@/components/memberships/membership-card";
import { MembershipCreateButton } from "@/components/memberships/membership-create-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/session";
import { getMembershipPlans } from "@/services/memberships";

export const instant = false;

export const metadata: Metadata = {
  title: "Membresías",
  description: "Planes de membresía, precios y miembros asociados.",
};

export default async function MembershipsPage() {
  await connection();

  const [user, plans] = await Promise.all([
    requireUser(),
    getMembershipPlans(),
  ]);

  const canManage = user.role === "admin";
  const activePlans = plans.filter((plan) => plan.isActive).length;
  const activeMembers = plans.reduce((sum, plan) => sum + plan.activeCount, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Membresías"
        description="Administra los planes del gimnasio: precio en bolivianos, duración en días, beneficios y disponibilidad. Los planes inactivos no se pueden asignar ni renovar."
      >
        {canManage ? <MembershipCreateButton /> : null}
      </PageHeader>

      {!canManage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
          <p>
            Tu rol permite consultar los planes. Solo un administrador puede
            crear, editar, activar o eliminar membresías.
          </p>
        </div>
      ) : null}

      {plans.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Todavía no hay planes de membresía"
          description={
            canManage
              ? "Crea el primer plan (por ejemplo, mensual o trimestral) para poder asignarlo cuando registres pagos confirmados."
              : "Aún no se configuraron planes. Solicita a un administrador que cree el primer plan de membresía."
          }
          action={canManage ? <MembershipCreateButton /> : null}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <span>
              <span className="font-semibold text-foreground">
                {plans.length}
              </span>{" "}
              {plans.length === 1 ? "plan registrado" : "planes registrados"}
            </span>
            <span>
              <span className="font-semibold text-foreground">
                {activePlans}
              </span>{" "}
              {activePlans === 1 ? "activo" : "activos"}
            </span>
            <span>
              <span className="font-semibold text-foreground">
                {activeMembers}
              </span>{" "}
              {activeMembers === 1
                ? "miembro con plan vigente"
                : "miembros con plan vigente"}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <MembershipCard
                key={plan.id}
                plan={plan}
                canManage={canManage}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
