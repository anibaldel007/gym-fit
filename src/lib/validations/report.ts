import { z } from "zod";

import { addDaysISO, todayISO } from "@/lib/utils/date";
import { isValidISODate } from "@/lib/validations/class";
import { REPORT_SLUGS, type ReportSlug } from "@/types/reports";

/** Rango por defecto y máximo compartidos por la página y el CSV. */
export const REPORT_DEFAULT_RANGE_DAYS = 30;
export const REPORT_MAX_RANGE_DAYS = 366;

export const DEFAULT_REPORT_SLUG: ReportSlug = REPORT_SLUGS[0];

const reportDateSchema = z
  .string()
  .trim()
  .refine(isValidISODate, "Selecciona una fecha válida.");

export const reportSlugSchema = z.enum(
  REPORT_SLUGS,
  "El reporte seleccionado no es válido.",
);

/** Días inclusivos entre dos fechas ISO (YYYY-MM-DD). */
export function reportRangeDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return Number.NaN;
  }

  return Math.round((end - start) / 86_400_000) + 1;
}

export const reportRangeSchema = z
  .object({
    from: reportDateSchema,
    to: reportDateSchema,
  })
  .refine((value) => value.from <= value.to, {
    message: "La fecha final no puede ser anterior a la inicial.",
    path: ["to"],
  })
  .refine(
    (value) => reportRangeDays(value.from, value.to) <= REPORT_MAX_RANGE_DAYS,
    {
      message: `El rango no puede superar ${REPORT_MAX_RANGE_DAYS} días.`,
      path: ["to"],
    },
  );

export type ReportRange = z.infer<typeof reportRangeSchema>;
export type ReportRangeInput = z.input<typeof reportRangeSchema>;

export type ReportRangeRaw = {
  from?: string | null;
  to?: string | null;
};

export type ResolvedReportRange = {
  /** Rango usable para consultar; es el rango por defecto si hubo un error. */
  range: ReportRange;
  /** Indica que no se recibieron parámetros y se aplicó el rango por defecto. */
  isDefault: boolean;
  /** Mensaje de validación; `null` cuando el rango recibido es válido. */
  error: string | null;
};

/** Rango por defecto: últimos 30 días inclusivos en la zona del gimnasio. */
export function defaultReportRange(timezone: string): ReportRange {
  const to = todayISO(timezone);

  return {
    from: addDaysISO(to, -(REPORT_DEFAULT_RANGE_DAYS - 1)),
    to,
  };
}

/**
 * Valida los parámetros `from`/`to` y aplica el rango por defecto cuando no
 * llega ninguno. Si el rango es inválido devuelve el rango por defecto junto al
 * mensaje: la página lo muestra sin ejecutar la consulta y el CSV responde 400.
 */
export function resolveReportRange(
  raw: ReportRangeRaw,
  timezone: string,
): ResolvedReportRange {
  const from = raw.from?.trim() ?? "";
  const to = raw.to?.trim() ?? "";

  if (from === "" && to === "") {
    return { range: defaultReportRange(timezone), isDefault: true, error: null };
  }

  const parsed = reportRangeSchema.safeParse({ from, to });

  if (parsed.success) {
    return { range: parsed.data, isDefault: false, error: null };
  }

  const fieldErrors = z.flattenError(parsed.error).fieldErrors;

  return {
    range: defaultReportRange(timezone),
    isDefault: false,
    error:
      fieldErrors.to?.[0] ??
      fieldErrors.from?.[0] ??
      "El rango de fechas no es válido.",
  };
}
