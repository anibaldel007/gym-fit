import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { toGymRole, type SessionUser } from "@/types/domain";

export type AuthState =
  | { status: "unauthenticated" }
  | { status: "missing-profile"; email: string | null }
  | { status: "authenticated"; user: SessionUser };

/**
 * Estado de autenticación de la request actual.
 * Usa getClaims() (verifica la firma del JWT) en lugar de getSession().
 */
export const getAuthState = cache(async (): Promise<AuthState> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) {
    return { status: "unauthenticated" };
  }

  const userId = data.claims.sub;
  const email =
    typeof data.claims.email === "string" ? data.claims.email : null;

  const { data: profile, error: profileError } = await supabase
    .from("gym_users")
    .select("id, full_name, role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    throw new Error(`No se pudo cargar el perfil del usuario: ${profileError.message}`);
  }

  if (!profile) {
    return { status: "missing-profile", email };
  }

  return {
    status: "authenticated",
    user: {
      id: profile.id,
      email,
      fullName: profile.full_name,
      role: toGymRole(profile.role),
    },
  };
});

export async function requireUser(): Promise<SessionUser> {
  const state = await getAuthState();

  if (state.status === "unauthenticated") {
    redirect("/login");
  }

  if (state.status === "missing-profile") {
    throw new Error(
      "La cuenta autenticada no tiene un perfil de Fit IA asociado.",
    );
  }

  return state.user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();

  if (user.role !== "admin") {
    redirect("/dashboard?error=forbidden");
  }

  return user;
}
