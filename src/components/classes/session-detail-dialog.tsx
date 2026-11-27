"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  LoaderCircle,
  Pencil,
  Timer,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { setSessionStatus } from "@/actions/classes";
import { SessionParticipants } from "@/components/bookings/session-participants";
import { SessionFormDialog } from "@/components/classes/session-form-dialog";
import { SessionStatusBadge } from "@/components/classes/session-status-badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatISODate, formatTimeValue, todayISO } from "@/lib/utils/date";
import type { ClassOption, ClassSessionSummary } from "@/types/classes";

type SessionDetailDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: ClassSessionSummary;
  classes: ClassOption[];
  canManage: boolean;
  /** Se dispara cuando cambian reservas o el estado de la sesión. */
  onMutated?: () => void;
};

export function SessionDetailDialog({
  open,
  onOpenChange,
  session,
  classes,
  canManage,
  onMutated,
}: SessionDetailDialogProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const available = Math.max(0, session.capacity - session.bookedCount);
  const isFull = available === 0;
  const occupancy =
    session.capacity > 0
      ? Math.min(100, Math.round((session.bookedCount / session.capacity) * 100))
      : 0;
  const canEdit =
    canManage && session.status === "scheduled" && session.classIsActive;
  const canComplete =
    canManage &&
    session.status === "scheduled" &&
    session.sessionDate <= todayISO();

  function changeStatus(status: "cancelled" | "completed") {
    startTransition(async () => {
      const result = await setSessionStatus({ id: session.id, status });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      if (status === "cancelled") {
        const count = result.data.cancelledBookings;
        toast.success(
          count > 0
            ? `Sesión cancelada. Se cancelaron ${count} ${
                count === 1 ? "reserva" : "reservas"
              }.`
            : "Sesión cancelada. No había reservas activas.",
        );
        setCancelOpen(false);
      } else {
        toast.success("Sesión completada.");
        setCompleteOpen(false);
      }

      onOpenChange(false);
      router.refresh();
      onMutated?.();
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              {session.className}
              <SessionStatusBadge status={session.status} />
            </DialogTitle>
            <DialogDescription>
              {session.instructor} · {formatISODate(session.sessionDate)} ·{" "}
              {formatTimeValue(session.startTime)}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  Fecha
                </p>
                <p className="mt-0.5 font-medium">
                  {formatISODate(session.sessionDate)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="size-3.5" aria-hidden="true" />
                  Hora
                </p>
                <p className="mt-0.5 font-medium tabular-nums">
                  {formatTimeValue(session.startTime)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Timer className="size-3.5" aria-hidden="true" />
                  Duración
                </p>
                <p className="mt-0.5 font-medium">{session.durationMinutes} min</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Users className="size-3.5" aria-hidden="true" />
                  Cupos
                </p>
                <p className="mt-0.5 font-medium tabular-nums">
                  {session.bookedCount} / {session.capacity}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {session.bookedCount} reservado
                  {session.bookedCount === 1 ? "" : "s"}
                </span>
                {isFull ? (
                  <Badge variant="outline" className="text-destructive">
                    Sin cupos
                  </Badge>
                ) : (
                  <span className="font-medium text-success">
                    {available} disponible{available === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="presentation"
              >
                <div
                  className="h-full rounded-full bg-brand transition-[width]"
                  style={{ width: `${occupancy}%` }}
                />
              </div>
            </div>

            {session.status !== "scheduled" ? (
              <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                {session.status === "cancelled"
                  ? "Esta sesión está cancelada: no admite reservas ni cambios de estado."
                  : "Esta sesión ya se completó: no admite reservas ni edición."}
              </p>
            ) : !session.classIsActive ? (
              <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                La clase está inactiva: no admite reservas nuevas ni edición.
                Reactívala en el catálogo para modificar esta sesión.
              </p>
            ) : null}

            <SessionParticipants session={session} onChanged={onMutated} />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cerrar
            </Button>

            {canManage && session.status === "scheduled" ? (
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCancelOpen(true)}
                >
                  <Ban aria-hidden="true" />
                  Cancelar sesión
                </Button>
                {canComplete ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setCompleteOpen(true)}
                  >
                    <CheckCircle2 aria-hidden="true" />
                    Completar
                  </Button>
                ) : null}
                {canEdit ? (
                  <Button type="button" onClick={() => setEditOpen(true)}>
                    <Pencil aria-hidden="true" />
                    Editar
                  </Button>
                ) : null}
              </div>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {canManage ? (
        <>
          <SessionFormDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            classes={classes}
            session={session}
          />

          <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancelar sesión</AlertDialogTitle>
                <AlertDialogDescription>
                  Se cancelará{" "}
                  <span className="font-medium text-foreground">
                    {session.className}
                  </span>{" "}
                  del {formatISODate(session.sessionDate)} a las{" "}
                  {formatTimeValue(session.startTime)}.
                  {session.bookedCount > 0 ? (
                    <>
                      {" "}
                      También se cancelarán{" "}
                      <span className="font-medium text-foreground">
                        {session.bookedCount}{" "}
                        {session.bookedCount === 1 ? "reserva" : "reservas"}
                      </span>{" "}
                      y se liberarán sus cupos.
                    </>
                  ) : (
                    " No hay reservas activas."
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>
                  Volver
                </AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={() => changeStatus("cancelled")}
                >
                  {isPending ? (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Ban aria-hidden="true" />
                  )}
                  Sí, cancelar sesión
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={completeOpen} onOpenChange={setCompleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Completar sesión</AlertDialogTitle>
                <AlertDialogDescription>
                  Marca como completada la sesión de{" "}
                  <span className="font-medium text-foreground">
                    {session.className}
                  </span>{" "}
                  del {formatISODate(session.sessionDate)}. Es un estado terminal:
                  ya no se podrá editar ni cancelar.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>
                  Volver
                </AlertDialogCancel>
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={() => changeStatus("completed")}
                >
                  {isPending ? (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 aria-hidden="true" />
                  )}
                  Sí, completar
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : null}
    </>
  );
}
