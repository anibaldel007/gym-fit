import "server-only";

import { createClient } from "@/lib/supabase/server";
import { addDaysISO, todayISO } from "@/lib/utils/date";
import { getGymConfig } from "@/services/gym-config";
import type {
  BookableMember,
  BookableMembership,
  BookingListFilters,
  BookingListItem,
  BookingsPageResult,
  SessionParticipant,
} from "@/types/bookings";
import {
  isMembershipWithinRange,
  toBookingStatus,
  toClassSessionStatus,
  toMemberStatus,
  toMembershipStatus,
} from "@/types/domain";

export const BOOKINGS_PAGE_SIZE = 15;

/** Ventana por defecto del listado: hoy y los 29 días siguientes. */
const DEFAULT_WINDOW_DAYS = 30;

/** Resultados máximos de la búsqueda de miembro previa a una reserva. */
const MEMBER_SEARCH_LIMIT = 8;

type MemberEmbed = {
  id: string;
  name: string;
  ci: string;
  status: string;
};

type ClassEmbed = {
  name: string;
  instructor: string;
};

type SessionEmbed = {
  session_date: string;
  start_time: string;
  status: string;
  classes: ClassEmbed | ClassEmbed[] | null;
};

type BookingListRow = {
  id: string;
  member_id: string;
  class_session_id: string;
  status: string;
  created_at: string;
  members: MemberEmbed | MemberEmbed[] | null;
  class_sessions: SessionEmbed | SessionEmbed[] | null;
};

type ParticipantRow = {
  id: string;
  member_id: string;
  status: string;
  created_at: string;
  members: MemberEmbed | MemberEmbed[] | null;
};

type PlanEmbed = { name: string; is_active: boolean };

type SubscriptionEmbed = {
  start_date: string;
  end_date: string;
  status: string;
  memberships: PlanEmbed | PlanEmbed[] | null;
};

type MemberSearchRow = {
  id: string;
  name: string;
  ci: string;
  status: string;
  member_memberships: SubscriptionEmbed[] | null;
};

/**
 * Los embeds van con `!inner` porque los filtros y el orden usan columnas de
 * `class_sessions` y `members`: sin `!inner`, PostgREST vacía el embed pero deja
 * la fila madre, y el conteo de páginas dejaría de coincidir.
 */
const BOOKING_SELECT = `
  id, member_id, class_session_id, status, created_at,
  members!inner ( id, name, ci, status ),
  class_sessions!inner (
    session_date, start_time, status,
    classes ( name, instructor )
  )
`;

