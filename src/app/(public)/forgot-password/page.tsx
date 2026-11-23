import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  description: "Solicita un enlace para restablecer tu contraseña de Fit IA.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Recuperar contraseña"
      description="Ingresa el correo asociado a tu cuenta y te enviaremos un enlace para restablecer la contraseña."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
