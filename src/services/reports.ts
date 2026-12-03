import "server-only";

import {
  aggregateActiveMembers,
  aggregateBookings,
  aggregateClassAttendance,
  aggregateCompletedClasses,
  aggregateDeniedAccess,
  aggregateExpiredMemberships,
  aggregateGymEntries,
  aggregatePaymentsByMethod,
  aggregateRegisteredMembers,
  aggregateRenewals,
  aggregateRevenue,
  type ActiveMemberRow,
  type AggregateContext,
  type BookingReportRow,
  type ClassAttendanceRow,
  type CompletedClassRow,
  type DeniedAccessRow,
  type ExpiredMembershipRow,
  type GymEntryRow,
  type PaymentMethodRow,
  type RegisteredMemberRow,
  type RenewalRow,
  type ReportBody,
  type RevenueRow,
} from "@/lib/reports/aggregate";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils/date";
import type { ReportRange } from "@/lib/validations/report";
import { getGymConfig } from "@/services/gym-config";
import {
  REPORT_TITLES,
  type ReportData,
  type ReportSlug,
} from "@/types/reports";

/** Tope de filas de origen por reporte (página y CSV). */
export const REPORT_ROW_LIMIT = 20_000;

/** Lote de PostgREST; el máximo por respuesta también es 1.000. */
const FETCH_PAGE_SIZE = 1_000;

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type RowResult<TRow> = {
  data: TRow[] | null;
  error: { message: string } | null;
};

type RowFetch<TRow> = (
  offset: number,
  limit: number,
) => PromiseLike<RowResult<TRow>>;

type DayBounds = {
  day: string;
  start_at: string;
  end_at: string;
};

type MemberEmbed = { name: string; ci: string };
type MemberStatusEmbed = { name: string; ci: string; status: string };
type PlanEmbed = { name: string; is_active: boolean };
type PlanNameEmbed = { name: string };
type UserEmbed = { full_name: string };
type BookingStatusEmbed = { status: string };

type ActiveMembershipQueryRow = {
  member_id: string;
  start_date: string;
  end_date: string;
  members: MemberStatusEmbed | MemberStatusEmbed[] | null;
  memberships: PlanEmbed | PlanEmbed[] | null;
};

type ExpiredMembershipQueryRow = {
  member_id: string;
  start_date: string;
  end_date: string;
  status: string;
  members: MemberEmbed | MemberEmbed[] | null;
  memberships: PlanNameEmbed | PlanNameEmbed[] | null;
};

type RenewalQueryRow = {
  id: string;
  member_id: string;
  created_at: string;
  start_date: string;
  end_date: string;
  price_at_purchase: number;
  members: MemberEmbed | MemberEmbed[] | null;
  memberships: PlanNameEmbed | PlanNameEmbed[] | null;
};

type MemberIdRow = { id: string; member_id: string };

type RevenueQueryRow = {
  id: string;
  concept: string;
  amount: number;
  payment_date: string;
  method: string;
  status: string;
  receipt_number: number | null;
  members: MemberEmbed | MemberEmbed[] | null;
  gym_users: UserEmbed | UserEmbed[] | null;
};

type PaymentMethodQueryRow = {
  id: string;
  amount: number;
  payment_date: string;
  method: string;
  status: string;
};

type CompletedClassQueryRow = {
  id: string;
  session_date: string;
  start_time: string;
  capacity: number;
  status: string;
  classes: PlanNameEmbed & { instructor: string } | (PlanNameEmbed & { instructor: string })[] | null;
  bookings: BookingStatusEmbed[] | null;
};

type BookingQueryRow = {
  id: string;
  status: string;
  members: MemberEmbed | MemberEmbed[] | null;
  class_sessions:
    | {
        session_date: string;
        start_time: string;
        classes:
          | (PlanNameEmbed & { instructor: string })
          | (PlanNameEmbed & { instructor: string })[]
          | null;
      }
    | {
        session_date: string;
        start_time: string;
        classes:
          | (PlanNameEmbed & { instructor: string })
          | (PlanNameEmbed & { instructor: string })[]
          | null;
      }[]
    | null;
};

