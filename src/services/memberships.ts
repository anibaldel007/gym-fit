import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { MembershipPlan } from "@/types/memberships";

async function getMemberCounts(): Promise<
  Map<string, { total: number; active: number }>
> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("member_memberships")
    .select("membership_id, member_id, status");

  if (error) {
    throw new Error(
      `No se pudieron contar los miembros por plan: ${error.message}`,
    );
  }

  const membersByPlan = new Map<string, Set<string>>();
  const activeByPlan = new Map<string, Set<string>>();

  for (const row of data ?? []) {
    const members = membersByPlan.get(row.membership_id) ?? new Set<string>();
    members.add(row.member_id);
    membersByPlan.set(row.membership_id, members);

    if (row.status === "active") {
      const active = activeByPlan.get(row.membership_id) ?? new Set<string>();
      active.add(row.member_id);
      activeByPlan.set(row.membership_id, active);
    }
  }

  const counts = new Map<string, { total: number; active: number }>();

  for (const [planId, members] of membersByPlan) {
    counts.set(planId, {
      total: members.size,
      active: activeByPlan.get(planId)?.size ?? 0,
    });
  }

  return counts;
}

/**
 * Planes de membresía con la cantidad real de miembros asociados.
 * Se ordenan con los activos primero.
 */
export async function getMembershipPlans(): Promise<MembershipPlan[]> {
  const supabase = await createClient();

  const [{ data, error }, counts] = await Promise.all([
    supabase
      .from("memberships")
      .select("*")
      .order("is_active", { ascending: false })
      .order("created_at", { ascending: true }),
    getMemberCounts(),
  ]);

  if (error) {
    throw new Error(
      `No se pudieron cargar los planes de membresía: ${error.message}`,
    );
  }

  return (data ?? []).map((plan) => ({
    id: plan.id,
    name: plan.name,
    price: Number(plan.price),
    durationDays: plan.duration_days,
    benefits: plan.benefits ?? [],
    isActive: plan.is_active,
    createdAt: plan.created_at,
    memberCount: counts.get(plan.id)?.total ?? 0,
    activeCount: counts.get(plan.id)?.active ?? 0,
  }));
}

export async function getMembershipPlanById(id: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("memberships")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(
      `No se pudo cargar el plan de membresía: ${error.message}`,
    );
  }

  return data;
}
