"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type {
  SpeechError,
  SpeechRecognitionConstructor,
  SpeechRecognitionErrorCode,
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionLike,
} from "@/types/speech";

const PRIMARY_LANGUAGE = "es-BO";
const FALLBACK_LANGUAGE = "es-ES";

const ERROR_MESSAGES: Record<SpeechRecognitionErrorCode | "unsupported", string> = {
  unsupported: "Este navegador no admite dictado por voz. Usa el teclado.",
  "not-allowed":
    "No se concedió permiso para usar el micrófono. Revisa el CI con el teclado.",
  "service-not-allowed":
    "No se concedió permiso para usar el micrófono. Revisa el CI con el teclado.",
  "audio-capture":
    "No se encontró un micrófono disponible. Revisa el CI con el teclado.",
  network: "El dictado necesita conexión a internet. Revisa el CI con el teclado.",
  "no-speech": "No se escuchó ningún número. Intenta otra vez o usa el teclado.",
  "language-not-supported":
    "El dictado en español no está disponible en este dispositivo. Usa el teclado.",
  aborted: "El dictado se canceló.",
  "bad-grammar":
    "No se pudo interpretar el dictado. Intenta otra vez o usa el teclado.",
};

function getConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function joinTranscript(current: string, next: string): string {
  return `${current} ${next}`.replace(/\s+/g, " ").trim();
}

function subscribeToSupport(): () => void {
  return () => {};
}

function getSupportSnapshot(): boolean {
  return getConstructor() !== null;
}

function getSupportServerSnapshot(): boolean {
  return false;
}

export function useSpeechRecognition() {
  const isSupported = useSyncExternalStore(
    subscribeToSupport,
    getSupportSnapshot,
    getSupportServerSnapshot,
  );
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [error, setError] = useState<SpeechError | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef("");

  useEffect(() => {
    return () => {
      const recognition = recognitionRef.current;
      recognitionRef.current = null;

      if (!recognition) {
        return;
      }

      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.onstart = null;

      try {
        recognition.abort();
      } catch {
        // El motor ya estaba detenido.
      }
    };
  }, []);

  const reset = useCallback(() => {
    finalTranscriptRef.current = "";
    setTranscript("");
    setInterimTranscript("");
    setError(null);
  }, []);

  const start = useCallback(() => {
    const Recognition = getConstructor();

    if (!Recognition) {
      setError({ code: "unsupported", message: ERROR_MESSAGES.unsupported });
      return;
    }

    const previous = recognitionRef.current;
    recognitionRef.current = null;
    if (previous) {
      previous.onresult = null;
      previous.onerror = null;
      previous.onend = null;
      previous.onstart = null;
      try {
        previous.abort();
      } catch {
        // El motor ya estaba detenido.
      }
    }

    finalTranscriptRef.current = "";
    setTranscript("");
    setInterimTranscript("");
    setError(null);

    const begin = (language: string, isRetry: boolean) => {
      const recognition = new Recognition();
      recognition.lang = language;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let retryPending = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalText = "";
        let interimText = "";

        for (
          let index = event.resultIndex;
          index < event.results.length;
          index += 1
        ) {
          const result = event.results[index];
          const alternative = result?.[0];

          if (!alternative) {
            continue;
          }

          if (result.isFinal) {
            finalText = joinTranscript(finalText, alternative.transcript);
          } else {
            interimText = joinTranscript(interimText, alternative.transcript);
          }
        }

        if (finalText) {
          finalTranscriptRef.current = joinTranscript(
            finalTranscriptRef.current,
            finalText,
          );
          setTranscript(finalTranscriptRef.current);
        }

        setInterimTranscript(interimText);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === "aborted") {
          return;
        }

        if (event.error === "language-not-supported" && !isRetry) {
          retryPending = true;
          return;
        }

        setError({
          code: event.error,
          message: ERROR_MESSAGES[event.error] ?? ERROR_MESSAGES["bad-grammar"],
        });
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript("");

        if (retryPending) {
          retryPending = false;
          begin(FALLBACK_LANGUAGE, true);
        }
      };

      recognitionRef.current = recognition;

      try {
        recognition.start();
      } catch {
        setError({
          code: "aborted",
          message: "No se pudo iniciar el dictado. Intenta otra vez o usa el teclado.",
        });
        setIsListening(false);
      }
    };

    begin(PRIMARY_LANGUAGE, false);
  }, []);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;

    if (!recognition) {
      return;
    }

    try {
      recognition.stop();
    } catch {
      // El motor ya estaba detenido.
    }
  }, []);

  return {
    isSupported,
    isListening,
    transcript,
    interimTranscript,
    error,
    start,
    stop,
    reset,
  };
}