type ClassAttendanceQueryRow = {
  id: string;
  class_id: string | null;
  session_date: string;
  status: string;
  classes: (PlanNameEmbed & { instructor: string }) | (PlanNameEmbed & { instructor: string })[] | null;
  bookings: BookingStatusEmbed[] | null;
};

type AccessQueryRow = {
  id: string;
  member_id: string | null;
  decision: string;
  reason: string | null;
  method: string;
  checked_at: string;
  members: MemberEmbed | MemberEmbed[] | null;
  gym_users: UserEmbed | UserEmbed[] | null;
};

/**
 * Error de negocio: el reporte supera el tope de filas de origen. La página lo
 * muestra como estado propio y la exportación CSV responde 400.
 */
export class ReportTooLargeError extends Error {
  readonly code = "report_too_large";
  readonly rowLimit: number;

  constructor(rowLimit: number = REPORT_ROW_LIMIT) {
    super(
      `Acota el rango de fechas: el reporte supera las ${new Intl.NumberFormat(
        "es-BO",
      ).format(rowLimit)} filas`,
    );
    this.name = "ReportTooLargeError";
    this.rowLimit = rowLimit;
  }
}

const REPORT_DESCRIPTIONS: Record<ReportSlug, string> = {
  "registered-members":
    "Altas de miembros registradas en el rango, con su estado actual.",
  "active-members":
    "Fotografía de los miembros con una suscripción vigente al día final del rango.",
  "expired-memberships":
    "Suscripciones cuyo vencimiento cae en el rango y ya pasó.",
  renewals:
    "Membresías registradas por miembros que ya tenían una membresía anterior.",
  revenue:
    "Cobros confirmados por fecha de negocio; los pagos pendientes no suman.",
  "payments-by-method":
    "Distribución de los cobros confirmados entre efectivo, transferencia y POS.",
  "completed-classes":
    "Sesiones de clase marcadas como realizadas por el staff.",
  bookings:
    "Reservas cuya sesión pertenece al rango, en cualquier estado.",
  "class-attendance":
    "Asistencia sobre sesiones ya ocurridas y no canceladas.",
  "gym-entries":
    "Ingresos permitidos registrados en el rango, con ranking de miembros.",
  "denied-access":
    "Intentos denegados registrados en el rango y sus motivos.",
};

