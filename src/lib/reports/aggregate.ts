/**
 * Agregadores puros de los reportes (SPEC 05).
 *
 * No importan `server-only`, ni el alias `@/`, ni dependen de Supabase: reciben
 * filas crudas ya aplanadas y devuelven el cuerpo de `ReportData`. Así el script
 * `scripts/verify-reports.mjs` puede importarlos con el type stripping de Node.
 *
 * Solo se usa sintaxis de TypeScript borrable (sin `enum`).
 */

export type ReportColumnFormat =
  | "text"
  | "integer"
  | "currency"
  | "date"
  | "datetime"
  | "percent";

export type ReportColumn = {
  key: string;
  label: string;
  format?: ReportColumnFormat;
  align?: "left" | "right";
};

export type ReportCell = string | number | null;
export type ReportRow = Record<string, ReportCell>;

export type ReportTable = {
  columns: ReportColumn[];
  rows: ReportRow[];
  total: number;
};

export type ReportMetric = { label: string; value: string; hint?: string };
export type ReportSeriesPoint = { bucket: string; value: number };
export type ReportSlice = { label: string; value: number };

export type ReportBody = {
  metrics: ReportMetric[];
  table: ReportTable;
  series?: ReportSeriesPoint[];
  distribution?: ReportSlice[];
  ranking?: ReportTable;
  seriesFormat?: "currency" | "integer";
  distributionFormat?: "currency" | "integer";
};

export type AggregateContext = {
  /** Extremos inclusivos del rango, como fechas ISO del gimnasio. */
  from: string;
  to: string;
  /** Hoy en la zona del gimnasio. */
  today: string;
  timezone: string;
  /** Instantes ISO para comparar columnas timestamptz. */
  rangeStart: string;
  rangeEnd: string;
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  pos: "POS",
};

const MEMBER_STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  inactive: "Inactivo",
};

const MEMBERSHIP_STATUS_LABELS: Record<string, string> = {
  active: "Vigente",
  pending: "Pendiente",
  expired: "Vencida",
  cancelled: "Cancelada",
};

const BOOKING_STATUS_LABELS: Record<string, string> = {
  confirmed: "Confirmada",
  cancelled: "Cancelada",
  attended: "Asistió",
};

const ACCESS_METHOD_LABELS: Record<string, string> = {
  voice: "Dictado por voz",
  manual: "Manual",
};

const ACCESS_REASON_LABELS: Record<string, string> = {
  allowed: "Acceso permitido",
  invalid_ci: "CI inválido",
  ci_not_found: "CI no registrado",
  member_inactive: "Miembro inactivo",
  membership_disabled: "Membresía desactivada",
  membership_pending: "Membresía pendiente",
  membership_not_started: "Membresía todavía no vigente",
  membership_expired: "Membresía vencida",
  no_membership: "No existe una suscripción vigente",
  already_checked_in: "El miembro ya se registró hoy",
};

// ---------------------------------------------------------------------------
// Helpers de fecha y formato
// ---------------------------------------------------------------------------

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDecimal(value: number, digits: number): string {
  return new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("es-BO").format(value);
}

function formatBs(value: number): string {
  return `${formatDecimal(value, 2)} Bs`;
}

function formatPercent(value: number): string {
  return `${formatDecimal(value, 1)} %`;
}

function parseDay(value: string): number {
  return Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(parseDay(isoDate));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to) - parseDay(from)) / 86_400_000);
}

function rangeDays(context: AggregateContext): number {
  return daysBetween(context.from, context.to) + 1;
}

function isDailyRange(context: AggregateContext): boolean {
  return rangeDays(context) <= 31;
}

function dayBuckets(from: string, to: string): string[] {
  const buckets: string[] = [];
  let cursor = from;
  let guard = 0;

  while (cursor <= to && guard <= 400) {
    buckets.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }

  return buckets;
}

