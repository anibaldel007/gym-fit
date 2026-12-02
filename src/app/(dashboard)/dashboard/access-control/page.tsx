import type { Metadata } from "next";
import { connection } from "next/server";

import { AccessControlScreen } from "@/components/access-control/access-control-screen";
import { requireUser } from "@/lib/auth/session";
import { getAccessScreenContext } from "@/services/access";

export const instant = false;

export const metadata: Metadata = {
  title: "Control de acceso",
  description:
    "Verifica el ingreso de un miembro por dictado o tecleo de su número de CI.",
};

export default async function AccessControlPage() {
  await connection();
  await requireUser();

  const context = await getAccessScreenContext();

  return <AccessControlScreen context={context} />;
}