function firstEmbed<T>(value: T | T[] | null | undefined): T | null {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/**
 * Convierte un día del gimnasio en su rango de instantes. La zona horaria vive
 * en `gym_config` y la resuelve PostgreSQL, igual que el historial de accesos.
 */
async function getDayBounds(
  supabase: SupabaseClient,
  date: string,
): Promise<DayBounds> {
  const { data, error } = await supabase.rpc("gym_day_bounds", {
    p_date: date,
  });

  if (error) {
    throw new Error(
      `No se pudo calcular el día del gimnasio: ${error.message}`,
    );
  }

  const bounds = data?.[0];

  if (!bounds) {
    throw new Error(`No se pudo calcular el día del gimnasio (${date}).`);
  }

  return bounds;
}

/**
 * Recorre una consulta paginada en lotes de 1.000 filas y acumula el resultado.
 * Lanza `ReportTooLargeError` en cuanto el origen supera `rowLimit`.
 */
export async function fetchAllRows<TRow>(
  fetchPage: RowFetch<TRow>,
  options: { label: string; rowLimit?: number; pageSize?: number },
): Promise<TRow[]> {
  const pageSize = options.pageSize ?? FETCH_PAGE_SIZE;
  const rowLimit = options.rowLimit ?? REPORT_ROW_LIMIT;
  const rows: TRow[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await fetchPage(offset, pageSize);

    if (error) {
      throw new Error(
        `No se pudo consultar ${options.label}: ${error.message}`,
      );
    }

    const batch = data ?? [];
    rows.push(...batch);

    if (rows.length > rowLimit) {
      throw new ReportTooLargeError(rowLimit);
    }

    if (batch.length < pageSize) {
      return rows;
    }

    offset += pageSize;
  }
}

async function loadRegisteredMembers(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<RegisteredMemberRow>(
    (offset, limit) =>
      supabase
        .from("members")
        .select("id, name, ci, phone, email, status, created_at")
        .gte("created_at", context.rangeStart)
        .lt("created_at", context.rangeEnd)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<RegisteredMemberRow[]>(),
    { label: "los miembros registrados", rowLimit },
  );

  return aggregateRegisteredMembers(rows, context);
}

async function loadActiveMembers(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<ActiveMembershipQueryRow>(
    (offset, limit) =>
      supabase
        .from("member_memberships")
        .select(
          "member_id, start_date, end_date, members!inner ( name, ci, status ), memberships!inner ( name, is_active )",
        )
        .eq("status", "active")
        .eq("members.status", "active")
        .eq("memberships.is_active", true)
        .lte("start_date", context.to)
        .gte("end_date", context.to)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<ActiveMembershipQueryRow[]>(),
    { label: "los miembros activos", rowLimit },
  );

  const flat: ActiveMemberRow[] = [];

  for (const row of rows) {
    const member = firstEmbed(row.members);
    const plan = firstEmbed(row.memberships);

    if (!member || !plan) {
      continue;
    }

    flat.push({
      member_id: row.member_id,
      member_name: member.name,
      member_ci: member.ci,
      member_status: member.status,
      membership_name: plan.name,
      plan_is_active: plan.is_active,
      start_date: row.start_date,
      end_date: row.end_date,
    });
  }

  return aggregateActiveMembers(flat, context);
}

async function loadExpiredMemberships(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<ExpiredMembershipQueryRow>(
    (offset, limit) =>
      supabase
        .from("member_memberships")
        .select(
          "member_id, start_date, end_date, status, members ( name, ci ), memberships ( name )",
        )
        .in("status", ["active", "expired"])
        .gte("end_date", context.from)
        .lte("end_date", context.to)
        .lt("end_date", context.today)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<ExpiredMembershipQueryRow[]>(),
    { label: "las membresías vencidas", rowLimit },
  );

  const flat: ExpiredMembershipRow[] = [];

  for (const row of rows) {
    const member = firstEmbed(row.members);
    const plan = firstEmbed(row.memberships);

    flat.push({
      member_id: row.member_id,
      member_name: member?.name ?? "Miembro eliminado",
      member_ci: member?.ci ?? "—",
      membership_name: plan?.name ?? null,
      start_date: row.start_date,
      end_date: row.end_date,
      status: row.status,
    });
  }

  return aggregateExpiredMemberships(flat, context);
}

async function loadRenewals(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  // Primero se identifican los miembros con altas en el rango; después se trae
  // todo su historial para comparar con la membresía anterior.
  const inRange = await fetchAllRows<MemberIdRow>(
    (offset, limit) =>
      supabase
        .from("member_memberships")
        .select("id, member_id")
        .gte("created_at", context.rangeStart)
        .lt("created_at", context.rangeEnd)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<MemberIdRow[]>(),
    { label: "las renovaciones", rowLimit },
  );

  const memberIds = [...new Set(inRange.map((row) => row.member_id))];

  if (memberIds.length === 0) {
    return aggregateRenewals([], context);
  }

  const rows = await fetchAllRows<RenewalQueryRow>(
    (offset, limit) =>
      supabase
        .from("member_memberships")
        .select(
          "id, member_id, created_at, start_date, end_date, price_at_purchase, members ( name, ci ), memberships ( name )",
        )
        .in("member_id", memberIds)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<RenewalQueryRow[]>(),
    { label: "las renovaciones", rowLimit },
  );

  const flat: RenewalRow[] = rows.map((row) => {
    const member = firstEmbed(row.members);
    const plan = firstEmbed(row.memberships);

    return {
      id: row.id,
      member_id: row.member_id,
      member_name: member?.name ?? "Miembro eliminado",
      member_ci: member?.ci ?? "—",
      membership_name: plan?.name ?? null,
      created_at: row.created_at,
      start_date: row.start_date,
      end_date: row.end_date,
      price_at_purchase: Number(row.price_at_purchase),
    };
  });

  return aggregateRenewals(flat, context);
}

async function loadRevenue(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<RevenueQueryRow>(
    (offset, limit) =>
      supabase
        .from("payments")
        .select(
          "id, concept, amount, payment_date, method, status, receipt_number, members ( name, ci ), gym_users ( full_name )",
        )
        .eq("status", "paid")
        .gte("payment_date", context.from)
        .lte("payment_date", context.to)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<RevenueQueryRow[]>(),
    { label: "los ingresos económicos", rowLimit },
  );

  const flat: RevenueRow[] = rows.map((row) => {
    const member = firstEmbed(row.members);
    const user = firstEmbed(row.gym_users);

    return {
      id: row.id,
      member_name: member?.name ?? "Miembro eliminado",
      member_ci: member?.ci ?? "—",
      concept: row.concept,
      amount: Number(row.amount),
      payment_date: row.payment_date,
      method: row.method,
      status: row.status,
      receipt_number: row.receipt_number,
      user_name: user?.full_name ?? null,
    };
  });

  return aggregateRevenue(flat, context);
}

async function loadPaymentsByMethod(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<PaymentMethodQueryRow>(
    (offset, limit) =>
      supabase
        .from("payments")
        .select("id, amount, payment_date, method, status")
        .eq("status", "paid")
        .gte("payment_date", context.from)
        .lte("payment_date", context.to)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<PaymentMethodQueryRow[]>(),
    { label: "los pagos por método", rowLimit },
  );

  const flat: PaymentMethodRow[] = rows.map((row) => ({
    amount: Number(row.amount),
    payment_date: row.payment_date,
    method: row.method,
    status: row.status,
  }));

  return aggregatePaymentsByMethod(flat, context);
}

async function loadCompletedClasses(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<CompletedClassQueryRow>(
    (offset, limit) =>
      supabase
        .from("class_sessions")
        .select(
          "id, session_date, start_time, capacity, status, classes ( name, instructor ), bookings ( status )",
        )
        .eq("status", "completed")
        .gte("session_date", context.from)
        .lte("session_date", context.to)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<CompletedClassQueryRow[]>(),
    { label: "las clases realizadas", rowLimit },
  );

  const flat: CompletedClassRow[] = rows.map((row) => {
    const gymClass = firstEmbed(row.classes);

    return {
      id: row.id,
      session_date: row.session_date,
      start_time: row.start_time,
      capacity: row.capacity,
      status: row.status,
      class_name: gymClass?.name ?? null,
      instructor: gymClass?.instructor ?? null,
      bookings: row.bookings ?? [],
    };
  });

  return aggregateCompletedClasses(flat, context);
}

async function loadBookings(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<BookingQueryRow>(
    (offset, limit) =>
      supabase
        .from("bookings")
        .select(
          "id, status, members ( name, ci ), class_sessions!inner ( session_date, start_time, classes ( name, instructor ) )",
        )
        .gte("class_sessions.session_date", context.from)
        .lte("class_sessions.session_date", context.to)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<BookingQueryRow[]>(),
    { label: "las reservas", rowLimit },
  );

  const flat: BookingReportRow[] = [];

  for (const row of rows) {
    const session = firstEmbed(row.class_sessions);

    if (!session) {
      continue;
    }

    const member = firstEmbed(row.members);
    const gymClass = firstEmbed(session.classes);

    flat.push({
      member_name: member?.name ?? "Miembro eliminado",
      member_ci: member?.ci ?? "—",
      class_name: gymClass?.name ?? null,
      instructor: gymClass?.instructor ?? null,
      session_date: session.session_date,
      start_time: session.start_time,
      status: row.status,
    });
  }

  return aggregateBookings(flat, context);
}

async function loadClassAttendance(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await fetchAllRows<ClassAttendanceQueryRow>(
    (offset, limit) =>
      supabase
        .from("class_sessions")
        .select(
          "id, class_id, session_date, status, classes ( name, instructor ), bookings ( status )",
        )
        .neq("status", "cancelled")
        .gte("session_date", context.from)
        .lte("session_date", context.to)
        .lte("session_date", context.today)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<ClassAttendanceQueryRow[]>(),
    { label: "la asistencia a clases", rowLimit },
  );

  const flat: ClassAttendanceRow[] = rows.map((row) => {
    const gymClass = firstEmbed(row.classes);

    return {
      session_id: row.id,
      class_id: row.class_id,
      class_name: gymClass?.name ?? null,
      instructor: gymClass?.instructor ?? null,
      session_date: row.session_date,
      status: row.status,
      bookings: row.bookings ?? [],
    };
  });

  return aggregateClassAttendance(flat, context);
}

async function loadAccessRows(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
  decision: "allowed" | "denied",
): Promise<AccessQueryRow[]> {
  return fetchAllRows<AccessQueryRow>(
    (offset, limit) =>
      supabase
        .from("access_logs")
        .select(
          "id, member_id, decision, reason, method, checked_at, members ( name, ci ), gym_users ( full_name )",
        )
        .eq("decision", decision)
        .gte("checked_at", context.rangeStart)
        .lt("checked_at", context.rangeEnd)
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1)
        .returns<AccessQueryRow[]>(),
    {
      label:
        decision === "allowed"
          ? "los ingresos al gimnasio"
          : "los intentos denegados",
      rowLimit,
    },
  );
}