function monthBuckets(from: string, to: string): string[] {
  const buckets: string[] = [];
  const end = to.slice(0, 7);
  let [year, month] = from.slice(0, 7).split("-").map(Number);
  let guard = 0;

  while (guard <= 400) {
    const key = `${year}-${String(month).padStart(2, "0")}`;

    if (key > end) {
      break;
    }

    buckets.push(key);
    month += 1;

    if (month > 12) {
      month = 1;
      year += 1;
    }

    guard += 1;
  }

  return buckets;
}

function bucketKeys(context: AggregateContext): string[] {
  return isDailyRange(context)
    ? dayBuckets(context.from, context.to)
    : monthBuckets(context.from, context.to);
}

function bucketOf(dateKey: string, context: AggregateContext): string {
  return isDailyRange(context) ? dateKey.slice(0, 10) : dateKey.slice(0, 7);
}

function countSeries(
  dates: string[],
  context: AggregateContext,
): ReportSeriesPoint[] {
  const buckets = bucketKeys(context);
  const totals = new Map<string, number>(buckets.map((bucket) => [bucket, 0]));

  for (const date of dates) {
    const key = bucketOf(date, context);

    if (totals.has(key)) {
      totals.set(key, (totals.get(key) ?? 0) + 1);
    }
  }

  return buckets.map((bucket) => ({ bucket, value: totals.get(bucket) ?? 0 }));
}

function sumSeries(
  entries: Array<{ date: string; value: number }>,
  context: AggregateContext,
): ReportSeriesPoint[] {
  const buckets = bucketKeys(context);
  const totals = new Map<string, number>(buckets.map((bucket) => [bucket, 0]));

  for (const entry of entries) {
    const key = bucketOf(entry.date, context);

    if (totals.has(key)) {
      totals.set(key, (totals.get(key) ?? 0) + entry.value);
    }
  }

  return buckets.map((bucket) => ({ bucket, value: totals.get(bucket) ?? 0 }));
}

function withinInstant(
  value: string | null | undefined,
  start: string,
  end: string,
): boolean {
  const parsed = Date.parse(String(value ?? ""));
  return (
    Number.isFinite(parsed) &&
    parsed >= Date.parse(start) &&
    parsed < Date.parse(end)
  );
}

function withinDate(
  value: string | null | undefined,
  from: string,
  to: string,
): boolean {
  const day = String(value ?? "").slice(0, 10);
  return day >= from && day <= to;
}

/** Fecha local (YYYY-MM-DD) de un instante en la zona del gimnasio. */
function localDate(instant: string, timeZone: string): string {
  const date = new Date(instant);

  if (Number.isNaN(date.getTime())) {
    return instant.slice(0, 10);
  }

  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Hora local (HH:MM) de un instante en la zona del gimnasio. */
function localTime(instant: string, timeZone: string): string {
  const date = new Date(instant);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? "00";

  return `${read("hour")}:${read("minute")}`;
}

function labelOf(
  labels: Record<string, string>,
  value: string | null | undefined,
): string {
  const key = String(value ?? "");
  return labels[key] ?? key;
}

/** Mismo enmascarado que el historial: solo quedan visibles los últimos 3 dígitos. */
function maskCi(ci: string | null | undefined): string {
  const digits = String(ci ?? "").replace(/\D/g, "");

  if (digits.length === 0) {
    return "—";
  }

  if (digits.length <= 3) {
    return "•".repeat(digits.length);
  }

  return `${"•".repeat(digits.length - 3)}${digits.slice(-3)}`;
}

function metric(
  label: string,
  value: string,
  hint?: string,
): ReportMetric {
  return hint ? { label, value, hint } : { label, value };
}

function topValue(
  counts: Map<string, number>,
  fallback = "—",
): { label: string; count: number } {
  let best: { label: string; count: number } | null = null;

  for (const [label, count] of counts) {
    if (!best || count > best.count) {
      best = { label, count };
    }
  }

  return best ?? { label: fallback, count: 0 };
}

// ---------------------------------------------------------------------------
// 1. Miembros registrados
// ---------------------------------------------------------------------------

export type RegisteredMemberRow = {
  id: string;
  name: string;
  ci: string;
  phone: string | null;
  email: string | null;
  status: string;
  created_at: string;
};

export function aggregateRegisteredMembers(
  rows: RegisteredMemberRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter((row) =>
      withinInstant(row.created_at, context.rangeStart, context.rangeEnd),
    )
    .sort((left, right) => right.created_at.localeCompare(left.created_at));

  const active = inside.filter((row) => row.status === "active").length;

  return {
    metrics: [
      metric("Altas del período", formatCount(inside.length)),
      metric("Miembros activos", formatCount(active)),
      metric("Miembros inactivos", formatCount(inside.length - active)),
    ],
    table: {
      columns: [
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "phone", label: "Teléfono" },
        { key: "createdAt", label: "Fecha de alta", format: "date" },
        { key: "status", label: "Estado" },
      ],
      rows: inside.map((row) => ({
        member: row.name,
        ci: row.ci,
        phone: row.phone ?? "—",
        createdAt: localDate(row.created_at, context.timezone),
        status: labelOf(MEMBER_STATUS_LABELS, row.status),
      })),
      total: inside.length,
    },
    series: countSeries(
      inside.map((row) => localDate(row.created_at, context.timezone)),
      context,
    ),
    seriesFormat: "integer",
  };
}

