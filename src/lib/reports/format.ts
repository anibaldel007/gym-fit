import type { ReportCell, ReportColumnFormat } from "@/types/reports";
import { formatDateTime, formatISODate } from "@/lib/utils/date";
import { formatCurrencyBs } from "@/lib/utils/format";

/**
 * Presentación de celdas de reportes en la tabla. Los valores viajan crudos
 * (ISO y números) y se formatean aquí; nunca se guarda HTML.
 */
export function formatReportCell(
  value: ReportCell | undefined,
  format: ReportColumnFormat | undefined,
  timezone: string,
): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  switch (format) {
    case "integer":
      return new Intl.NumberFormat("es-BO").format(Number(value));
    case "currency":
      return formatCurrencyBs(Number(value));
    case "date":
      return formatISODate(String(value));
    case "datetime":
      return formatDateTime(String(value), timezone);
    case "percent":
      return `${new Intl.NumberFormat("es-BO", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(Number(value))} %`;
    default:
      return String(value);
  }
}

/**
 * Etiqueta corta de un bucket de serie: `02 dic` para días y `dic 2026` para
 * meses. Los buckets se guardan como ISO para no depender de la zona horaria.
 */
export function formatReportBucket(bucket: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(bucket)) {
    const [year, month, day] = bucket.split("-").map(Number);

    return new Intl.DateTimeFormat("es-BO", {
      day: "2-digit",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, day)));
  }

  if (/^\d{4}-\d{2}$/.test(bucket)) {
    const [year, month] = bucket.split("-").map(Number);

    return new Intl.DateTimeFormat("es-BO", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, 1)));
  }

  return bucket;
}

/** Importe para tooltips y ejes: Bs o entero, según el reporte. */
export function formatReportValue(
  value: number,
  format: "currency" | "integer" = "integer",
): string {
  return format === "currency"
    ? formatCurrencyBs(value)
    : new Intl.NumberFormat("es-BO").format(value);
}
