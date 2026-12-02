"use client";

import { Mic, MicOff, Square } from "lucide-react";

import { cn } from "@/lib/utils";

type VoiceButtonProps = {
  isSupported: boolean;
  isListening: boolean;
  disabled: boolean;
  errorMessage: string | null;
  onStart: () => void;
  onStop: () => void;
};

/**
 * Botón grande de micrófono. Solo inicia el dictado: nunca verifica ni decide
 * el acceso por sí mismo.
 */
export function VoiceButton({
  isSupported,
  isListening,
  disabled,
  errorMessage,
  onStart,
  onStop,
}: VoiceButtonProps) {
  const Icon = !isSupported ? MicOff : isListening ? Square : Mic;

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={isListening ? onStop : onStart}
        disabled={!isSupported || disabled}
        aria-pressed={isListening}
        aria-label={
          isListening ? "Detener el dictado" : "Dictar el número de CI"
        }
        className={cn(
          "flex size-36 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-all outline-none",
          "hover:bg-primary/90 focus-visible:ring-4 focus-visible:ring-ring/50",
          "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none",
          "sm:size-44",
          isListening && "ring-4 ring-primary/40",
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn(isListening ? "size-12" : "size-16", "sm:size-20")}
        />
      </button>

      <p className="text-center text-base font-semibold" aria-live="polite">
        {!isSupported
          ? "Dictado por voz no disponible"
          : isListening
            ? "Escuchando… dicta tu número"
            : "Dicta tu número de CI"}
      </p>

      {!isSupported ? (
        <p className="max-w-xs text-center text-xs text-muted-foreground">
          Este navegador no admite dictado por voz. Usa el teclado manual para
          escribir el CI.
        </p>
      ) : null}

      {errorMessage ? (
        <p
          role="alert"
          className="max-w-xs text-center text-xs text-destructive"
        >
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