// ---------------------------------------------------------------------------
// 2. Miembros activos (fotografía al final del rango)
// ---------------------------------------------------------------------------

export type ActiveMemberRow = {
  member_id: string;
  member_name: string;
  member_ci: string;
  member_status: string;
  membership_name: string | null;
  plan_is_active: boolean | null;
  start_date: string;
  end_date: string;
};

export function aggregateActiveMembers(
  rows: ActiveMemberRow[],
  context: AggregateContext,
): ReportBody {
  const latest = new Map<string, ActiveMemberRow>();

  for (const row of rows) {
    if (
      row.member_status !== "active" ||
      row.plan_is_active !== true ||
      !row.membership_name ||
      row.start_date > context.to ||
      row.end_date < context.to
    ) {
      continue;
    }

    const current = latest.get(row.member_id);

    if (
      !current ||
      row.end_date > current.end_date ||
      (row.end_date === current.end_date && row.start_date > current.start_date)
    ) {
      latest.set(row.member_id, row);
    }
  }

  const members = [...latest.values()].sort((left, right) =>
    left.member_name.localeCompare(right.member_name, "es"),
  );

  const planCounts = new Map<string, number>();

  for (const member of members) {
    const plan = member.membership_name ?? "Plan eliminado";
    planCounts.set(plan, (planCounts.get(plan) ?? 0) + 1);
  }

  const expiringSoon = members.filter(
    (member) => daysBetween(context.to, member.end_date) <= 7,
  ).length;

  return {
    metrics: [
      metric(
        "Miembros activos",
        formatCount(members.length),
        `Al ${context.to} en la zona del gimnasio`,
      ),
      metric("Planes con miembros", formatCount(planCounts.size)),
      metric("Vencen en 7 días o menos", formatCount(expiringSoon)),
    ],
    table: {
      columns: [
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "plan", label: "Plan" },
        { key: "start", label: "Inicio", format: "date" },
        { key: "end", label: "Vencimiento", format: "date" },
        {
          key: "daysLeft",
          label: "Días restantes",
          format: "integer",
          align: "right",
        },
      ],
      rows: members.map((member) => ({
        member: member.member_name,
        ci: member.member_ci,
        plan: member.membership_name ?? "Plan eliminado",
        start: member.start_date,
        end: member.end_date,
        daysLeft: Math.max(0, daysBetween(context.to, member.end_date)),
      })),
      total: members.length,
    },
    distribution: [...planCounts.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((left, right) => right.value - left.value),
    distributionFormat: "integer",
  };
}

// ---------------------------------------------------------------------------
// 3. Membresías vencidas
// ---------------------------------------------------------------------------

export type ExpiredMembershipRow = {
  member_id: string;
  member_name: string;
  member_ci: string;
  membership_name: string | null;
  start_date: string;
  end_date: string;
  status: string;
};

