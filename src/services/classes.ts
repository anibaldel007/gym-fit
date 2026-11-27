import "server-only";

import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils/date";
import { getGymConfig } from "@/services/gym-config";
import type {
  ClassCatalogItem,
  ClassOption,
  ClassSessionSummary,
} from "@/types/classes";
import { toClassSessionStatus } from "@/types/domain";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type ClassRow = {
  id: string;
  name: string;
  instructor: string;
  duration_minutes: number;
  is_active: boolean;
  created_at: string;
};

type ClassEmbed = {
  name: string;
  instructor: string;
  duration_minutes: number;
  is_active: boolean;
};

type SessionRow = {
  id: string;
  class_id: string;
  session_date: string;
  start_time: string;
  capacity: number;
  status: string;
  classes: ClassEmbed | ClassEmbed[] | null;
};

const SESSION_COLUMNS =
  "id, class_id, session_date, start_time, capacity, status, classes ( name, instructor, duration_minutes, is_active )";

function firstClass(value: ClassEmbed | ClassEmbed[] | null): ClassEmbed | null {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/**
 * Reservas activas por sesión (todo lo que no esté cancelado ocupa cupo).
 * Se consulta aparte para no depender de un embed de vista sin FK declarada.
 */
async function getBookedCounts(
  supabase: SupabaseClient,
  sessionIds: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();

  if (sessionIds.length === 0) {
    return counts;
  }

  const { data, error } = await supabase
    .from("bookings")
    .select("class_session_id")
    .in("class_session_id", sessionIds)
    .neq("status", "cancelled");

  if (error) {
    throw new Error(
      `No se pudo calcular la ocupación de las sesiones: ${error.message}`,
    );
  }

  for (const row of data ?? []) {
    counts.set(
      row.class_session_id,
      (counts.get(row.class_session_id) ?? 0) + 1,
    );
  }

  return counts;
}

function toSessionSummaries(
  rows: SessionRow[],
  booked: Map<string, number>,
): ClassSessionSummary[] {
  return rows.map((row) => {
    const gymClass = firstClass(row.classes);

    return {
      id: row.id,
      classId: row.class_id,
      className: gymClass?.name ?? "Clase eliminada",
      instructor: gymClass?.instructor ?? "—",
      durationMinutes: gymClass?.duration_minutes ?? 0,
      classIsActive: gymClass?.is_active ?? false,
      sessionDate: row.session_date,
      startTime: row.start_time,
      capacity: row.capacity,
      bookedCount: booked.get(row.id) ?? 0,
      status: toClassSessionStatus(row.status),
    };
  });
}


/**
 * Catálogo de clases con el total de sesiones registradas.
 * El conteo permite avisar antes de eliminar una clase con historial.
 */
export async function getClassesCatalog(): Promise<ClassCatalogItem[]> {
  const supabase = await createClient();

  const [classesResult, sessionsResult] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name, instructor, duration_minutes, is_active, created_at")
      .order("is_active", { ascending: false })
      .order("name", { ascending: true })
      .returns<ClassRow[]>(),
    supabase.from("class_sessions").select("class_id"),
  ]);

  if (classesResult.error) {
    throw new Error(
      `No se pudieron cargar las clases: ${classesResult.error.message}`,
    );
  }

  if (sessionsResult.error) {
    throw new Error(
      `No se pudieron contar las sesiones de clase: ${sessionsResult.error.message}`,
    );
  }

  const sessionsByClass = new Map<string, number>();

  for (const row of sessionsResult.data ?? []) {
    sessionsByClass.set(
      row.class_id,
      (sessionsByClass.get(row.class_id) ?? 0) + 1,
    );
  }

  return (classesResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    instructor: row.instructor,
    durationMinutes: row.duration_minutes,
    isActive: row.is_active,
    createdAt: row.created_at,
    sessionCount: sessionsByClass.get(row.id) ?? 0,
  }));
}

/** Clases activas para programar sesiones o filtrar reservas. */
export async function getClassOptions(): Promise<ClassOption[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("classes")
    .select("id, name, instructor, duration_minutes")
    .eq("is_active", true)
    .order("name", { ascending: true })
    .returns<
      {
        id: string;
        name: string;
        instructor: string;
        duration_minutes: number;
      }[]
    >();

  if (error) {
    throw new Error(
      `No se pudieron cargar las clases disponibles: ${error.message}`,
    );
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    instructor: row.instructor,
    durationMinutes: row.duration_minutes,
  }));
}

/**
 * Próximas sesiones programadas (desde hoy en la zona del gimnasio).
 * Es el panel operativo de recepción y administración.
 */
export async function getUpcomingSessions(
  limit = 20,
): Promise<ClassSessionSummary[]> {
  const supabase = await createClient();
  const config = await getGymConfig();
  const today = todayISO(config?.timezone);

  const { data, error } = await supabase
    .from("class_sessions")
    .select(SESSION_COLUMNS)
    .eq("status", "scheduled")
    .gte("session_date", today)
    .order("session_date", { ascending: true })
    .order("start_time", { ascending: true })
    .limit(limit)
    .returns<SessionRow[]>();

  if (error) {
    throw new Error(
      `No se pudieron cargar las próximas sesiones: ${error.message}`,
    );
  }

  const rows = data ?? [];
  const booked = await getBookedCounts(
    supabase,
    rows.map((row) => row.id),
  );

  return toSessionSummaries(rows, booked);
}

/**
 * Sesiones de un rango de fechas para el calendario.
 * Incluye canceladas y completadas para que el calendario las distinga.
 */
export async function getSessionsInRange(
  from: string,
  to: string,
): Promise<ClassSessionSummary[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("class_sessions")
    .select(SESSION_COLUMNS)
    .gte("session_date", from)
    .lte("session_date", to)
    .order("session_date", { ascending: true })
    .order("start_time", { ascending: true })
    .returns<SessionRow[]>();

  if (error) {
    throw new Error(
      `No se pudieron cargar las sesiones del calendario: ${error.message}`,
    );
  }

  const rows = data ?? [];
  const booked = await getBookedCounts(
    supabase,
    rows.map((row) => row.id),
  );

  return toSessionSummaries(rows, booked);
}
