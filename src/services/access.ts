import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { getGymConfig } from "@/services/gym-config";
import type {
  AccessHistoryFilters,
  AccessHistoryItem,
  AccessHistoryPage,
  AccessScreenContext,
  AccessStats,
} from "@/types/access";
import {
  toAccessDecision,
  toAccessMethod,
  toAccessReason,
} from "@/types/domain";

export const ACCESS_HISTORY_PAGE_SIZE = 20;

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type MemberEmbed = {
  id: string;
  name: string;
  ci: string;
};

type UserEmbed = {
  full_name: string;
};

type AccessHistoryRow = {
  id: string;
  member_id: string | null;
  decision: string;
  reason: string;
  method: string;
  checked_at: string;
  members: MemberEmbed | MemberEmbed[] | null;
  gym_users: UserEmbed | UserEmbed[] | null;
};

type DayBounds = {
  day: string;
  start_at: string;
  end_at: string;
};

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
 * Mismo enmascarado que aplica `verify_access`: solo los últimos 3 dígitos.
 * El servicio nunca devuelve el CI completo al cliente.
 */
function maskCi(ci: string): string {
  const digits = ci.replace(/\D/g, "");

  if (digits.length <= 3) {
    return "•".repeat(digits.length);
  }

  return `${"•".repeat(digits.length - 3)}${digits.slice(-3)}`;
}

/**
 * Convierte un día del gimnasio en su rango de instantes. La zona horaria vive
 * en `gym_config` y la resuelve PostgreSQL, no TypeScript.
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
 * Contexto de la pantalla de recepción: nombre y zona horaria del gimnasio más
 * el instante del servidor para corregir el reloj del dispositivo.
 */
export const getAccessScreenContext = cache(
  async (): Promise<AccessScreenContext> => {
    const config = await getGymConfig();

    return {
      gymName: config?.gym_name ?? "Fit IA",
      timezone: config?.timezone ?? "America/La_Paz",
      serverNow: new Date().toISOString(),
    };
  },
);

/**
 * Listado paginado de intentos de acceso, del más reciente al más antiguo.
 * El rango de fechas se aplica sobre `checked_at` con los límites que devuelve
 * `gym_day_bounds`, de modo que el día coincide con el del gimnasio.
 */
export async function getAccessHistoryPage(
  filters: AccessHistoryFilters,
): Promise<AccessHistoryPage> {
  const supabase = await createClient();
  const page = Math.max(1, filters.page);
  const offset = (page - 1) * ACCESS_HISTORY_PAGE_SIZE;

  const [fromBounds, toBounds] = await Promise.all([
    filters.from ? getDayBounds(supabase, filters.from) : null,
    filters.to ? getDayBounds(supabase, filters.to) : null,
  ]);

  const term = sanitizeSearch(filters.query);
  const membersEmbed = term
    ? "members!inner ( id, name, ci )"
    : "members ( id, name, ci )";

  let query = supabase
    .from("access_logs")
    .select(
      `id, member_id, decision, reason, method, checked_at, ${membersEmbed}, gym_users ( full_name )`,
      { count: "exact" },
    );

  if (filters.decision !== "all") {
    query = query.eq("decision", filters.decision);
  }

  if (filters.method !== "all") {
    query = query.eq("method", filters.method);
  }

  if (fromBounds) {
    query = query.gte("checked_at", fromBounds.start_at);
  }

  if (toBounds) {
    query = query.lt("checked_at", toBounds.end_at);
  }

  if (term.length > 0) {
    const pattern = `%${term}%`;
    query = query.or(`name.ilike.${pattern},ci.ilike.${pattern}`, {
      referencedTable: "members",
    });
  }

  const { data, error, count } = await query
    .order("checked_at", { ascending: false })
    .range(offset, offset + ACCESS_HISTORY_PAGE_SIZE - 1)
    .returns<AccessHistoryRow[]>();

  if (error) {
    throw new Error(
      `No se pudo cargar el historial de accesos: ${error.message}`,
    );
  }

  const items: AccessHistoryItem[] = (data ?? []).map((row) => {
    const member = firstEmbed(row.members);
    const user = firstEmbed(row.gym_users);

    return {
      id: row.id,
      memberId: row.member_id,
      memberName: member?.name ?? null,
      memberCiMasked: member ? maskCi(member.ci) : null,
      checkedAt: row.checked_at,
      decision: toAccessDecision(row.decision),
      reason: toAccessReason(row.reason),
      method: toAccessMethod(row.method),
      userName: user?.full_name ?? null,
    };
  });

  const total = count ?? 0;

  return {
    items,
    total,
    page,
    pageSize: ACCESS_HISTORY_PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / ACCESS_HISTORY_PAGE_SIZE)),
  };
}

/** Contadores de un día del gimnasio: intentos, permitidos y denegados. */
export async function getAccessStats(day: string): Promise<AccessStats> {
  const supabase = await createClient();
  const bounds = await getDayBounds(supabase, day);

  const base = () =>
    supabase
      .from("access_logs")
      .select("id", { count: "exact", head: true })
      .gte("checked_at", bounds.start_at)
      .lt("checked_at", bounds.end_at);

  const [total, allowed, denied] = await Promise.all([
    base(),
    base().eq("decision", "allowed"),
    base().eq("decision", "denied"),
  ]);

  for (const result of [total, allowed, denied]) {
    if (result.error) {
      throw new Error(
        `No se pudieron cargar los contadores de acceso: ${result.error.message}`,
      );
    }
  }

  return {
    total: total.count ?? 0,
    allowed: allowed.count ?? 0,
    denied: denied.count ?? 0,
  };
}