export function aggregateExpiredMemberships(
  rows: ExpiredMembershipRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter(
      (row) =>
        (row.status === "active" || row.status === "expired") &&
        withinDate(row.end_date, context.from, context.to) &&
        row.end_date < context.today,
    )
    .sort((left, right) => right.end_date.localeCompare(left.end_date));

  const planCounts = new Map<string, number>();
  const memberIds = new Set<string>();

  for (const row of inside) {
    const plan = row.membership_name ?? "Plan eliminado";
    planCounts.set(plan, (planCounts.get(plan) ?? 0) + 1);
    memberIds.add(row.member_id);
  }

  const topPlan = topValue(planCounts);

  return {
    metrics: [
      metric("Membresías vencidas", formatCount(inside.length)),
      metric("Miembros distintos", formatCount(memberIds.size)),
      metric(
        "Plan más afectado",
        topPlan.label,
        topPlan.count > 0 ? `${formatCount(topPlan.count)} vencimientos` : undefined,
      ),
    ],
    table: {
      columns: [
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "plan", label: "Plan" },
        { key: "start", label: "Inicio", format: "date" },
        { key: "end", label: "Vencimiento", format: "date" },
        { key: "status", label: "Estado" },
      ],
      rows: inside.map((row) => ({
        member: row.member_name,
        ci: row.member_ci,
        plan: row.membership_name ?? "Plan eliminado",
        start: row.start_date,
        end: row.end_date,
        status: labelOf(MEMBERSHIP_STATUS_LABELS, row.status),
      })),
      total: inside.length,
    },
    distribution: [...planCounts.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((left, right) => right.value - left.value),
    distributionFormat: "integer",
  };
}

// ---------------------------------------------------------------------------
// 4. Renovaciones
// ---------------------------------------------------------------------------

export type RenewalRow = {
  id: string;
  member_id: string;
  member_name: string;
  member_ci: string;
  membership_name: string | null;
  created_at: string;
  start_date: string;
  end_date: string;
  price_at_purchase: number;
};

/**
 * `rows` debe incluir todas las membresías de los miembros que tuvieron alguna
 * alta en el rango, para poder comparar con la anterior del mismo miembro.
 */
export function aggregateRenewals(
  rows: RenewalRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter((row) =>
      withinInstant(row.created_at, context.rangeStart, context.rangeEnd),
    )
    .sort((left, right) => right.created_at.localeCompare(left.created_at));

  const firstCreatedAt = new Map<string, string>();

  for (const row of rows) {
    const current = firstCreatedAt.get(row.member_id);

    if (!current || Date.parse(row.created_at) < Date.parse(current)) {
      firstCreatedAt.set(row.member_id, row.created_at);
    }
  }

  const renewals = inside.filter((row) => {
    const first = firstCreatedAt.get(row.member_id);
    return first !== undefined && Date.parse(first) < Date.parse(row.created_at);
  });

  const memberIds = new Set(renewals.map((row) => row.member_id));
  const amount = renewals.reduce(
    (total, row) => total + toNumber(row.price_at_purchase),
    0,
  );

  return {
    metrics: [
      metric("Renovaciones", formatCount(renewals.length)),
      metric("Miembros distintos", formatCount(memberIds.size)),
      metric("Monto registrado", formatBs(amount)),
    ],
    table: {
      columns: [
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "plan", label: "Plan" },
        { key: "createdAt", label: "Fecha de registro", format: "datetime" },
        { key: "start", label: "Inicio", format: "date" },
        { key: "end", label: "Vencimiento", format: "date" },
        { key: "amount", label: "Monto", format: "currency", align: "right" },
      ],
      rows: renewals.map((row) => ({
        member: row.member_name,
        ci: row.member_ci,
        plan: row.membership_name ?? "Plan eliminado",
        createdAt: row.created_at,
        start: row.start_date,
        end: row.end_date,
        amount: toNumber(row.price_at_purchase),
      })),
      total: renewals.length,
    },
    series: countSeries(
      renewals.map((row) => localDate(row.created_at, context.timezone)),
      context,
    ),
    seriesFormat: "integer",
  };
}

// ---------------------------------------------------------------------------
// 5. Ingresos económicos
// ---------------------------------------------------------------------------

