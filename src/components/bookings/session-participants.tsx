"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  LoaderCircle,
  RotateCcw,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  cancelBooking,
  getParticipants,
  setAttendance,
} from "@/actions/bookings";
import { BookingDialog } from "@/components/bookings/booking-dialog";
import { BookingStatusBadge } from "@/components/bookings/booking-status-badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatISODate, todayISO } from "@/lib/utils/date";
import type { SessionParticipant } from "@/types/bookings";
import type { ClassSessionSummary } from "@/types/classes";

type SessionParticipantsProps = {
  session: ClassSessionSummary;
  onChanged?: () => void;
};

export function SessionParticipants({
  session,
  onChanged,
}: SessionParticipantsProps) {
  const router = useRouter();
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [cancelTarget, setCancelTarget] =
    useState<SessionParticipant | null>(null);
  const [isPending, startTransition] = useTransition();

  const loadParticipants = useCallback(async () => {
    const result = await getParticipants({ sessionId: session.id });

    if (!result.ok) {
      setError(result.message);
      setParticipants([]);
      return;
    }

    setError(null);
    setParticipants(result.data);
  }, [session.id]);

  useEffect(() => {
    let active = true;

    void getParticipants({ sessionId: session.id })
      .then((result) => {
        if (!active) {
          return;
        }

        setLoading(false);

        if (!result.ok) {
          setError(result.message);
          setParticipants([]);
          return;
        }

        setError(null);
        setParticipants(result.data);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setLoading(false);
        setError("No se pudieron cargar los participantes.");
      });

    return () => {
      active = false;
    };
  }, [session.id]);

  function confirmCancel() {
    if (!cancelTarget) {
      return;
    }

    const target = cancelTarget;

    startTransition(async () => {
      const result = await cancelBooking({ id: target.bookingId });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(`Reserva de ${target.memberName} cancelada.`);
      setCancelTarget(null);
      await loadParticipants();
      router.refresh();
      onChanged?.();
    });
  }

  function changeAttendance(
    participant: SessionParticipant,
    attended: boolean,
  ) {
    startTransition(async () => {
      const result = await setAttendance({
        id: participant.bookingId,
        attended,
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(
        attended ? "Asistencia registrada." : "Asistencia revertida.",
      );
      await loadParticipants();
      router.refresh();
      onChanged?.();
    });
  }

  const today = todayISO();
  const canBook = session.status === "scheduled" && session.classIsActive;
  const isFull = session.bookedCount >= session.capacity;
  const bookingDisabled = !canBook || isFull;
  const bookingHint = !canBook
    ? session.status !== "scheduled"
      ? "Solo se puede reservar en sesiones programadas."
      : "La clase está inactiva."
    : isFull
      ? "La sesión no tiene cupos disponibles."
      : undefined;

  return (
    <section className="space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <Users className="size-4 text-muted-foreground" aria-hidden="true" />
          Participantes
          {loading ? null : (
            <span className="font-normal text-muted-foreground">
              ({participants.length})
            </span>
          )}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setBookingOpen(true)}
          disabled={bookingDisabled}
          title={bookingHint}
        >
          <UserPlus aria-hidden="true" />
          Reservar
        </Button>
      </div>

      {loading ? (
        <div className="space-y-1.5" aria-busy="true">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          <span>{error}</span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => {
              setLoading(true);
              void loadParticipants().finally(() => setLoading(false));
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : participants.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Todavía no hay reservas para esta sesión.
        </p>
      ) : (
        <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {participants.map((participant) => {
            const canCancel = participant.status === "confirmed";
            const canMark =
              participant.status === "confirmed" &&
              session.status !== "cancelled" &&
              session.sessionDate <= today;
            const canRevert =
              participant.status === "attended" &&
              session.sessionDate === today;

            return (
              <li
                key={participant.bookingId}
                className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {participant.memberName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    CI {participant.memberCi}
                    {participant.memberStatus === "inactive"
                      ? " · Miembro inactivo"
                      : ""}
                  </p>
                </div>

                <BookingStatusBadge status={participant.status} />

                {canMark || canRevert || canCancel ? (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {canRevert ? (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        title="Revertir asistencia"
                        aria-label={`Revertir asistencia de ${participant.memberName}`}
                        disabled={isPending}
                        onClick={() => changeAttendance(participant, false)}
                      >
                        <RotateCcw aria-hidden="true" />
                      </Button>
                    ) : canMark ? (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        title="Marcar asistencia"
                        aria-label={`Marcar asistencia de ${participant.memberName}`}
                        disabled={isPending}
                        onClick={() => changeAttendance(participant, true)}
                      >
                        <UserCheck aria-hidden="true" />
                      </Button>
                    ) : null}

                    {canCancel ? (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="text-danger hover:text-danger"
                        title="Cancelar reserva"
                        aria-label={`Cancelar reserva de ${participant.memberName}`}
                        disabled={isPending}
                        onClick={() => setCancelTarget(participant)}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <BookingDialog
        open={bookingOpen}
        onOpenChange={setBookingOpen}
        session={session}
        onBooked={() => {
          void loadParticipants().then(() => {
            router.refresh();
            onChanged?.();
          });
        }}
      />

      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar reserva</AlertDialogTitle>
            <AlertDialogDescription>
              Se cancelará la reserva de{" "}
              <span className="font-medium text-foreground">
                {cancelTarget?.memberName}
              </span>{" "}
              para {session.className} del {formatISODate(session.sessionDate)}.
              El cupo quedará disponible para otro miembro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Volver</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={confirmCancel}
            >
              {isPending ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <X aria-hidden="true" />
              )}
              Sí, cancelar reserva
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
