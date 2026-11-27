import type { Metadata } from "next";
import { connection } from "next/server";
import { Dumbbell, Info } from "lucide-react";

import { ClassCard } from "@/components/classes/class-card";
import { ClassCreateButton } from "@/components/classes/class-create-button";
import { ClassesCalendar } from "@/components/classes/classes-calendar";
import { ClassesTabs } from "@/components/classes/classes-tabs";
import { UpcomingSessions } from "@/components/classes/upcoming-sessions";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/session";
import {
  getClassOptions,
  getClassesCatalog,
  getUpcomingSessions,
} from "@/services/classes";

export const instant = false;

export const metadata: Metadata = {
  title: "Clases",
  description: "Calendario de sesiones y catálogo de clases del gimnasio.",
};

export default async function ClassesPage() {
  await connection();

  const [user, classes, sessions, classOptions] = await Promise.all([
    requireUser(),
    getClassesCatalog(),
    getUpcomingSessions(),
    getClassOptions(),
  ]);

  const canManage = user.role === "admin";
  const activeClasses = classes.filter((gymClass) => gymClass.isActive).length;
  const totalSessions = classes.reduce(
    (sum, gymClass) => sum + gymClass.sessionCount,
    0,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clases"
        description="Consulta el calendario de sesiones y administra el catálogo de clases: nombre, instructor y duración. Las clases inactivas no permiten programar sesiones ni reservar."
      />

      {!canManage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
          <p>
            Tu rol permite consultar el calendario y el catálogo. Solo un
            administrador puede crear, editar, activar o eliminar clases.
          </p>
        </div>
      ) : null}

      <ClassesTabs
        calendar={
          <ClassesCalendar classes={classOptions} canManage={canManage} />
        }
        catalog={
          <>
            {classes.length === 0 ? (
              <EmptyState
                icon={Dumbbell}
                title="Todavía no hay clases registradas"
                description={
                  canManage
                    ? "Crea la primera clase (por ejemplo, Spinning o Funcional) para poder programar sesiones y registrar reservas."
                    : "Aún no se configuraron clases. Solicita a un administrador que registre la primera."
                }
                action={canManage ? <ClassCreateButton /> : null}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      <span className="font-semibold text-foreground">
                        {classes.length}
                      </span>{" "}
                      {classes.length === 1
                        ? "clase registrada"
                        : "clases registradas"}
                    </span>
                    <span>
                      <span className="font-semibold text-foreground">
                        {activeClasses}
                      </span>{" "}
                      {activeClasses === 1 ? "activa" : "activas"}
                    </span>
                    <span>
                      <span className="font-semibold text-foreground">
                        {totalSessions}
                      </span>{" "}
                      {totalSessions === 1 ? "sesión" : "sesiones"}
                    </span>
                  </div>

                  {canManage ? <ClassCreateButton /> : null}
                </div>

                <UpcomingSessions
                  sessions={sessions}
                  classes={classOptions}
                  canManage={canManage}
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {classes.map((gymClass) => (
                    <ClassCard
                      key={gymClass.id}
                      gymClass={gymClass}
                      canManage={canManage}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        }
      />
    </div>
  );
}