export type RevenueRow = {
  id: string;
  member_name: string;
  member_ci: string;
  concept: string;
  amount: number;
  payment_date: string;
  method: string;
  status: string;
  receipt_number: number | null;
  user_name: string | null;
};

export function aggregateRevenue(
  rows: RevenueRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter(
      (row) =>
        row.status === "paid" &&
        withinDate(row.payment_date, context.from, context.to),
    )
    .sort((left, right) => right.payment_date.localeCompare(left.payment_date));

  const total = inside.reduce((sum, row) => sum + toNumber(row.amount), 0);
  const average = inside.length > 0 ? total / inside.length : 0;

  return {
    metrics: [
      metric("Total cobrado", formatBs(total), "Solo pagos confirmados"),
      metric("Cantidad de pagos", formatCount(inside.length)),
      metric("Ticket promedio", formatBs(average)),
    ],
    table: {
      columns: [
        { key: "date", label: "Fecha", format: "date" },
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "concept", label: "Concepto" },
        { key: "method", label: "Método" },
        {
          key: "receipt",
          label: "Comprobante",
          format: "integer",
          align: "right",
        },
        { key: "amount", label: "Monto", format: "currency", align: "right" },
        { key: "user", label: "Registrado por" },
      ],
      rows: inside.map((row) => ({
        date: row.payment_date,
        member: row.member_name,
        ci: row.member_ci,
        concept: row.concept,
        method: labelOf(PAYMENT_METHOD_LABELS, row.method),
        receipt: row.receipt_number,
        amount: toNumber(row.amount),
        user: row.user_name ?? "—",
      })),
      total: inside.length,
    },
    series: sumSeries(
      inside.map((row) => ({
        date: row.payment_date,
        value: toNumber(row.amount),
      })),
      context,
    ),
    seriesFormat: "currency",
  };
}

// ---------------------------------------------------------------------------
// 6. Pagos por método
// ---------------------------------------------------------------------------

export type PaymentMethodRow = {
  amount: number;
  payment_date: string;
  method: string;
  status: string;
};

export function aggregatePaymentsByMethod(
  rows: PaymentMethodRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows.filter(
    (row) =>
      row.status === "paid" &&
      withinDate(row.payment_date, context.from, context.to),
  );
  const total = inside.reduce((sum, row) => sum + toNumber(row.amount), 0);
  const methods = ["cash", "transfer", "pos"];

  const tableRows = methods.map((method) => {
    const matching = inside.filter((row) => row.method === method);
    const amount = matching.reduce((sum, row) => sum + toNumber(row.amount), 0);
    const share = total > 0 ? (amount / total) * 100 : 0;

    return {
      method: labelOf(PAYMENT_METHOD_LABELS, method),
      count: matching.length,
      total: amount,
      share,
    };
  });

  const top = tableRows.reduce(
    (best, row) => (row.total > best.total ? row : best),
    tableRows[0] ?? { method: "—", count: 0, total: 0, share: 0 },
  );

  return {
    metrics: [
      metric("Total cobrado", formatBs(total), "Solo pagos confirmados"),
      metric("Cantidad de pagos", formatCount(inside.length)),
      metric(
        "Método principal",
        top.total > 0 ? top.method : "—",
        top.total > 0 ? formatBs(top.total) : undefined,
      ),
    ],
    table: {
      columns: [
        { key: "method", label: "Método" },
        {
          key: "count",
          label: "Pagos",
          format: "integer",
          align: "right",
        },
        { key: "total", label: "Total", format: "currency", align: "right" },
        {
          key: "share",
          label: "Porcentaje",
          format: "percent",
          align: "right",
        },
      ],
      rows: tableRows,
      total: tableRows.length,
    },
    distribution: tableRows.map((row) => ({
      label: row.method,
      value: row.total,
    })),
    distributionFormat: "currency",
  };
}

// ---------------------------------------------------------------------------
// 7. Clases realizadas
// ---------------------------------------------------------------------------

export type BookingStatusRow = { status: string };

