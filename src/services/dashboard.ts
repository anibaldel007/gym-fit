import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  addDaysISO,
  lastMonths,
  monthKeyOf,
  todayISO,
} from "@/lib/utils/date";
import { getGymConfig } from "@/services/gym-config";

export type DashboardStats = {
  totalMembers: number;
  activeMembers: number;
  expiredMemberships: number;
  expiringSoon: number;
  monthRevenue: number;
  todayRevenue: number;
  classesToday: number;
  accessToday: number;
};

export type MembersGrowthPoint = {
  month: string;
  total: number;
  nuevos: number;
};

export type RevenuePoint = {
  month: string;
  ingresos: number;
};

export type PlanDistribution = {
  name: string;
  members: number;
  isActive: boolean;
};

export type RecentMember = {
  id: string;
  name: string;
  ci: string;
  createdAt: string;
};

export type UpcomingExpiration = {
  memberId: string;
  memberName: string;
  planName: string;
  endDate: string;
  daysLeft: number;
};

export type RecentPayment = {
  id: string;
  memberName: string;
  concept: string;
  amount: number;
  paymentDate: string;
  status: string;
  method: string;
};

export type RecentAccess = {
  id: string;
  memberName: string;
  decision: string;
  method: string;
  checkedAt: string;
};

export type UpcomingSession = {
  id: string;
  className: string;
  instructor: string;
  sessionDate: string;
  startTime: string;
  capacity: number;
};

export type DashboardData = {
  timezone: string;
  gymName: string;
  stats: DashboardStats;
  membersGrowth: MembersGrowthPoint[];
  revenueByMonth: RevenuePoint[];
  planDistribution: PlanDistribution[];
  recentMembers: RecentMember[];
  upcomingExpirations: UpcomingExpiration[];
  recentPayments: RecentPayment[];
  recentAccess: RecentAccess[];
  upcomingSessions: UpcomingSession[];
};

type CountQuery = {
  count: number | null;
  error: { message: string } | null;
};

function readCount(result: CountQuery, label: string): number {
  if (result.error) {
    throw new Error(
      `No se pudo consultar ${label} en Supabase: ${result.error.message}`,
    );
  }

  return result.count ?? 0;
}

/**
 * Convierte una fecha local del gimnasio a un instante UTC.
 * Se usa para comparar columnas timestamptz respetando America/La_Paz.
 */
function zonedMidnightUtc(isoDate: string, timeZone: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  const guess = new Date(Date.UTC(year, month - 1, day));

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const parts = formatter.formatToParts(guess);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((item) => item.type === type);
    return part ? Number(part.value) : 0;
  };

  const asUtc = Date.UTC(
    read("year"),
    read("month") - 1,
    read("day"),
    read("hour"),
    read("minute"),
    read("second"),
  );

  return new Date(guess.getTime() - (asUtc - guess.getTime()));
}

type PaidPaymentRow = {
  amount: number;
  payment_date: string;
};

type DistributionRow = {
  membership_id: string;
  memberships: { name: string; is_active: boolean } | { name: string; is_active: boolean }[] | null;
};

type UpcomingExpirationRow = {
  end_date: string;
  member_id: string;
  memberships: { name: string } | { name: string }[] | null;
  members: { name: string } | { name: string }[] | null;
};

type MemberNameEmbed = { name: string } | { name: string }[] | null;

type RecentPaymentRow = {
  id: string;
  concept: string;
  amount: number;
  payment_date: string;
  status: string;
  method: string;
  members: MemberNameEmbed;
};

type RecentAccessRow = {
  id: string;
  decision: string;
  method: string;
  checked_at: string;
  members: MemberNameEmbed;
};

type UpcomingSessionRow = {
  id: string;
  session_date: string;
  start_time: string;
  capacity: number;
  classes: { name: string; instructor: string } | { name: string; instructor: string }[] | null;
};

type GrowthRow = {
  created_at: string;
};

function firstName(value: MemberNameEmbed): string {
  if (!value) {
    return "Miembro eliminado";
  }

  const entry = Array.isArray(value) ? (value[0] ?? null) : value;
  return entry?.name ?? "Miembro eliminado";
}

