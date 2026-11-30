import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { MissingProfile } from "@/components/layout/missing-profile";
import { getAuthState } from "@/lib/auth/session";

export const instant = false;

/**
 * Layout de impresión: sin sidebar ni navegación del panel. La sesión se valida
 * igual que en el dashboard porque los comprobantes contienen datos personales.
 */
export default async function PrintLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();

  const state = await getAuthState();

  if (state.status === "unauthenticated") {
    redirect("/login");
  }

  if (state.status === "missing-profile") {
    return <MissingProfile email={state.email} />;
  }

  return (
    <div className="min-h-svh bg-white text-neutral-900 print:bg-white">
      {children}
    </div>
  );
}
