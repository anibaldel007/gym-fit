import "server-only";

import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils/date";
import { getGymConfig } from "@/services/gym-config";
import { toPaymentMethod, toPaymentStatus } from "@/types/domain";
import type {
  ActivePlanOption,
  PaymentListFilters,
  PaymentListItem,
  PaymentReceipt,
  PaymentsPageResult,
  PaymentStats,
} from "@/types/payments";

export const PAYMENTS_PAGE_SIZE = 15;

/** Filas por lote al recorrer importes (el agregado de PostgREST está deshabilitado). */
const SUM_PAGE_SIZE = 1000;

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type MemberEmbed = { id: string; name: string; ci: string };
type PlanEmbed = { name: string };
type UserEmbed = { full_name: string };

type SubscriptionEmbed = {
  membership_id: string;
  start_date: string;
  end_date: string;
  memberships: PlanEmbed | PlanEmbed[] | null;
};

type PaymentRow = {
  id: string;
  member_id: string;
  amount: number;
  concept: string;
  payment_date: string;
  method: string;
  status: string;
  notes: string | null;
  receipt_number: number;
  paid_at: string | null;
  created_at: string;
  members: MemberEmbed | MemberEmbed[] | null;
  member_memberships: SubscriptionEmbed | SubscriptionEmbed[] | null;
  gym_users: UserEmbed | UserEmbed[] | null;
};

type ReceiptRow = {
  id: string;
  receipt_number: number;
  status: string;
  concept: string;
  amount: number;
  payment_date: string;
  paid_at: string | null;
  method: string;
  notes: string | null;
  members: MemberEmbed | MemberEmbed[] | null;
  member_memberships: SubscriptionEmbed | SubscriptionEmbed[] | null;
  gym_users: UserEmbed | UserEmbed[] | null;
};

type SumRow = {
  amount: number;
  members: { id: string } | { id: string }[] | null;
};

type SumFilters = {
  status: "paid" | "pending";
  method?: PaymentListFilters["method"];
  from?: string;
  to?: string;
  term?: string;
};

/**
 * Los embeds van con `!inner` para que la búsqueda por nombre o CI filtre en
 * Postgres y el conteo de páginas coincida con las filas devueltas.
 */
const PAYMENT_SELECT = `
  id, member_id, amount, concept, payment_date, method, status,
  notes, receipt_number, paid_at, created_at,
  members!inner ( id, name, ci ),
  member_memberships ( membership_id, start_date, end_date, memberships ( name ) ),
  gym_users ( full_name )
`;

