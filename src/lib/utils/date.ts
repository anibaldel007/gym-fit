const DEFAULT_TIME_ZONE = "America/La_Paz";

/**
 * Fecha de hoy (YYYY-MM-DD) en la zona horaria del gimnasio.
 * No usar `new Date().toISOString()`: el servidor puede estar en otro huso.
 */
export function todayISO(
  timeZone = DEFAULT_TIME_ZONE,
  date = new Date(),
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Suma días a una fecha ISO (YYYY-MM-DD) sin desfases de zona horaria. */
export function addDaysISO(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export type MonthBucket = {
  key: string;
  label: string;
};

/** Últimos `count` meses (incluido el actual), con etiqueta corta en español. */
export function lastMonths(
  count: number,
  timeZone = DEFAULT_TIME_ZONE,
): MonthBucket[] {
  const today = todayISO(timeZone);
  const [year, month] = today.split("-").map(Number);
  const buckets: MonthBucket[] = [];

  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    const key = date.toISOString().slice(0, 7);
    const label = new Intl.DateTimeFormat("es-BO", {
      month: "short",
      timeZone: "UTC",
    })
      .format(date)
      .replace(".", "");

    buckets.push({
      key,
      label: label.charAt(0).toUpperCase() + label.slice(1),
    });
  }

  return buckets;
}

/** Etiqueta legible de una fecha ISO sin hora. */
export function formatISODate(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }

  const [year, month, day] = value.slice(0, 10).split("-").map(Number);

  if (!year || !month || !day) {
    return "—";
  }

  return new Intl.DateTimeFormat("es-BO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatDateTime(
  value: string | null | undefined,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("es-BO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(date);
}