export type CompletedClassRow = {
  id: string;
  session_date: string;
  start_time: string;
  capacity: number;
  status: string;
  class_name: string | null;
  instructor: string | null;
  bookings: BookingStatusRow[] | null;
};

export function aggregateCompletedClasses(
  rows: CompletedClassRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter(
      (row) =>
        row.status === "completed" &&
        withinDate(row.session_date, context.from, context.to),
    )
    .sort((left, right) =>
      `${right.session_date}${right.start_time}`.localeCompare(
        `${left.session_date}${left.start_time}`,
      ),
    );

  let bookingsTotal = 0;
  let attendedTotal = 0;

  const tableRows = inside.map((row) => {
    const statuses = (row.bookings ?? []).map((booking) => booking.status);
    const bookings = statuses.filter(
      (status) => status === "confirmed" || status === "attended",
    ).length;
    const attended = statuses.filter((status) => status === "attended").length;
    bookingsTotal += bookings;
    attendedTotal += attended;

    return {
      className: row.class_name ?? "Clase eliminada",
      instructor: row.instructor ?? "—",
      date: row.session_date,
      time: row.start_time.slice(0, 5),
      capacity: row.capacity,
      bookings,
      attended,
    };
  });

  return {
    metrics: [
      metric("Sesiones realizadas", formatCount(inside.length)),
      metric("Reservas", formatCount(bookingsTotal)),
      metric("Asistieron", formatCount(attendedTotal)),
    ],
    table: {
      columns: [
        { key: "className", label: "Clase" },
        { key: "instructor", label: "Instructor" },
        { key: "date", label: "Fecha", format: "date" },
        { key: "time", label: "Hora" },
        {
          key: "capacity",
          label: "Capacidad",
          format: "integer",
          align: "right",
        },
        { key: "bookings", label: "Reservas", format: "integer", align: "right" },
        {
          key: "attended",
          label: "Asistieron",
          format: "integer",
          align: "right",
        },
      ],
      rows: tableRows,
      total: tableRows.length,
    },
  };
}

// ---------------------------------------------------------------------------
// 8. Reservas
// ---------------------------------------------------------------------------

export type BookingReportRow = {
  member_name: string;
  member_ci: string;
  class_name: string | null;
  instructor: string | null;
  session_date: string;
  start_time: string;
  status: string;
};

export function aggregateBookings(
  rows: BookingReportRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter((row) => withinDate(row.session_date, context.from, context.to))
    .sort((left, right) =>
      `${right.session_date}${right.start_time}`.localeCompare(
        `${left.session_date}${left.start_time}`,
      ),
    );

  const confirmed = inside.filter((row) => row.status === "confirmed").length;
  const cancelled = inside.filter((row) => row.status === "cancelled").length;
  const attended = inside.filter((row) => row.status === "attended").length;

  return {
    metrics: [
      metric("Reservas", formatCount(inside.length)),
      metric("Confirmadas", formatCount(confirmed)),
      metric("Canceladas", formatCount(cancelled)),
      metric("Asistieron", formatCount(attended)),
    ],
    table: {
      columns: [
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "className", label: "Clase" },
        { key: "instructor", label: "Instructor" },
        { key: "date", label: "Fecha", format: "date" },
        { key: "time", label: "Hora" },
        { key: "status", label: "Estado" },
      ],
      rows: inside.map((row) => ({
        member: row.member_name,
        ci: row.member_ci,
        className: row.class_name ?? "Clase eliminada",
        instructor: row.instructor ?? "—",
        date: row.session_date,
        time: row.start_time.slice(0, 5),
        status: labelOf(BOOKING_STATUS_LABELS, row.status),
      })),
      total: inside.length,
    },
  };
}

// ---------------------------------------------------------------------------
// 9. Asistencia a clases
// ---------------------------------------------------------------------------

export type ClassAttendanceRow = {
  session_id: string;
  class_id: string | null;
  class_name: string | null;
  instructor: string | null;
  session_date: string;
  status: string;
  bookings: BookingStatusRow[] | null;
};

type ClassAttendanceGroup = {
  className: string;
  instructor: string;
  sessions: number;
  bookings: number;
  attended: number;
};

