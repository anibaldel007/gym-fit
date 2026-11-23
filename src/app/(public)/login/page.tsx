import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { safeRedirectPath } from "@/lib/auth/redirect";

export const instant = false;

export const metadata: Metadata = {
  title: "Iniciar sesión",
  description: "Acceso al panel de administración de Fit IA.",
};

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextValue = Array.isArray(params.next) ? params.next[0] : params.next;

  return (
    <AuthShell
      title="Inicia sesión"
      description="Accede al panel para administrar miembros, membresías, clases y el control de acceso del gimnasio."
    >
      <LoginForm nextPath={safeRedirectPath(nextValue)} />
    </AuthShell>
  );
}
