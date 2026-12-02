"use client";

import { useState, useSyncExternalStore } from "react";

type ReceptionClockProps = {
  timezone: string;
  /** Instante del servidor en ISO 8601, usado para corregir el reloj local. */
  serverNow: string;
};

function getSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function getServerSeconds(): number {
  return 0;
}

function subscribeToSeconds(onTick: () => void): () => void {
  const timer = window.setInterval(onTick, 1000);
  return () => window.clearInterval(timer);
}

/**
 * Reloj de recepción en la zona horaria del gimnasio. El instante del servidor
 * corrige el desvío del reloj del dispositivo; en el servidor se muestra un
 * texto de espera para no romper la hidratación.
 */
export function ReceptionClock({ timezone, serverNow }: ReceptionClockProps) {
  const [offsetMs] = useState(() => Date.parse(serverNow) - Date.now());
  const seconds = useSyncExternalStore(
    subscribeToSeconds,
    getSeconds,
    getServerSeconds,
  );

  if (seconds === 0) {
    return (
      <p className="text-sm text-muted-foreground" aria-live="off">
        Sincronizando reloj…
      </p>
    );
  }

  const now = new Date(seconds * 1000 + offsetMs);
  const time = new Intl.DateTimeFormat("es-BO", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);
  const date = new Intl.DateTimeFormat("es-BO", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <time
        dateTime={now.toISOString()}
        className="text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl"
      >
        {time}
      </time>
      <p className="text-sm capitalize text-muted-foreground">{date}</p>
    </div>
  );
}
