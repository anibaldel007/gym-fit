"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  CalendarDays,
  Clock,
  LoaderCircle,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { bookSession, searchMembers } from "@/actions/bookings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatISODate, formatTimeValue } from "@/lib/utils/date";
import type { BookableMember, BookableMembership } from "@/types/bookings";
import type { ClassSessionSummary } from "@/types/classes";
import { MEMBER_STATUS_LABELS, MEMBERSHIP_STATUS_LABELS } from "@/types/domain";

const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

type BookingDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: ClassSessionSummary;
  onBooked: () => void;
};

function MembershipBadge({
  membership,
}: {
  membership: BookableMembership | null;
}) {
  if (!membership) {
    return (
      <Badge
        variant="outline"
        className="border-border bg-muted text-muted-foreground"
      >
        Sin membresía
      </Badge>
    );
  }

  if (membership.isCurrent) {
    return (
      <Badge
        variant="outline"
        className="border-success/30 bg-success/10 text-success"
      >
        Vigente
      </Badge>
    );
  }

  if (!membership.planActive) {
    return (
      <Badge
        variant="outline"
        className="border-danger/30 bg-danger/10 text-danger"
      >
        Plan desactivado
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="border-border bg-muted text-muted-foreground"
    >
      {membership.status === "active"
        ? "Fuera de vigencia"
        : MEMBERSHIP_STATUS_LABELS[membership.status]}
    </Badge>
  );
}

/**
 * Motivo por el que un miembro no puede reservar según lo leído.
 * Es solo una guía: `book_class_session` vuelve a validarlo en el servidor.
 */
function bookingBlockReason(member: BookableMember): string | null {
  if (member.status !== "active") {
    return "El miembro está inactivo. Reactívalo antes de registrar una reserva.";
  }

  const membership = member.membership;

  if (!membership) {
    return "El miembro no tiene membresías registradas.";
  }

  if (!membership.planActive) {
    return "El plan de la membresía está desactivado.";
  }

  if (!membership.isCurrent) {
    return "La membresía no está vigente hoy.";
  }

  return null;
}

export function BookingDialog({
  open,
  onOpenChange,
  session,
  onBooked,
}: BookingDialogProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookableMember[]>([]);
  const [resultsTerm, setResultsTerm] = useState<string | null>(null);
  const [selected, setSelected] = useState<BookableMember | null>(null);
  const [isPending, startTransition] = useTransition();
  const requestId = useRef(0);

  const term = query.trim();
  const isSearchable = term.length >= MIN_SEARCH_LENGTH;
  const searching = isSearchable && resultsTerm !== term;

  const available = Math.max(0, session.capacity - session.bookedCount);
  const isFull = available === 0;

  useEffect(() => {
    const request = ++requestId.current;

    if (!isSearchable) {
      return;
    }

    const timer = setTimeout(() => {
      void searchMembers({ query: term })
        .then((result) => {
          if (request !== requestId.current) {
            return;
          }

          if (!result.ok) {
            setResults([]);
            setResultsTerm(term);
            toast.error(result.message);
            return;
          }

          setResults(result.data);
          setResultsTerm(term);
        })
        .catch(() => {
          if (request !== requestId.current) {
            return;
          }

          setResults([]);
          setResultsTerm(term);
          toast.error("No se pudo buscar miembros. Inténtalo nuevamente.");
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [term, isSearchable]);

  function handleOpenChange(next: boolean) {
    if (!next) {
      requestId.current += 1;
      setQuery("");
      setResults([]);
      setResultsTerm(null);
      setSelected(null);
    }

    onOpenChange(next);
  }

  const blocked = selected ? bookingBlockReason(selected) : null;

  function submit() {
    if (!selected || blocked) {
      return;
    }

    const member = selected;

    startTransition(async () => {
      const result = await bookSession({
        memberId: member.id,
        classSessionId: session.id,
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(`Reserva registrada para ${member.name}.`);
      handleOpenChange(false);
      onBooked();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="size-4 text-brand" aria-hidden="true" />
            Reservar cupo
          </DialogTitle>
          <DialogDescription>
            Busca al miembro por nombre o CI. Solo pueden reservar miembros
            activos con una membresía vigente y plan habilitado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
            <span className="font-medium">{session.className}</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {formatISODate(session.sessionDate)}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="size-3.5" aria-hidden="true" />
                {formatTimeValue(session.startTime)}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Users className="size-3.5" aria-hidden="true" />
                {available} de {session.capacity} disponible
                {available === 1 ? "" : "s"}
              </span>
            </span>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar miembro por nombre o CI"
                aria-label="Buscar miembro por nombre o CI"
                className="pl-9"
                autoComplete="off"
              />
            </div>

            {!isSearchable ? (
              <p className="text-xs text-muted-foreground">
                Escribe al menos {MIN_SEARCH_LENGTH} caracteres para buscar por
                nombre o CI.
              </p>
            ) : searching ? (
              <div className="space-y-1.5" aria-busy="true">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : results.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                No se encontraron miembros con ese nombre o CI.
              </p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {results.map((member) => {
                  const isSelected = selected?.id === member.id;
                  const reason = bookingBlockReason(member);

                  return (
                    <li key={member.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(member)}
                        aria-pressed={isSelected}
                        className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? "border-brand bg-brand/5 ring-1 ring-brand/30"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {member.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            CI {member.ci}
                            {member.status === "inactive"
                              ? ` · ${MEMBER_STATUS_LABELS.inactive}`
                              : ""}
                            {reason ? " · No puede reservar" : ""}
                          </span>
                        </span>
                        <MembershipBadge membership={member.membership} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {selected ? (
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {selected.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    CI {selected.ci} ·{" "}
                    {MEMBER_STATUS_LABELS[selected.status]}
                  </p>
                </div>
                <MembershipBadge membership={selected.membership} />
              </div>

              {selected.membership ? (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {selected.membership.planName} ·{" "}
                  {formatISODate(selected.membership.startDate)} a{" "}
                  {formatISODate(selected.membership.endDate)}
                </p>
              ) : null}

              {blocked ? (
                <p className="mt-2 rounded-md border border-danger/30 bg-danger/10 px-2 py-1.5 text-xs text-danger">
                  {blocked}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isPending}>
              Cancelar
            </Button>
          </DialogClose>
          <Button
            type="button"
            onClick={submit}
            disabled={!selected || Boolean(blocked) || isPending || isFull}
          >
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus aria-hidden="true" />
            )}
            {isFull ? "Sin cupos" : "Reservar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
