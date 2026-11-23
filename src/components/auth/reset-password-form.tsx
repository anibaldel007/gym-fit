"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  ArrowLeft,
  KeyRound,
  LoaderCircle,
  TriangleExclamationPoint,
} from "lucide-react";

import { updatePasswordAction } from "@/actions/auth";
import { initialAuthState } from "@/lib/auth/form-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    updatePasswordAction,
    initialAuthState,
  );

  const passwordError = state.fieldErrors?.password?.[0];
  const confirmError = state.fieldErrors?.confirmPassword?.[0];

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

      <div className="space-y-2">
        <Label htmlFor="password">Nueva contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          required
          minLength={8}
          disabled={isPending}
          aria-invalid={Boolean(passwordError)}
          aria-describedby={passwordError ? "password-error" : undefined}
          className="h-10"
        />
        {passwordError ? (
          <p id="password-error" className="text-xs text-danger">
            {passwordError}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder="Repite la contraseña"
          required
          minLength={8}
          disabled={isPending}
          aria-invalid={Boolean(confirmError)}
          aria-describedby={confirmError ? "confirm-password-error" : undefined}
          className="h-10"
        />
        {confirmError ? (
          <p id="confirm-password-error" className="text-xs text-danger">
            {confirmError}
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
            Actualizando…
          </>
        ) : (
          <>
            <KeyRound className="size-4" aria-hidden="true" />
            Actualizar contraseña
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