async function loadGymEntries(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await loadAccessRows(supabase, context, rowLimit, "allowed");

  const flat: GymEntryRow[] = rows.map((row) => {
    const member = firstEmbed(row.members);
    const user = firstEmbed(row.gym_users);

    return {
      member_id: row.member_id,
      member_name: member?.name ?? null,
      member_ci: member?.ci ?? null,
      decision: row.decision,
      method: row.method,
      checked_at: row.checked_at,
      user_name: user?.full_name ?? null,
    };
  });

  return aggregateGymEntries(flat, context);
}

async function loadDeniedAccess(
  supabase: SupabaseClient,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  const rows = await loadAccessRows(supabase, context, rowLimit, "denied");

  const flat: DeniedAccessRow[] = rows.map((row) => {
    const member = firstEmbed(row.members);
    const user = firstEmbed(row.gym_users);

    return {
      member_id: row.member_id,
      member_name: member?.name ?? null,
      member_ci: member?.ci ?? null,
      decision: row.decision,
      reason: row.reason ?? "",
      method: row.method,
      checked_at: row.checked_at,
      user_name: user?.full_name ?? null,
    };
  });

  return aggregateDeniedAccess(flat, context);
}

async function buildReportBody(
  supabase: SupabaseClient,
  slug: ReportSlug,
  context: AggregateContext,
  rowLimit: number,
): Promise<ReportBody> {
  switch (slug) {
    case "registered-members":
      return loadRegisteredMembers(supabase, context, rowLimit);
    case "active-members":
      return loadActiveMembers(supabase, context, rowLimit);
    case "expired-memberships":
      return loadExpiredMemberships(supabase, context, rowLimit);
    case "renewals":
      return loadRenewals(supabase, context, rowLimit);
    case "revenue":
      return loadRevenue(supabase, context, rowLimit);
    case "payments-by-method":
      return loadPaymentsByMethod(supabase, context, rowLimit);
    case "completed-classes":
      return loadCompletedClasses(supabase, context, rowLimit);
    case "bookings":
      return loadBookings(supabase, context, rowLimit);
    case "class-attendance":
      return loadClassAttendance(supabase, context, rowLimit);
    case "gym-entries":
      return loadGymEntries(supabase, context, rowLimit);
    case "denied-access":
      return loadDeniedAccess(supabase, context, rowLimit);
  }
}

export type GetReportDataOptions = {
  /** Tope de filas de origen; por defecto 20.000. */
  rowLimit?: number;
};

/**
 * Datos completos de un reporte: métricas, tabla (sin recortar) y gráficos.
 * La página recorta la tabla a 100 filas y el CSV usa todas las filas.
 */
export async function getReportData(
  slug: ReportSlug,
  range: ReportRange,
  options: GetReportDataOptions = {},
): Promise<ReportData> {
  const supabase = await createClient();
  const config = await getGymConfig();
  const timezone = config?.timezone ?? "America/La_Paz";
  const rowLimit = options.rowLimit ?? REPORT_ROW_LIMIT;

  const [fromBounds, toBounds] = await Promise.all([
    getDayBounds(supabase, range.from),
    getDayBounds(supabase, range.to),
  ]);

  const context: AggregateContext = {
    from: range.from,
    to: range.to,
    today: todayISO(timezone),
    timezone,
    rangeStart: fromBounds.start_at,
    rangeEnd: toBounds.end_at,
  };

  const body = await buildReportBody(supabase, slug, context, rowLimit);

  return {
    slug,
    title: REPORT_TITLES[slug],
    description: REPORT_DESCRIPTIONS[slug],
    ...body,
  };
}