function firstNamed<T extends { name: string }>(
  value: T | T[] | null,
): T | null {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await createClient();
  const config = await getGymConfig();
  const timezone = config?.timezone ?? "America/La_Paz";

  const today = todayISO(timezone);
  const monthKey = today.slice(0, 7);
  const months = lastMonths(6, timezone);
  const windowStart = `${months[0]?.key ?? monthKey}-01`;
  const tomorrow = addDaysISO(today, 1);
  const weekAhead = addDaysISO(today, 7);
  const dayStart = zonedMidnightUtc(today, timezone).toISOString();
  const dayEnd = zonedMidnightUtc(tomorrow, timezone).toISOString();
  const windowStartInstant = zonedMidnightUtc(
    windowStart,
    timezone,
  ).toISOString();

  const monthWindows = months.map((bucket) => {
    const [year, month] = bucket.key.split("-").map(Number);
    const start = `${bucket.key}-01`;
    const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const end = addDaysISO(nextMonth, -1);
    return { ...bucket, start, end };
  });

  const [
    totalMembers,
    activeMembers,
    expiredMemberships,
    expiringSoon,
    classesToday,
    accessToday,
    paidPayments,
    membersCreated,
    membersBeforeWindow,
    distributionRows,
    recentMembers,
    upcomingExpirationRows,
    recentPaymentRows,
    recentAccessRows,
    upcomingSessionRows,
  ] = await Promise.all([
    supabase.from("members").select("id", { count: "exact", head: true }),
    supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase
      .from("member_memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .lt("end_date", today),
    supabase
      .from("member_memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .gte("end_date", today)
      .lte("end_date", weekAhead),
    supabase
      .from("class_sessions")
      .select("id", { count: "exact", head: true })
      .eq("session_date", today)
      .eq("status", "scheduled"),
    supabase
      .from("access_logs")
      .select("id", { count: "exact", head: true })
      .gte("checked_at", dayStart)
      .lt("checked_at", dayEnd),
    supabase
      .from("payments")
      .select("amount, payment_date")
      .eq("status", "paid")
      .gte("payment_date", windowStart)
      .returns<PaidPaymentRow[]>(),
    supabase
      .from("members")
      .select("created_at")
      .gte("created_at", windowStartInstant)
      .returns<GrowthRow[]>(),
    supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .lt("created_at", windowStartInstant),
    supabase
      .from("member_memberships")
      .select("membership_id, memberships ( name, is_active )")
      .eq("status", "active")
      .lte("start_date", today)
      .gte("end_date", today)
      .limit(1000)
      .returns<DistributionRow[]>(),
    supabase
      .from("members")
      .select("id, name, ci, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("member_memberships")
      .select("end_date, member_id, memberships ( name ), members ( name )")
      .eq("status", "active")
      .gte("end_date", today)
      .order("end_date", { ascending: true })
      .limit(5)
      .returns<UpcomingExpirationRow[]>(),
    supabase
      .from("payments")
      .select(
        "id, concept, amount, payment_date, status, method, members ( name )",
      )
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<RecentPaymentRow[]>(),
    supabase
      .from("access_logs")
      .select("id, decision, method, checked_at, members ( name )")
      .order("checked_at", { ascending: false })
      .limit(5)
      .returns<RecentAccessRow[]>(),
    supabase
      .from("class_sessions")
      .select(
        "id, session_date, start_time, capacity, classes ( name, instructor )",
      )
      .eq("status", "scheduled")
      .gte("session_date", today)
      .order("session_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(5)
      .returns<UpcomingSessionRow[]>(),
  ]);

  for (const result of [
    paidPayments,
    membersCreated,
    membersBeforeWindow,
    distributionRows,
    recentMembers,
    upcomingExpirationRows,
    recentPaymentRows,
    recentAccessRows,
    upcomingSessionRows,
  ]) {
    if (result.error) {
      throw new Error(
        `No se pudieron cargar los datos del panel: ${result.error.message}`,
      );
    }
  }

  const payments = paidPayments.data ?? [];
  const monthRevenue = payments
    .filter((row) => monthKeyOf(row.payment_date) === monthKey)
    .reduce((sum, row) => sum + Number(row.amount), 0);
  const todayRevenue = payments
    .filter((row) => row.payment_date === today)
    .reduce((sum, row) => sum + Number(row.amount), 0);

  const revenueByMonth: RevenuePoint[] = months.map((bucket) => ({
    month: bucket.label,
    ingresos: payments
      .filter((row) => monthKeyOf(row.payment_date) === bucket.key)
      .reduce((sum, row) => sum + Number(row.amount), 0),
  }));

  const createdRows = membersCreated.data ?? [];
  const membersBefore = readCount(membersBeforeWindow, "los miembros previos");
  const membersGrowth: MembersGrowthPoint[] = monthWindows.map((window) => ({
    month: window.label,
    total:
      membersBefore +
      createdRows.filter((row) => row.created_at.slice(0, 10) <= window.end)
        .length,
    nuevos: createdRows.filter((row) => {
      const created = row.created_at.slice(0, 10);
      return created >= window.start && created <= window.end;
    }).length,
  }));

  const planMap = new Map<string, PlanDistribution>();
  for (const row of distributionRows.data ?? []) {
    const plan = firstNamed(row.memberships);
    const name = plan?.name ?? "Plan eliminado";
    const existing = planMap.get(row.membership_id) ?? {
      name,
      members: 0,
      isActive: plan?.is_active ?? false,
    };
    existing.members += 1;
    planMap.set(row.membership_id, existing);
  }

  const planDistribution = [...planMap.values()].sort(
    (left, right) => right.members - left.members,
  );

  return {
    timezone,
    gymName: config?.gym_name ?? "Fit IA",
    stats: {
      totalMembers: readCount(totalMembers, "los miembros"),
      activeMembers: readCount(activeMembers, "los miembros activos"),
      expiredMemberships: readCount(
        expiredMemberships,
        "las membresías vencidas",
      ),
      expiringSoon: readCount(expiringSoon, "las membresías por vencer"),
      monthRevenue,
      todayRevenue,
      classesToday: readCount(classesToday, "las clases de hoy"),
      accessToday: readCount(accessToday, "los accesos de hoy"),
    },
    membersGrowth,
    revenueByMonth,
    planDistribution,
    recentMembers: (recentMembers.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      ci: row.ci,
      createdAt: row.created_at,
    })),
    upcomingExpirations: (upcomingExpirationRows.data ?? []).map((row) => {
      const plan = firstNamed(row.memberships);
      const member = firstNamed(row.members);
      const endDate = row.end_date;
      const daysLeft = Math.round(
        (Date.parse(`${endDate}T00:00:00Z`) -
          Date.parse(`${today}T00:00:00Z`)) /
          86_400_000,
      );

      return {
        memberId: row.member_id,
        memberName: member?.name ?? "Miembro",
        planName: plan?.name ?? "Plan eliminado",
        endDate,
        daysLeft,
      };
    }),
    recentPayments: (recentPaymentRows.data ?? []).map((row) => ({
      id: row.id,
      memberName: firstName(row.members),
      concept: row.concept,
      amount: Number(row.amount),
      paymentDate: row.payment_date,
      status: row.status,
      method: row.method,
    })),
    recentAccess: (recentAccessRows.data ?? []).map((row) => ({
      id: row.id,
      memberName: firstName(row.members),
      decision: row.decision,
      method: row.method,
      checkedAt: row.checked_at,
    })),
    upcomingSessions: (upcomingSessionRows.data ?? []).map((row) => {
      const gymClass = firstNamed(row.classes);
      return {
        id: row.id,
        className: gymClass?.name ?? "Clase eliminada",
        instructor: gymClass?.instructor ?? "—",
        sessionDate: row.session_date,
        startTime: row.start_time,
        capacity: row.capacity,
      };
    }),
  };
}
