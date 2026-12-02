"use client";

import { Delete, Eraser } from "lucide-react";

import { Button } from "@/components/ui/button";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

type ManualKeypadProps = {
  disabled: boolean;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
};

/** Teclado numérico para escribir el CI sin depender del dictado. */
export function ManualKeypad({
  disabled,
  onDigit,
  onBackspace,
  onClear,
}: ManualKeypadProps) {
  const keyClass = "h-14 text-2xl font-semibold tabular-nums sm:h-16";

  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {DIGITS.map((digit) => (
        <Button
          key={digit}
          type="button"
          variant="outline"
          className={keyClass}
          disabled={disabled}
          onClick={() => onDigit(digit)}
        >
          {digit}
        </Button>
      ))}

      <Button
        type="button"
        variant="outline"
        className={keyClass}
        disabled={disabled}
        aria-label="Borrar el último dígito"
        onClick={onBackspace}
      >
        <Delete aria-hidden="true" className="size-6" />
      </Button>

      <Button
        type="button"
        variant="outline"
        className={keyClass}
        disabled={disabled}
        onClick={() => onDigit("0")}
      >
        0
      </Button>

      <Button
        type="button"
        variant="outline"
        className={keyClass}
        disabled={disabled}
        aria-label="Limpiar el número de CI"
        onClick={onClear}
      >
        <Eraser aria-hidden="true" className="size-6" />
      </Button>
    </div>
  );
}
