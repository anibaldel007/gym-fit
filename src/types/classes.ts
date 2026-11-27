import type { SessionParticipant } from "@/types/bookings";
import type { ClassSessionStatus } from "@/types/domain";

/** Tarjeta del catálogo de clases con el conteo de sesiones asociadas. */
export type ClassCatalogItem = {
  id: string;
  name: string;
  instructor: string;
  durationMinutes: number;
  isActive: boolean;
  createdAt: string;
  sessionCount: number;
};

/** Opción liviana para selects de programación de sesiones. */
export type ClassOption = {
  id: string;
  name: string;
  instructor: string;
  durationMinutes: number;
};

/**
 * Sesión con la ocupación ya calculada.
 * `bookedCount` cuenta solo reservas con estado distinto de `cancelled`.
 */
export type ClassSessionSummary = {
  id: string;
  classId: string;
  className: string;
  instructor: string;
  durationMinutes: number;
  classIsActive: boolean;
  sessionDate: string;
  /** Hora de inicio tal como la devuelve Postgres (HH:MM:SS). */
  startTime: string;
  capacity: number;
  bookedCount: number;
  status: ClassSessionStatus;
};

export type ClassSessionDetail = ClassSessionSummary & {
  participants: SessionParticipant[];
};

/** Evento que consume FullCalendar: fecha y hora local del gimnasio, sin zona. */
export type ClassSessionEvent = ClassSessionSummary;
