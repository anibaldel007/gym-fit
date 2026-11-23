import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MissingProfile } from "@/components/layout/missing-profile";
import { getAuthState } from "@/lib/auth/session";
import { getGymConfig } from "@/services/gym-config";

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Todo el panel depende de la sesión: se renderiza por request, nunca en el
  // prerender estático. Evita que Supabase Auth (validación de expiración con
  // Date.now()) se ejecute durante el prerender.
  await connection();

  const state = await getAuthState();

  if (state.status === "unauthenticated") {
    redirect("/login");
  }

  if (state.status === "missing-profile") {
    return <MissingProfile email={state.email} />;
  }

  const config = await getGymConfig();

  return (
    <DashboardShell
      user={state.user}
      gymName={config?.gym_name ?? "Fit IA"}
    >
      {children}
    </DashboardShell>
  );
}