export function aggregateClassAttendance(
  rows: ClassAttendanceRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows.filter(
    (row) =>
      row.status !== "cancelled" &&
      row.session_date <= context.today &&
      withinDate(row.session_date, context.from, context.to),
  );

  const groups = new Map<string, ClassAttendanceGroup>();
  let bookingsTotal = 0;
  let attendedTotal = 0;

  for (const row of inside) {
    const key = row.class_id ?? row.class_name ?? "Clase eliminada";
    const statuses = (row.bookings ?? []).map((booking) => booking.status);
    const bookings = statuses.filter(
      (status) => status === "confirmed" || status === "attended",
    ).length;
    const attended = statuses.filter((status) => status === "attended").length;
    const group = groups.get(key) ?? {
      className: row.class_name ?? "Clase eliminada",
      instructor: row.instructor ?? "—",
      sessions: 0,
      bookings: 0,
      attended: 0,
    };

    group.sessions += 1;
    group.bookings += bookings;
    group.attended += attended;
    groups.set(key, group);

    bookingsTotal += bookings;
    attendedTotal += attended;
  }

  const tableRows = [...groups.values()]
    .map((group) => ({
      ...group,
      rate:
        group.bookings > 0 ? (group.attended / group.bookings) * 100 : 0,
    }))
    .sort((left, right) => left.className.localeCompare(right.className, "es"));

  const globalRate =
    bookingsTotal > 0 ? (attendedTotal / bookingsTotal) * 100 : 0;

  return {
    metrics: [
      metric("Tasa de asistencia", formatPercent(globalRate)),
      metric("Sesiones contabilizadas", formatCount(inside.length)),
      metric("Asistencias", formatCount(attendedTotal)),
    ],
    table: {
      columns: [
        { key: "className", label: "Clase" },
        { key: "instructor", label: "Instructor" },
        {
          key: "sessions",
          label: "Sesiones",
          format: "integer",
          align: "right",
        },
        { key: "bookings", label: "Reservas", format: "integer", align: "right" },
        {
          key: "attended",
          label: "Asistieron",
          format: "integer",
          align: "right",
        },
        {
          key: "rate",
          label: "Tasa",
          format: "percent",
          align: "right",
        },
      ],
      rows: tableRows,
      total: tableRows.length,
    },
  };
}

// ---------------------------------------------------------------------------
// 10. Ingresos al gimnasio
// ---------------------------------------------------------------------------

export type GymEntryRow = {
  member_id: string | null;
  member_name: string | null;
  member_ci: string | null;
  decision: string;
  method: string;
  checked_at: string;
  user_name: string | null;
};

