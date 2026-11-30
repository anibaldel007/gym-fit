import "server-only";

import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils/date";
import { getGymConfig } from "@/services/gym-config";
import type { BookableMember, BookableMembership } from "@/types/bookings";
import type {
  MemberListFilters,
  MemberListItem,
  MemberMembershipSummary,
  MembersPageResult,
  MembershipOption,
} from "@/types/members";
import {
  isMembershipWithinRange,
  toMemberStatus,
  toMembershipStatus,
  type Member,
  type MembershipStatus,
} from "@/types/domain";

export const MEMBERS_PAGE_SIZE = 10;

type PlanEmbed = { id: string; name: string };

type SubscriptionRow = {
  id: string;
  start_date: string;
  end_date: string;
  status: string;
  membership_id: string;
  memberships: PlanEmbed | PlanEmbed[] | null;
};

type MemberRow = {
  id: string;
  name: string;
  ci: string;
  phone: string | null;
  email: string | null;
  profile_image: string | null;
  status: string;
  created_at: string;
  member_memberships: SubscriptionRow[] | null;
};

type SubscriptionHistoryRow = {
  id: string;
  start_date: string;
  end_date: string;
  price_at_purchase: number;
  status: string;
  created_at: string;
  memberships: PlanEmbed | PlanEmbed[] | null;
};

type PaymentHistoryRow = {
  id: string;
  concept: string;
  amount: number;
  payment_date: string;
  method: string;
  status: string;
  receipt_number: number;
};

type AccessHistoryRow = {
  id: string;
  decision: string;
  reason: string | null;
  method: string;
  checked_at: string;
};

type BookingHistoryRow = {
  id: string;
  status: string;
  created_at: string;
  class_sessions:
    | {
        session_date: string;
        start_time: string;
        classes: { name: string; instructor: string } | { name: string; instructor: string }[] | null;
      }
    | {
        session_date: string;
        start_time: string;
        classes: { name: string; instructor: string } | { name: string; instructor: string }[] | null;
      }[]
    | null;
};

export type MemberProfile = {
  member: Member;
  currentMembership: MemberMembershipSummary | null;
  subscriptions: {
    id: string;
    planName: string;
    startDate: string;
    endDate: string;
    price: number;
    status: MembershipStatus;
    createdAt: string;
  }[];
  payments: {
    id: string;
    concept: string;
    amount: number;
    paymentDate: string;
    method: string;
    status: string;
    receiptNumber: number;
  }[];
  accessLogs: {
    id: string;
    decision: string;
    reason: string | null;
    method: string;
    checkedAt: string;
  }[];
  bookings: {
    id: string;
    status: string;
    createdAt: string;
    className: string;
    instructor: string;
    sessionDate: string;
    startTime: string;
  }[];
};

