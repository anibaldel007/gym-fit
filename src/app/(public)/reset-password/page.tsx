import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { getAuthState } from "@/lib/auth/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Nueva contraseña",
  description: "Define una nueva contraseña para tu cuenta de Fit IA.",
};

export default async function ResetPasswordPage() {
  const state = await getAuthState();

  if (state.status === "unauthenticated") {
    redirect("/login");
  }

  return (
    <AuthShell
      title="Define tu nueva contraseña"
      description="Por seguridad, el enlace de recuperación solo puede usarse una vez. Elige una contraseña de al menos 8 caracteres."
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
