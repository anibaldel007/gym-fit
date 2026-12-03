"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatInstantTime, formatISODate } from "@/lib/utils/date";
import { getInitials } from "@/lib/utils/format";
import type { AccessVerifyResult } from "@/types/access";
import { ACCESS_REASON_LABELS } from "@/types/domain";

/** Segundos que el resultado permanece visible antes de cerrarse solo. */
const COUNTDOWN_SECONDS = 8;

type AccessResultProps = {
  result: AccessVerifyResult;
  timezone: string;
  onClose: () => void;
};

/**
 * Resultado a pantalla completa de una verificación. No afirma que una puerta
 * se abrió: solo informa la decisión registrada por el servidor.
 */
export function AccessResult({ result, timezone, onClose }: AccessResultProps) {
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const allowed = result.decision === "allowed";

  useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((value) => Math.max(0, value - 1));
    }, 1000);
    const timeout = window.setTimeout(onClose, COUNTDOWN_SECONDS * 1000);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [onClose]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  const checkedTime = new Intl.DateTimeFormat("es-BO", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(result.checkedAt));

  const hasMember = Boolean(result.memberName);

  /** Hora del primer ingreso permitido del día; solo existe en un duplicado. */
  const firstCheckedTime = formatInstantTime(result.firstCheckedAt, timezone);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="access-result-title"
      aria-describedby="access-result-reason"
      className={cn(
        "fixed inset-0 z-50 flex flex-col overflow-y-auto text-white",
        allowed ? "bg-emerald-600" : "bg-red-600",
      )}
    >
      <div className="flex items-center justify-between gap-4 p-4 sm:p-6">
        <p className="text-sm font-medium text-white/80">
          Verificación de ingreso
        </p>
        <p
          className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold tabular-nums"
          aria-label={`Cierre automático en ${secondsLeft} segundos`}
        >
          Se cierra en {secondsLeft} s
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 pb-8 sm:px-6">
        <div className="w-full max-w-2xl space-y-6 text-center">
          {allowed ? (
            <CheckCircle2
              aria-hidden="true"
              className="mx-auto size-20 sm:size-24"
            />
          ) : (
            <XCircle aria-hidden="true" className="mx-auto size-20 sm:size-24" />
          )}

          <div className="space-y-2">
            <h2
              id="access-result-title"
              className="text-4xl font-extrabold tracking-tight sm:text-6xl"
            >
              {allowed ? "ACCESO PERMITIDO" : "ACCESO DENEGADO"}
            </h2>
            <p
              id="access-result-reason"
              className="text-lg font-medium text-white/90 sm:text-xl"
            >
              {allowed
                ? "Membresía vigente"
                : ACCESS_REASON_LABELS[result.reason]}
            </p>
            {!allowed && result.firstCheckedAt ? (
              <p className="text-base font-semibold text-white sm:text-lg">
                Primer ingreso hoy:{" "}
                <span className="tabular-nums">{firstCheckedTime}</span>
              </p>
            ) : null}
          </div>

          {hasMember ? (
            <div className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-2xl bg-white/10 p-5 sm:flex-row sm:text-left">
              <Avatar className="size-24 border-4 border-white/30 sm:size-28">
                {result.memberPhotoUrl ? (
                  <AvatarImage
                    src={result.memberPhotoUrl}
                    alt={`Foto de ${result.memberName ?? "el miembro"}`}
                  />
                ) : null}
                <AvatarFallback className="bg-white/20 text-2xl font-bold text-white">
                  {getInitials(result.memberName ?? "")}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 space-y-1">
                <p className="truncate text-xl font-semibold">
                  {result.memberName}
                </p>

                {result.memberCiMasked ? (
                  <p className="text-sm text-white/80">
                    CI {result.memberCiMasked}
                  </p>
                ) : null}

                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <div>
                    <dt className="text-white/60">Plan</dt>
                    <dd className="font-medium">
                      {result.membershipName ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Vence</dt>
                    <dd className="font-medium">
                      {formatISODate(result.membershipEndDate)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col items-center gap-3">
            <p className="text-sm text-white/80">
              Hora de verificación:{" "}
              <span className="font-semibold text-white">{checkedTime}</span>
            </p>

            <Button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              className="h-12 bg-white px-6 text-base font-semibold text-slate-900 hover:bg-white/90"
            >
              Nuevo ingreso
            </Button>

            <p className="text-xs text-white/70">
              También puedes cerrar con Esc.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