function firstPlan(value: PlanEmbed | PlanEmbed[] | null): PlanEmbed | null {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function pickSubscription(
  subscriptions: SubscriptionRow[],
): SubscriptionRow | null {
  if (subscriptions.length === 0) {
    return null;
  }

  const sorted = [...subscriptions].sort((left, right) =>
    right.end_date.localeCompare(left.end_date),
  );

  return sorted.find((item) => item.status === "active") ?? sorted[0] ?? null;
}

function toMembershipSummary(
  subscription: SubscriptionRow | null,
  today: string,
): MemberMembershipSummary | null {
  if (!subscription) {
    return null;
  }

  const plan = firstPlan(subscription.memberships);
  const status = toMembershipStatus(subscription.status);

  return {
    planId: subscription.membership_id,
    planName: plan?.name ?? "Plan eliminado",
    startDate: subscription.start_date,
    endDate: subscription.end_date,
    status,
    isCurrent:
      status === "active" &&
      isMembershipWithinRange(subscription.start_date, subscription.end_date, today),
  };
}

function sanitizeSearch(value: string): string {
  return value
    .replace(/[,()%*\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Listado paginado de miembros con su membresía más relevante.
 * La búsqueda y los filtros se ejecutan en Postgres; RLS limita las filas.
 */
export async function getMembersPage(
  filters: MemberListFilters,
): Promise<MembersPageResult> {
  const supabase = await createClient();
  const page = Math.max(1, filters.page);
  const from = (page - 1) * MEMBERS_PAGE_SIZE;
  const to = from + MEMBERS_PAGE_SIZE - 1;

  let membershipMemberIds: string[] | null = null;

  if (filters.membershipId !== "all") {
    const { data: linked, error: linkedError } = await supabase
      .from("member_memberships")
      .select("member_id")
      .eq("membership_id", filters.membershipId);

    if (linkedError) {
      throw new Error(
        `No se pudo filtrar por membresía: ${linkedError.message}`,
      );
    }

    membershipMemberIds = [
      ...new Set((linked ?? []).map((row) => row.member_id)),
    ];

    if (membershipMemberIds.length === 0) {
      return { items: [], total: 0, page, pageSize: MEMBERS_PAGE_SIZE, totalPages: 0 };
    }
  }

  let query = supabase
    .from("members")
    .select(
      `id, name, ci, phone, email, profile_image, status, created_at,
       member_memberships ( id, start_date, end_date, status, membership_id, memberships ( id, name ) )`,
      { count: "exact" },
    );

  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (membershipMemberIds) {
    query = query.in("id", membershipMemberIds);
  }

  const term = sanitizeSearch(filters.query);

  if (term.length > 0) {
    const pattern = `%${term}%`;
    query = query.or(
      `name.ilike.${pattern},ci.ilike.${pattern},phone.ilike.${pattern}`,
    );
  }

  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(from, to)
    .returns<MemberRow[]>();

  if (error) {
    throw new Error(`No se pudo cargar el listado de miembros: ${error.message}`);
  }

  const today = todayISO();

  const items: MemberListItem[] = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    ci: row.ci,
    phone: row.phone,
    email: row.email,
    profileImage: row.profile_image,
    status: toMemberStatus(row.status),
    createdAt: row.created_at,
    membership: toMembershipSummary(
      pickSubscription(row.member_memberships ?? []),
      today,
    ),
  }));

  const total = count ?? 0;

  return {
    items,
    total,
    page,
    pageSize: MEMBERS_PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / MEMBERS_PAGE_SIZE)),
  };
}

