"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  ArrowLeft,
  CircleCheck,
  LoaderCircle,
  Mail,
  TriangleExclamationPoint,
} from "lucide-react";

import { requestPasswordResetAction } from "@/actions/auth";
import { initialAuthState } from "@/lib/auth/form-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ForgotPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    requestPasswordResetAction,
    initialAuthState,
  );

  const emailError = state.fieldErrors?.email?.[0];

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
        >
          <TriangleExclamationPoint
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>{state.message}</span>
        </div>
      ) : null}

      {state.status === "success" && state.message ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-brand/30 bg-brand/10 p-3 text-sm text-brand"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="email">Correo electrónico</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="nombre@fitia.bo"
          required
          disabled={isPending}
          aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? "email-error" : undefined}
          className="h-10"
        />
        {emailError ? (
          <p id="email-error" className="text-xs text-danger">
            {emailError}
          </p>
        ) : null}
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isPending}
        className="h-10 w-full font-semibold"
      >
        {isPending ? (
          <>
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Enviando…
          </>
        ) : (
          <>
            <Mail className="size-4" aria-hidden="true" />
            Enviar enlace de recuperación
          </>
        )}
      </Button>

      <Button asChild variant="ghost" size="lg" className="h-9 w-full">
        <Link href="/login">
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Volver al inicio de sesión
        </Link>
      </Button>
    </form>
  );
}