function firstEmbed<T>(value: T | T[] | null): T | null {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function sanitizeSearch(value: string): string {
  return value
    .replace(/[,()%*\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Rango efectivo del listado: si el usuario no elige fechas se usa la ventana
 * operativa por defecto. Una fecha vacía significa "sin límite" cuando el
 * usuario sí filtró por el otro extremo.
 */
function resolveRange(
  filters: BookingListFilters,
  today: string,
): { from: string; to: string } {
  if (filters.from || filters.to) {
    return { from: filters.from, to: filters.to };
  }

  return { from: today, to: addDaysISO(today, DEFAULT_WINDOW_DAYS - 1) };
}

/**
 * Listado paginado de reservas ordenado por fecha y hora de la sesión.
 * El rango de fechas se aplica sobre `class_sessions.session_date`.
 */
export async function getBookingsPage(
  filters: BookingListFilters,
): Promise<BookingsPageResult> {
  const supabase = await createClient();
  const config = await getGymConfig();
  const today = todayISO(config?.timezone);
  const range = resolveRange(filters, today);
  const page = Math.max(1, filters.page);
  const offset = (page - 1) * BOOKINGS_PAGE_SIZE;

  let query = supabase
    .from("bookings")
    .select(BOOKING_SELECT, { count: "exact" });

  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters.classId !== "all") {
    query = query.eq("class_sessions.class_id", filters.classId);
  }

  if (range.from) {
    query = query.gte("class_sessions.session_date", range.from);
  }

  if (range.to) {
    query = query.lte("class_sessions.session_date", range.to);
  }

  const term = sanitizeSearch(filters.query);

  if (term.length > 0) {
    const pattern = `%${term}%`;
    query = query.or(`name.ilike.${pattern},ci.ilike.${pattern}`, {
      referencedTable: "members",
    });
  }

  const { data, error, count } = await query
    .order("session_date", {
      referencedTable: "class_sessions",
      ascending: true,
    })
    .order("start_time", {
      referencedTable: "class_sessions",
      ascending: true,
    })
    .order("created_at", { ascending: true })
    .range(offset, offset + BOOKINGS_PAGE_SIZE - 1)
    .returns<BookingListRow[]>();

  if (error) {
    throw new Error(
      `No se pudo cargar el listado de reservas: ${error.message}`,
    );
  }

  const items: BookingListItem[] = (data ?? []).map((row) => {
    const member = firstEmbed(row.members);
    const session = firstEmbed(row.class_sessions);
    const gymClass = session ? firstEmbed(session.classes) : null;

    return {
      id: row.id,
      memberId: row.member_id,
      memberName: member?.name ?? "Miembro eliminado",
      memberCi: member?.ci ?? "—",
      classSessionId: row.class_session_id,
      className: gymClass?.name ?? "Clase eliminada",
      instructor: gymClass?.instructor ?? "—",
      sessionDate: session?.session_date ?? "",
      startTime: session?.start_time ?? "",
      sessionStatus: toClassSessionStatus(session?.status ?? "scheduled"),
      status: toBookingStatus(row.status),
      createdAt: row.created_at,
    };
  });

  const total = count ?? 0;

  return {
    items,
    total,
    page,
    pageSize: BOOKINGS_PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / BOOKINGS_PAGE_SIZE)),
  };
}

/**
 * Participantes activos de una sesión (confirmados y con asistencia).
 * Las reservas canceladas no ocupan cupo y no se listan.
 */
export async function getSessionParticipants(
  sessionId: string,
): Promise<SessionParticipant[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, member_id, status, created_at, members ( id, name, ci, status )",
    )
    .eq("class_session_id", sessionId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: true })
    .returns<ParticipantRow[]>();

  if (error) {
    throw new Error(
      `No se pudieron cargar los participantes: ${error.message}`,
    );
  }

  return (data ?? []).map((row) => {
    const member = firstEmbed(row.members);

    return {
      bookingId: row.id,
      memberId: row.member_id,
      memberName: member?.name ?? "Miembro eliminado",
      memberCi: member?.ci ?? "—",
      memberStatus: toMemberStatus(member?.status ?? "active"),
      status: toBookingStatus(row.status),
      createdAt: row.created_at,
    };
  });
}

/**
 * De todas las suscripciones del miembro, devuelve la que explica mejor si
 * puede reservar: la vigente si existe; si no, la de vencimiento más reciente.
 */
function toBookableMembership(
  subscriptions: SubscriptionEmbed[],
  today: string,
): BookableMembership | null {
  if (subscriptions.length === 0) {
    return null;
  }

  const candidates = subscriptions.map((subscription) => {
    const plan = firstEmbed(subscription.memberships);
    const status = toMembershipStatus(subscription.status);
    const planActive = plan?.is_active ?? false;

    return {
      planName: plan?.name ?? "Plan eliminado",
      status,
      startDate: subscription.start_date,
      endDate: subscription.end_date,
      planActive,
      isCurrent:
        status === "active" &&
        planActive &&
        isMembershipWithinRange(
          subscription.start_date,
          subscription.end_date,
          today,
        ),
    };
  });

  const sorted = [...candidates].sort((left, right) =>
    right.endDate.localeCompare(left.endDate),
  );

  return sorted.find((membership) => membership.isCurrent) ?? sorted[0] ?? null;
}

/**
 * Búsqueda de miembros por nombre o CI para registrar una reserva.
 * Incluye miembros inactivos a propósito: la UI explica por qué no pueden
 * reservar y el RPC vuelve a validarlo en el servidor.
 */
export async function searchBookableMembers(
  query: string,
): Promise<BookableMember[]> {
  const term = sanitizeSearch(query);

  if (term.length < 2) {
    return [];
  }

  const supabase = await createClient();
  const config = await getGymConfig();
  const today = todayISO(config?.timezone);
  const pattern = `%${term}%`;

  const { data, error } = await supabase
    .from("members")
    .select(
      "id, name, ci, status, member_memberships ( start_date, end_date, status, memberships ( name, is_active ) )",
    )
    .or(`name.ilike.${pattern},ci.ilike.${pattern}`)
    .order("name", { ascending: true })
    .limit(MEMBER_SEARCH_LIMIT)
    .returns<MemberSearchRow[]>();

  if (error) {
    throw new Error(`No se pudieron buscar miembros: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    ci: row.ci,
    status: toMemberStatus(row.status),
    membership: toBookableMembership(row.member_memberships ?? [], today),
  }));
}
