"use client";

import { useCallback, useRef, useState } from "react";
import FullCalendar, {
  type DatesSetInfo,
  type EventClickInfo,
  type EventInput,
} from "@fullcalendar/react";
import esLocale from "@fullcalendar/react/locales/es";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import { CalendarDays, LoaderCircle, RefreshCw } from "lucide-react";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";

import { SessionDetailDialog } from "@/components/classes/session-detail-dialog";
import { Button } from "@/components/ui/button";
import { addDaysISO, sessionEndsAt, sessionStartsAt } from "@/lib/utils/date";
import type { ClassOption, ClassSessionSummary } from "@/types/classes";

type ClassesCalendarProps = {
  classes: ClassOption[];
  canManage: boolean;
};

type ClassSessionsResponse = {
  sessions?: ClassSessionSummary[];
  error?: string;
};

type Range = {
  from: string;
  to: string;
};

const EVENT_COLORS = {
  scheduled: {
    backgroundColor: "var(--brand)",
    borderColor: "var(--brand)",
    textColor: "var(--brand-foreground)",
  },
  full: {
    backgroundColor: "var(--warning)",
    borderColor: "var(--warning)",
    textColor: "var(--warning-foreground)",
  },
  completed: {
    backgroundColor: "var(--info)",
    borderColor: "var(--info)",
    textColor: "var(--info-foreground)",
  },
  cancelled: {
    backgroundColor: "var(--danger)",
    borderColor: "var(--danger)",
    textColor: "var(--danger-foreground)",
  },
} as const;

function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function buildEvent(session: ClassSessionSummary): EventInput {
  const isFull = session.bookedCount >= session.capacity;
  const color =
    session.status === "cancelled"
      ? EVENT_COLORS.cancelled
      : session.status === "completed"
        ? EVENT_COLORS.completed
        : isFull
          ? EVENT_COLORS.full
          : EVENT_COLORS.scheduled;

  return {
    id: session.id,
    title: `${session.className} · ${session.bookedCount}/${session.capacity}`,
    start: sessionStartsAt(session.sessionDate, session.startTime),
    end: sessionEndsAt(
      session.sessionDate,
      session.startTime,
      session.durationMinutes,
    ),
    allDay: false,
    backgroundColor: color.backgroundColor,
    borderColor: color.borderColor,
    textColor: color.textColor,
    classNames: [
      "fc-session-event",
      `fc-session-${session.status}`,
      isFull ? "fc-session-full" : "",
    ].filter(Boolean),
    extendedProps: {
      instructor: session.instructor,
    },
  };
}

function LegendDot({ className }: { className: string }) {
  return (
    <span
      className={`size-2.5 shrink-0 rounded-full ${className}`}
      aria-hidden="true"
    />
  );
}

export function ClassesCalendar({
  classes,
  canManage,
}: ClassesCalendarProps) {
  const [sessions, setSessions] = useState<ClassSessionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const rangeRef = useRef<Range | null>(null);

  const loadRange = useCallback(async (from: string, to: string) => {
    const requestId = ++requestIdRef.current;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/class-sessions?from=${from}&to=${to}`,
        { cache: "no-store" },
      );
      const payload = (await response.json()) as ClassSessionsResponse;

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (!response.ok) {
        throw new Error(
          payload.error ?? "No se pudieron cargar las sesiones del calendario.",
        );
      }

      setSessions(payload.sessions ?? []);
    } catch (cause) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      const message =
        cause instanceof Error
          ? cause.message
          : "No se pudieron cargar las sesiones del calendario.";
      setError(message);
      setSessions([]);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const reloadCurrentRange = useCallback(() => {
    const range = rangeRef.current;

    if (range) {
      void loadRange(range.from, range.to);
    }
  }, [loadRange]);

  const selected = sessions.find((session) => session.id === selectedId) ?? null;

  function handleDatesSet(info: DatesSetInfo) {
    const from = toISODate(info.start);
    const to = addDaysISO(toISODate(info.end), -1);

    rangeRef.current = { from, to };
    void loadRange(from, to);
  }

  function handleEventClick(info: EventClickInfo) {
    if (!info.event.id) {
      return;
    }

    setSelectedId(info.event.id);
  }

  const events = sessions.map(buildEvent);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <LegendDot className="bg-brand" />
            Programada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <LegendDot className="bg-warning" />
            Sin cupos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <LegendDot className="bg-info" />
            Completada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <LegendDot className="bg-danger" />
            Cancelada
          </span>
        </div>

        <span
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
          aria-live="polite"
        >
          {loading ? (
            <>
              <LoaderCircle
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Actualizando sesiones…
            </>
          ) : (
            <>
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Haz clic en una sesión para ver cupos y participantes.
            </>
          )}
        </span>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          <span>{error}</span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={reloadCurrentRange}
          >
            <RefreshCw aria-hidden="true" />
            Reintentar
          </Button>
        </div>
      ) : null}

      <div
        className="calendar-shell rounded-xl border border-border bg-card p-2 sm:p-3"
        aria-busy={loading}
      >
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, classicThemePlugin]}
          initialView="dayGridMonth"
          locale={esLocale}
          firstDay={1}
          height="auto"
          events={events}
          datesSet={handleDatesSet}
          eventClick={handleEventClick}
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          noEventsText="No hay sesiones programadas en este período"
          dayMaxEvents={3}
          eventDisplay="block"
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          allDaySlot={false}
          slotDuration="00:30:00"
          nowIndicator
        />
      </div>

      {selected ? (
        <SessionDetailDialog
          key={selected.id}
          open
          onOpenChange={(open) => {
            if (!open) {
              setSelectedId(null);
              reloadCurrentRange();
            }
          }}
          session={selected}
          classes={classes}
          canManage={canManage}
          onMutated={reloadCurrentRange}
        />
      ) : null}

      {!selected && sessions.length === 0 && !loading && !error ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          No hay sesiones registradas en este período. Cambia de mes o programa
          una sesión desde la pestaña «Clases».
        </p>
      ) : null}
    </section>
  );
}
