"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { verifyAccess } from "@/actions/access";
import { AccessResult } from "@/components/access-control/access-result";
import { CiInput } from "@/components/access-control/ci-input";
import { FullscreenToggle } from "@/components/access-control/fullscreen-toggle";
import { ManualKeypad } from "@/components/access-control/manual-keypad";
import { ReceptionClock } from "@/components/access-control/reception-clock";
import { VoiceButton } from "@/components/access-control/voice-button";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { parseSpokenCi } from "@/lib/access/parse-spoken-ci";
import { cn } from "@/lib/utils";
import type { AccessScreenContext, AccessVerifyResult } from "@/types/access";

type AccessControlScreenProps = {
  context: AccessScreenContext;
};

/**
 * Orquestador de la pantalla de recepción. La voz solo llena el campo de CI;
 * la verificación siempre es un acto explícito y el backend decide.
 */
export function AccessControlScreen({ context }: AccessControlScreenProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ciInputRef = useRef<HTMLInputElement>(null);

  const speech = useSpeechRecognition();
  const { reset: resetSpeech } = speech;
  const [manualCi, setManualCi] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<AccessVerifyResult | null>(null);

  const dictation = useMemo(
    () => parseSpokenCi(speech.transcript),
    [speech.transcript],
  );
  const dictationCi = dictation.ok ? dictation.digits : "";
  const ci = manualCi ?? dictationCi;
  /** `voice` solo mientras el CI venga del dictado y no se haya editado. */
  const usedVoice = manualCi === null && dictationCi !== "";

  const dictationMessage = useMemo(() => {
    if (speech.transcript.trim() === "" || dictation.ok) {
      return null;
    }

    if (dictation.reason === "ambiguous") {
      return "El dictado admite más de una lectura. Repite el número o escríbelo con el teclado.";
    }

    return "No se reconoció un número de CI en el dictado. Repite o escríbelo con el teclado.";
  }, [dictation, speech.transcript]);

  function handleMic() {
    if (speech.isListening) {
      speech.stop();
      return;
    }

    speech.reset();
    setManualCi(null);
    speech.start();
  }

  function handleDigit(digit: string) {
    if (ci.length >= 20) {
      return;
    }

    setManualCi(`${ci}${digit}`);
  }

  function handleBackspace() {
    setManualCi(ci.slice(0, -1));
  }

  function handleClear() {
    setManualCi("");
  }

  async function handleVerify() {
    if (ci.length < 3 || isVerifying) {
      return;
    }

    setIsVerifying(true);

    try {
      const response = await verifyAccess({
        ci,
        method: usedVoice ? "voice" : "manual",
      });

      if (!response.ok) {
        toast.error(response.message);
        return;
      }

      setResult(response.data);
    } catch {
      toast.error(
        "No se pudo verificar el acceso. Revisa la conexión e inténtalo de nuevo.",
      );
    } finally {
      setIsVerifying(false);
    }
  }

  const resetForNext = useCallback(() => {
    setResult(null);
    setManualCi(null);
    resetSpeech();
    ciInputRef.current?.focus();
  }, [resetSpeech]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "space-y-6 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6",
        "[&:fullscreen]:overflow-auto [&:fullscreen]:bg-background [&:fullscreen]:p-6 sm:[&:fullscreen]:p-10",
      )}
    >
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Recepción
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {context.gymName}
          </h1>
          <ReceptionClock
            timezone={context.timezone}
            serverNow={context.serverNow}
          />
        </div>

        <FullscreenToggle targetRef={containerRef} />
      </header>

      <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
        Dicta tu número de CI para verificar tu ingreso. Revisa el número
        reconocido antes de confirmar: la verificación siempre la realiza el
        personal de recepción.
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="flex flex-col items-center gap-6 rounded-xl border border-border bg-background/60 p-5 sm:p-8">
          <VoiceButton
            isSupported={speech.isSupported}
            isListening={speech.isListening}
            disabled={isVerifying}
            errorMessage={speech.error?.message ?? null}
            onStart={handleMic}
            onStop={handleMic}
          />

          <CiInput
            value={ci}
            isVerifying={isVerifying}
            onChange={setManualCi}
            onVerify={handleVerify}
            inputRef={ciInputRef}
          />

          {dictationMessage ? (
            <p
              role="status"
              className="max-w-sm text-center text-xs text-amber-600 dark:text-amber-400"
            >
              {dictationMessage}
            </p>
          ) : null}
        </section>

        <section className="space-y-3 rounded-xl border border-border bg-background/60 p-5 sm:p-6">
          <div>
            <h2 className="text-sm font-semibold">Teclado manual</h2>
            <p className="text-xs text-muted-foreground">
              Úsalo si el dictado no está disponible o si necesitas corregir el
              número.
            </p>
          </div>

          <ManualKeypad
            disabled={isVerifying}
            onDigit={handleDigit}
            onBackspace={handleBackspace}
            onClear={handleClear}
          />
        </section>
      </div>

      {result ? (
        <AccessResult
          result={result}
          timezone={context.timezone}
          onClose={resetForNext}
        />
      ) : null}
    </div>
  );
}
