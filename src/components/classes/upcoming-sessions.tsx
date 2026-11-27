"use client";

import { useState } from "react";
import { CalendarPlus, CalendarX2, ChevronRight, Clock, Users } from "lucide-react";

import { SessionDetailDialog } from "@/components/classes/session-detail-dialog";
import { SessionFormDialog } from "@/components/classes/session-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatISODate, formatTimeValue } from "@/lib/utils/date";
import type { ClassOption, ClassSessionSummary } from "@/types/classes";

type UpcomingSessionsProps = {
  sessions: ClassSessionSummary[];
  classes: ClassOption[];
  canManage: boolean;
};

function dateBadgeParts(isoDate: string): { month: string; day: string } {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const month = new Intl.DateTimeFormat("es-BO", {
    month: "short",
    timeZone: "UTC",
  })
    .format(date)
    .replace(".", "");
  const day = new Intl.DateTimeFormat("es-BO", {
    day: "2-digit",
    timeZone: "UTC",
  }).format(date);

  return { month, day };
}

export function UpcomingSessions({
  sessions,
  classes,
  canManage,
}: UpcomingSessionsProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = sessions.find((session) => session.id === selectedId) ?? null;
  const canSchedule = canManage && classes.length > 0;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Próximas sesiones</CardTitle>
          <CardDescription>
            Sesiones programadas desde hoy. Haz clic en una para ver cupos y
            acciones.
          </CardDescription>
          {canManage ? (
            <CardAction>
              <Button
                size="sm"
                onClick={() => setFormOpen(true)}
                disabled={classes.length === 0}
                title={
                  classes.length === 0
                    ? "Crea una clase activa para programar sesiones"
                    : undefined
                }
              >
                <CalendarPlus aria-hidden="true" />
                Programar sesión
              </Button>
            </CardAction>
          ) : null}
        </CardHeader>

        <CardContent>
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center">
              <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                <CalendarX2 className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-2.5 text-sm font-semibold">
                No hay sesiones programadas
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                {classes.length === 0
                  ? "Primero registra una clase activa en el catálogo; después podrás programar sus sesiones."
                  : "Programa la próxima sesión para que recepción pueda registrar reservas."}
              </p>
              {canSchedule ? (
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => setFormOpen(true)}
                >
                  <CalendarPlus aria-hidden="true" />
                  Programar sesión
                </Button>
              ) : null}
            </div>
          ) : (
            <ul className="-mx-2 divide-y divide-border">
              {sessions.map((session) => {
                const available = Math.max(
                  0,
                  session.capacity - session.bookedCount,
                );
                const { month, day } = dateBadgeParts(session.sessionDate);

                return (
                  <li key={session.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(session.id)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      <span className="grid w-12 shrink-0 place-items-center rounded-lg bg-brand/10 py-1 text-brand">
                        <span className="text-[0.6rem] font-semibold uppercase">
                          {month}
                        </span>
                        <span className="text-base leading-none font-extrabold tabular-nums">
                          {day}
                        </span>
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold">
                            {session.className}
                          </span>
                          {available === 0 ? (
                            <Badge
                              variant="outline"
                              className="border-destructive/30 bg-destructive/10 text-destructive"
                            >
                              Lleno
                            </Badge>
                          ) : null}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="size-3" aria-hidden="true" />
                            {formatTimeValue(session.startTime)} ·{" "}
                            {formatISODate(session.sessionDate)}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Users className="size-3" aria-hidden="true" />
                            {session.bookedCount}/{session.capacity}
                          </span>
                          <span className="truncate">{session.instructor}</span>
                        </span>
                      </span>

                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {canManage ? (
        <SessionFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          classes={classes}
        />
      ) : null}

      {selected ? (
        <SessionDetailDialog
          key={selected.id}
          open
          onOpenChange={(open) => {
            if (!open) {
              setSelectedId(null);
            }
          }}
          session={selected}
          classes={classes}
          canManage={canManage}
        />
      ) : null}
    </>
  );
}