const RECEIPT_SELECT = `
  id, receipt_number, status, concept, amount, payment_date, paid_at,
  method, notes,
  members ( name, ci ),
  member_memberships ( start_date, end_date, memberships ( name ) ),
  gym_users ( full_name )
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

function toListItem(row: PaymentRow): PaymentListItem {
  const member = firstEmbed(row.members);
  const subscription = firstEmbed(row.member_memberships);
  const plan = subscription ? firstEmbed(subscription.memberships) : null;
  const registeredBy = firstEmbed(row.gym_users);

  return {
    id: row.id,
    memberId: row.member_id,
    memberName: member?.name ?? "Miembro eliminado",
    memberCi: member?.ci ?? "—",
    concept: row.concept,
    amount: Number(row.amount),
    paymentDate: row.payment_date,
    method: toPaymentMethod(row.method),
    status: toPaymentStatus(row.status),
    notes: row.notes,
    receiptNumber: row.receipt_number,
    paidAt: row.paid_at,
    planName: plan?.name ?? null,
    membershipId: subscription?.membership_id ?? null,
    startDate: subscription?.start_date ?? null,
    endDate: subscription?.end_date ?? null,
    registeredByName: registeredBy?.full_name ?? null,
    createdAt: row.created_at,
  };
}

/**
 * Recorre los pagos que cumplen el filtro y acumula importe y cantidad.
 * Se pagina porque los agregados de PostgREST están deshabilitados en el
 * proyecto y un mes con muchos cobros no cabe en una sola respuesta.
 */
async function sumPayments(
  supabase: SupabaseClient,
  filters: SumFilters,
): Promise<{ amount: number; count: number }> {
  const term = filters.term ? sanitizeSearch(filters.term) : "";
  const pattern = term.length > 0 ? `%${term}%` : null;

  let amount = 0;
  let count = 0;
  let offset = 0;

  while (true) {
    let query = supabase
      .from("payments")
      .select("amount, members!inner ( id )")
      .eq("status", filters.status);

    if (filters.method && filters.method !== "all") {
      query = query.eq("method", filters.method);
    }

    if (filters.from) {
      query = query.gte("payment_date", filters.from);
    }

    if (filters.to) {
      query = query.lte("payment_date", filters.to);
    }

    if (pattern) {
      query = query.or(`name.ilike.${pattern},ci.ilike.${pattern}`, {
        referencedTable: "members",
      });
    }

    const { data, error } = await query
      .order("id", { ascending: true })
      .range(offset, offset + SUM_PAGE_SIZE - 1)
      .returns<SumRow[]>();

    if (error) {
      throw new Error(`No se pudieron sumar los pagos: ${error.message}`);
    }

    const rows = data ?? [];
    amount += rows.reduce((sum, row) => sum + Number(row.amount), 0);
    count += rows.length;

    if (rows.length < SUM_PAGE_SIZE) {
      break;
    }

    offset += SUM_PAGE_SIZE;
  }

  return { amount, count };
}

/**
 * Listado paginado de pagos con el total cobrado del mismo filtro.
 * Ordena por fecha de negocio y, a igual fecha, por registro más reciente.
 */
export async function getPaymentsPage(
  filters: PaymentListFilters,
): Promise<PaymentsPageResult> {
  const supabase = await createClient();
  const page = Math.max(1, filters.page);
  const offset = (page - 1) * PAYMENTS_PAGE_SIZE;
  const term = sanitizeSearch(filters.query);

  let query = supabase
    .from("payments")
    .select(PAYMENT_SELECT, { count: "exact" });

  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters.method !== "all") {
    query = query.eq("method", filters.method);
  }

  if (filters.from) {
    query = query.gte("payment_date", filters.from);
  }

  if (filters.to) {
    query = query.lte("payment_date", filters.to);
  }

  if (term.length > 0) {
    const pattern = `%${term}%`;
    query = query.or(`name.ilike.${pattern},ci.ilike.${pattern}`, {
      referencedTable: "members",
    });
  }

  // El total excluye pendientes: con el filtro en `pending` no hay nada que sumar.
  const paidTotalPromise =
    filters.status === "pending"
      ? Promise.resolve({ amount: 0, count: 0 })
      : sumPayments(supabase, {
          status: "paid",
          method: filters.method,
          from: filters.from,
          to: filters.to,
          term,
        });

  const [listResult, paidTotal] = await Promise.all([
    query
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + PAYMENTS_PAGE_SIZE - 1)
      .returns<PaymentRow[]>(),
    paidTotalPromise,
  ]);

  if (listResult.error) {
    throw new Error(
      `No se pudo cargar el listado de pagos: ${listResult.error.message}`,
    );
  }

  const items = (listResult.data ?? []).map(toListItem);
  const total = listResult.count ?? 0;

  return {
    items,
    total,
    paidTotal: paidTotal.amount,
    page,
    pageSize: PAYMENTS_PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / PAYMENTS_PAGE_SIZE)),
  };
}

/**
 * Totales operativos del módulo: hoy y mes solo con pagos `paid`; el pendiente
 * por cobrar solo con `pending`. Las fechas usan la zona del gimnasio.
 */
export async function getPaymentStats(): Promise<PaymentStats> {
  const supabase = await createClient();
  const config = await getGymConfig();
  const today = todayISO(config?.timezone);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [todayStats, monthStats, pendingStats] = await Promise.all([
    sumPayments(supabase, { status: "paid", from: today, to: today }),
    sumPayments(supabase, { status: "paid", from: monthStart, to: today }),
    sumPayments(supabase, { status: "pending" }),
  ]);

  return {
    todayAmount: todayStats.amount,
    todayCount: todayStats.count,
    monthAmount: monthStats.amount,
    monthCount: monthStats.count,
    pendingAmount: pendingStats.amount,
    pendingCount: pendingStats.count,
  };
}

/** Comprobante con los datos del gimnasio y el período contratado. */
export async function getPaymentReceipt(
  paymentId: string,
): Promise<PaymentReceipt | null> {
  const supabase = await createClient();
  const config = await getGymConfig();

  const { data, error } = await supabase
    .from("payments")
    .select(RECEIPT_SELECT)
    .eq("id", paymentId)
    .maybeSingle<ReceiptRow>();

  if (error) {
    throw new Error(`No se pudo cargar el comprobante: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  const member = firstEmbed(data.members);
  const subscription = firstEmbed(data.member_memberships);
  const plan = subscription ? firstEmbed(subscription.memberships) : null;
  const registeredBy = firstEmbed(data.gym_users);

  return {
    id: data.id,
    receiptNumber: data.receipt_number,
    status: toPaymentStatus(data.status),
    concept: data.concept,
    amount: Number(data.amount),
    paymentDate: data.payment_date,
    paidAt: data.paid_at,
    method: toPaymentMethod(data.method),
    notes: data.notes,
    memberName: member?.name ?? "Miembro eliminado",
    memberCi: member?.ci ?? "—",
    planName: plan?.name ?? null,
    startDate: subscription?.start_date ?? null,
    endDate: subscription?.end_date ?? null,
    registeredByName: registeredBy?.full_name ?? null,
    gym: {
      name: config?.gym_name ?? "Fit IA",
      address: config?.address ?? null,
      phone: config?.phone ?? null,
      email: config?.email ?? null,
      timezone: config?.timezone ?? "America/La_Paz",
    },
  };
}

/** Planes habilitados para asociar a un cobro nuevo. */
export async function getActivePlanOptions(): Promise<ActivePlanOption[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("memberships")
    .select("id, name, price, duration_days")
    .eq("is_active", true)
    .order("price", { ascending: true })
    .order("name", { ascending: true })
    .returns<
      { id: string; name: string; price: number; duration_days: number }[]
    >();

  if (error) {
    throw new Error(`No se pudieron cargar los planes: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    price: Number(row.price),
    durationDays: row.duration_days,
  }));
}
