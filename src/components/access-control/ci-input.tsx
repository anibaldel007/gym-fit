"use client";

import type { RefObject } from "react";
import { Loader2, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Mismo mínimo que valida `accessVerifySchema` en el servidor. */
const MIN_CI_DIGITS = 3;
const MAX_CI_DIGITS = 20;

type CiInputProps = {
  value: string;
  isVerifying: boolean;
  onChange: (value: string) => void;
  onVerify: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
};

export function CiInput({
  value,
  isVerifying,
  onChange,
  onVerify,
  inputRef,
}: CiInputProps) {
  const canSubmit =
    value.length >= MIN_CI_DIGITS &&
    value.length <= MAX_CI_DIGITS &&
    !isVerifying;

  return (
    <form
      className="w-full max-w-sm space-y-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (canSubmit) {
          onVerify();
        }
      }}
    >
      <Label htmlFor="access-ci" className="text-sm font-medium">
        CI reconocido
      </Label>

      <Input
        id="access-ci"
        ref={inputRef}
        name="ci"
        value={value}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={MAX_CI_DIGITS}
        placeholder="Ej. 7537650"
        aria-describedby="access-ci-help"
        onChange={(event) =>
          onChange(
            event.target.value.replace(/\D/g, "").slice(0, MAX_CI_DIGITS),
          )
        }
        className="h-16 text-center text-3xl font-semibold tracking-[0.25em] tabular-nums md:text-3xl"
      />

      <Button
        type="submit"
        size="lg"
        disabled={!canSubmit}
        className="h-12 w-full text-base font-semibold"
      >
        {isVerifying ? (
          <Loader2 aria-hidden="true" className="animate-spin" />
        ) : (
          <ShieldCheck aria-hidden="true" />
        )}
        {isVerifying ? "Verificando…" : "Verificar acceso"}
      </Button>

      <p
        id="access-ci-help"
        className="text-center text-xs text-muted-foreground"
      >
        Revisa el número antes de verificar. Puedes corregirlo con el teclado.
      </p>
    </form>
  );
}