export function aggregateGymEntries(
  rows: GymEntryRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter(
      (row) =>
        row.decision === "allowed" &&
        withinInstant(row.checked_at, context.rangeStart, context.rangeEnd),
    )
    .sort((left, right) => right.checked_at.localeCompare(left.checked_at));

  const entriesByDay = new Map<string, number>();
  const byMember = new Map<
    string,
    { name: string; ci: string; count: number; last: string }
  >();

  for (const row of inside) {
    const day = localDate(row.checked_at, context.timezone);
    entriesByDay.set(day, (entriesByDay.get(day) ?? 0) + 1);

    if (!row.member_id) {
      continue;
    }

    const current = byMember.get(row.member_id) ?? {
      name: row.member_name ?? "Miembro eliminado",
      ci: maskCi(row.member_ci),
      count: 0,
      last: row.checked_at,
    };
    current.count += 1;

    if (row.checked_at > current.last) {
      current.last = row.checked_at;
    }

    byMember.set(row.member_id, current);
  }

  const topDay = [...entriesByDay.entries()].sort((left, right) =>
    right[1] === left[1]
      ? left[0].localeCompare(right[0])
      : right[1] - left[1],
  )[0];
  const total = inside.length;
  const days = Math.max(1, rangeDays(context));
  const average = total / days;

  const rankingRows = [...byMember.entries()]
    .sort((left, right) => {
      if (right[1].count !== left[1].count) {
        return right[1].count - left[1].count;
      }

      return left[1].name.localeCompare(right[1].name, "es");
    })
    .slice(0, 10)
    .map(([, entry]) => ({
      member: entry.name,
      ci: entry.ci,
      entries: entry.count,
      last: entry.last,
    }));

  const series = countSeries(
    inside.map((row) => localDate(row.checked_at, context.timezone)),
    context,
  );

  return {
    metrics: [
      metric(
        "Ingresos al gimnasio",
        formatCount(total),
        "Un ingreso permitido por miembro y día",
      ),
      metric(
        "Promedio diario",
        formatDecimal(average, 1),
        `Sobre ${formatCount(days)} días del rango`,
      ),
      metric(
        "Día con más ingresos",
        topDay ? topDay[0].split("-").reverse().join("/") : "—",
        topDay ? `${formatCount(topDay[1])} ingresos` : undefined,
      ),
    ],
    table: {
      columns: [
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "date", label: "Fecha", format: "date" },
        { key: "time", label: "Hora" },
        { key: "method", label: "Método" },
        { key: "user", label: "Registrado por" },
      ],
      rows: inside.map((row) => ({
        member: row.member_name ?? "Miembro eliminado",
        ci: maskCi(row.member_ci),
        date: localDate(row.checked_at, context.timezone),
        time: localTime(row.checked_at, context.timezone),
        method: labelOf(ACCESS_METHOD_LABELS, row.method),
        user: row.user_name ?? "—",
      })),
      total: inside.length,
    },
    series,
    ranking: {
      columns: [
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        {
          key: "entries",
          label: "Ingresos",
          format: "integer",
          align: "right",
        },
        {
          key: "last",
          label: "Último ingreso",
          format: "datetime",
        },
      ],
      rows: rankingRows,
      total: rankingRows.length,
    },
    seriesFormat: "integer",
  };
}

// ---------------------------------------------------------------------------
// 11. Intentos denegados
// ---------------------------------------------------------------------------

export type DeniedAccessRow = {
  member_id: string | null;
  member_name: string | null;
  member_ci: string | null;
  decision: string;
  reason: string;
  method: string;
  checked_at: string;
  user_name: string | null;
};

export function aggregateDeniedAccess(
  rows: DeniedAccessRow[],
  context: AggregateContext,
): ReportBody {
  const inside = rows
    .filter(
      (row) =>
        row.decision === "denied" &&
        withinInstant(row.checked_at, context.rangeStart, context.rangeEnd),
    )
    .sort((left, right) => right.checked_at.localeCompare(left.checked_at));

  const reasonCounts = new Map<string, number>();
  const memberIds = new Set<string>();

  for (const row of inside) {
    const reason = labelOf(ACCESS_REASON_LABELS, row.reason);
    reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);

    if (row.member_id) {
      memberIds.add(row.member_id);
    }
  }

  const topReason = topValue(reasonCounts);

  return {
    metrics: [
      metric("Intentos denegados", formatCount(inside.length)),
      metric(
        "Motivo más frecuente",
        topReason.label,
        topReason.count > 0
          ? `${formatCount(topReason.count)} intentos`
          : undefined,
      ),
      metric("Miembros afectados", formatCount(memberIds.size)),
    ],
    table: {
      columns: [
        { key: "date", label: "Fecha", format: "date" },
        { key: "time", label: "Hora" },
        { key: "member", label: "Miembro" },
        { key: "ci", label: "CI" },
        { key: "reason", label: "Motivo" },
        { key: "method", label: "Método" },
        { key: "user", label: "Registrado por" },
      ],
      rows: inside.map((row) => ({
        date: localDate(row.checked_at, context.timezone),
        time: localTime(row.checked_at, context.timezone),
        member: row.member_name ?? "CI no registrado",
        ci: maskCi(row.member_ci),
        reason: labelOf(ACCESS_REASON_LABELS, row.reason),
        method: labelOf(ACCESS_METHOD_LABELS, row.method),
        user: row.user_name ?? "—",
      })),
      total: inside.length,
    },
    distribution: [...reasonCounts.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((left, right) => right.value - left.value),
    distributionFormat: "integer",
  };
}
