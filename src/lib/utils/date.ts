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

/** Fecha corta (dd/MM/yyyy) de un instante en la zona horaria indicada. */
export function formatInstantDate(
  value: string | null | undefined,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  const date = parseInstant(value);

  if (!date) {
    return "—";
  }

  return new Intl.DateTimeFormat("es-BO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).format(date);
}

/** Hora (HH:MM:SS) de un instante en la zona horaria indicada. */
export function formatInstantTime(
  value: string | null | undefined,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  const date = parseInstant(value);

  if (!date) {
    return "—";
  }

  return new Intl.DateTimeFormat("es-BO", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone,
  }).format(date);
}

function parseInstant(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Hora en formato HH:MM para `<input type="time">` y etiquetas.
 * Postgres devuelve las columnas `time` como HH:MM:SS.
 */
export function formatTimeValue(value: string | null | undefined): string {
  if (!value) {
    return "";
  }

  return value.slice(0, 5);
}

/**
 * Inicio de una sesión como fecha/hora local del gimnasio, sin sufijo de zona
 * (`YYYY-MM-DDTHH:MM`). Sirve para FullCalendar y para comparar con la hora
 * local del navegador sin conversiones implícitas a UTC.
 */
export function sessionStartsAt(
  sessionDate: string | null | undefined,
  startTime: string | null | undefined,
): string {
  const date = formatISODateInput(sessionDate);
  const time = formatTimeValue(startTime);

  if (!date || !time) {
    return "";
  }

  return `${date}T${time}`;
}

/**
 * Fin de una sesi├│n como fecha/hora local del gimnasio (`YYYY-MM-DDTHH:MM`).
 * Suma la duraci├│n al inicio; si cruza la medianoche avanza el d├Ła.
 */
export function sessionEndsAt(
  sessionDate: string | null | undefined,
  startTime: string | null | undefined,
  durationMinutes: number,
): string {
  const start = sessionStartsAt(sessionDate, startTime);
  const date = formatISODateInput(sessionDate);
  const time = formatTimeValue(startTime);

  if (!start || !date || !time || !Number.isFinite(durationMinutes)) {
    return "";
  }

  const [hours, minutes] = time.split(":").map(Number);
  const total = hours * 60 + minutes + Math.max(0, Math.round(durationMinutes));
  const dayOffset = Math.floor(total / 1440);
  const endMinutes = total % 1440;
  const endDate =
    dayOffset > 0 ? addDaysISO(date, dayOffset) : date;
  const endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(
    endMinutes % 60,
  ).padStart(2, "0")}`;

  return `${endDate}T${endTime}`;
}

/** Fecha ISO (YYYY-MM-DD) sin validar rangos; devuelve "" si no es usable. */
function formatISODateInput(value: string | null | undefined): string {
  if (!value) {
    return "";
  }

  const date = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "";
}