export async function getMemberById(id: string): Promise<Member | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("members")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo cargar el miembro: ${error.message}`);
  }

  return data;
}

export async function getMemberProfile(
  memberId: string,
): Promise<MemberProfile | null> {
  const supabase = await createClient();
  const member = await getMemberById(memberId);

  if (!member) {
    return null;
  }

  const [subscriptions, payments, accessLogs, bookings] = await Promise.all([
    supabase
      .from("member_memberships")
      .select(
        "id, start_date, end_date, price_at_purchase, status, created_at, memberships ( id, name )",
      )
      .eq("member_id", memberId)
      .order("end_date", { ascending: false })
      .returns<SubscriptionHistoryRow[]>(),
    supabase
      .from("payments")
      .select("id, concept, amount, payment_date, method, status, receipt_number")
      .eq("member_id", memberId)
      .order("payment_date", { ascending: false })
      .limit(20)
      .returns<PaymentHistoryRow[]>(),
    supabase
      .from("access_logs")
      .select("id, decision, reason, method, checked_at")
      .eq("member_id", memberId)
      .order("checked_at", { ascending: false })
      .limit(20)
      .returns<AccessHistoryRow[]>(),
    supabase
      .from("bookings")
      .select(
        "id, status, created_at, class_sessions ( session_date, start_time, classes ( name, instructor ) )",
      )
      .eq("member_id", memberId)
      .order("created_at", { ascending: false })
      .limit(20)
      .returns<BookingHistoryRow[]>(),
  ]);

  for (const result of [subscriptions, payments, accessLogs, bookings]) {
    if (result.error) {
      throw new Error(
        `No se pudo cargar el historial del miembro: ${result.error.message}`,
      );
    }
  }

  const today = todayISO();
  const subscriptionRows = (subscriptions.data ?? []).map((row) => ({
    ...row,
    memberships: firstPlan(row.memberships),
  }));

  const currentSubscription =
    subscriptionRows.find(
      (row) =>
        row.status === "active" &&
        isMembershipWithinRange(row.start_date, row.end_date, today),
    ) ??
    subscriptionRows.find((row) => row.status === "active") ??
    null;

  return {
    member,
    currentMembership: currentSubscription
      ? toMembershipSummary(
          {
            id: currentSubscription.id,
            start_date: currentSubscription.start_date,
            end_date: currentSubscription.end_date,
            status: currentSubscription.status,
            membership_id: currentSubscription.memberships?.id ?? "",
            memberships: currentSubscription.memberships,
          },
          today,
        )
      : null,
    subscriptions: subscriptionRows.map((row) => ({
      id: row.id,
      planName: row.memberships?.name ?? "Plan eliminado",
      startDate: row.start_date,
      endDate: row.end_date,
      price: Number(row.price_at_purchase),
      status: toMembershipStatus(row.status),
      createdAt: row.created_at,
    })),
    payments: (payments.data ?? []).map((row) => ({
      id: row.id,
      concept: row.concept,
      amount: Number(row.amount),
      paymentDate: row.payment_date,
      method: row.method,
      status: row.status,
      receiptNumber: row.receipt_number,
    })),
    accessLogs: (accessLogs.data ?? []).map((row) => ({
      id: row.id,
      decision: row.decision,
      reason: row.reason,
      method: row.method,
      checkedAt: row.checked_at,
    })),
    bookings: (bookings.data ?? []).map((row) => {
      const session = Array.isArray(row.class_sessions)
        ? (row.class_sessions[0] ?? null)
        : row.class_sessions;
      const gymClass = session
        ? Array.isArray(session.classes)
          ? (session.classes[0] ?? null)
          : session.classes
        : null;

      return {
        id: row.id,
        status: row.status,
        createdAt: row.created_at,
        className: gymClass?.name ?? "Clase eliminada",
        instructor: gymClass?.instructor ?? "—",
        sessionDate: session?.session_date ?? "",
        startTime: session?.start_time ?? "",
      };
    }),
  };
}

/** Resultados máximos de la búsqueda de miembro usada al reservar o cobrar. */
const MEMBER_SEARCH_LIMIT = 8;

/** Longitud mínima del texto de búsqueda antes de consultar Postgres. */
const MEMBER_SEARCH_MIN_LENGTH = 2;

type SearchPlanEmbed = { name: string; is_active: boolean };

type SearchSubscriptionEmbed = {
  start_date: string;
  end_date: string;
  status: string;
  memberships: SearchPlanEmbed | SearchPlanEmbed[] | null;
};

type MemberSearchRow = {
  id: string;
  name: string;
  ci: string;
  status: string;
  member_memberships: SearchSubscriptionEmbed[] | null;
};

function firstEmbed<T>(value: T | T[] | null): T | null {
  if (!value) {
    return null;
  }

  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/**
 * De todas las suscripciones del miembro, devuelve la que explica mejor si
 * puede reservar: la vigente si existe; si no, la de vencimiento más reciente.
 */
function toBookableMembership(
  subscriptions: SearchSubscriptionEmbed[],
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
 * Búsqueda de miembros por nombre o CI con su membresía más relevante.
 * La comparten el diálogo de reservas y el de pagos para no duplicar consultas.
 * Incluye miembros inactivos a propósito: la UI explica por qué no pueden
 * operar y la RPC vuelve a validarlo en el servidor.
 */
export async function searchMembersWithMembership(
  query: string,
): Promise<BookableMember[]> {
  const term = sanitizeSearch(query);

  if (term.length < MEMBER_SEARCH_MIN_LENGTH) {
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

export async function getMembershipOptions(): Promise<MembershipOption[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("memberships")
    .select("id, name, is_active")
    .order("name", { ascending: true });

  if (error) {
    throw new Error(
      `No se pudieron cargar los planes de membresía: ${error.message}`,
    );
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    isActive: row.is_active,
  }));
}
