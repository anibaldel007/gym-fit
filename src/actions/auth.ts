"use server";

import type { AuthError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { AuthFormState } from "@/lib/auth/form-state";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

const emailField = z
  .string()
  .trim()
  .min(1, "Ingresa tu correo electrónico.")
  .max(254, "El correo electrónico es demasiado largo.")
  .pipe(z.email("Ingresa un correo electrónico válido."));

const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Ingresa tu contraseña."),
});

const emailOnlySchema = z.object({ email: emailField });

const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "La contraseña debe tener al menos 8 caracteres.")
      .max(72, "La contraseña no puede superar los 72 caracteres."),
    confirmPassword: z.string().min(1, "Confirma la nueva contraseña."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden.",
    path: ["confirmPassword"],
  });

function mapSignInError(error: AuthError): string {
  if (error.code === "email_not_confirmed") {
    return "Debes confirmar tu correo electrónico antes de ingresar.";
  }

  if (error.status === 429) {
    return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
  }

  if (error.code === "invalid_credentials" || error.status === 400) {
    return "Correo o contraseña incorrectos.";
  }

  return "No se pudo iniciar sesión. Inténtalo nuevamente.";
}

export async function signInAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signInSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa los datos ingresados.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const supabase = await createClient();

  let authError: AuthError | null = null;

  try {
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    authError = error;
  } catch {
    return {
      status: "error",
      message: "No se pudo conectar con el servicio de autenticación.",
    };
  }

  if (authError) {
    return { status: "error", message: mapSignInError(authError) };
  }

  redirect(safeRedirectPath(formData.get("next")));
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordResetAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = emailOnlySchema.safeParse({
    email: String(formData.get("email") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa el correo ingresado.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const headerStore = await headers();
  const origin =
    headerStore.get("origin") ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000";

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${origin}/auth/callback?next=/reset-password`,
    },
  );

  if (error) {
    if (error.status === 429) {
      return {
        status: "error",
        message: "Demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.",
      };
    }

    return {
      status: "error",
      message:
        "No se pudo enviar el correo de recuperación. Inténtalo más tarde.",
    };
  }

  return {
    status: "success",
    message:
      "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña en unos minutos.",
  };
}

export async function updatePasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = updatePasswordSchema.safeParse({
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa los datos ingresados.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims?.sub) {
    return {
      status: "error",
      message:
        "Tu sesión expiró. Solicita un nuevo enlace de recuperación de contraseña.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    if (error.status === 429) {
      return {
        status: "error",
        message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
      };
    }

    return {
      status: "error",
      message: "No se pudo actualizar la contraseña. Inténtalo nuevamente.",
    };
  }

  redirect("/dashboard");
}
