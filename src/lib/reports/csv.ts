/**
 * Serializador CSV de los reportes (SPEC 05).
 *
 * Formato pensado para Excel en es-BO: BOM UTF-8, separador `;`, fin de línea
 * `\r\n`, fechas `dd/mm/aaaa` y montos con coma decimal sin símbolo.
 *
 * No importa nada para poder probarse con el type stripping de Node. Solo usa
 * sintaxis de TypeScript borrable.
 */

export type CsvColumnFormat =
  | "text"
  | "integer"
  | "currency"
  | "date"
  | "datetime"
  | "percent";

export type CsvColumn = {
  key: string;
  label: string;
  format?: CsvColumnFormat;
};

export type CsvCell = string | number | null;
export type CsvRow = Record<string, CsvCell>;

const BOM = "\uFEFF";
const LINE_BREAK = "\r\n";
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Importe sin símbolo y con coma decimal: 1234,50. */
export function formatCsvCurrency(value: CsvCell): string {
  const parsed = Number(value ?? 0);

  if (!Number.isFinite(parsed)) {
    return "";
  }

  return parsed.toFixed(2).replace(".", ",");
}

/** Fecha ISO (YYYY-MM-DD) como dd/mm/aaaa. */
export function formatCsvDate(value: CsvCell): string {
  const raw = String(value ?? "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);

  if (!match) {
    return String(value ?? "");
  }

  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Instante ISO como dd/mm/aaaa HH:MM en la zona del gimnasio. */
export function formatCsvDateTime(
  value: CsvCell,
  timeZone = "America/La_Paz",
): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? "00";

  return `${read("day")}/${read("month")}/${read("year")} ${read("hour")}:${read("minute")}`;
}

function formatCell(
  value: CsvCell,
  format: CsvColumnFormat | undefined,
  timeZone: string,
): string {
  if (value === null || value === undefined) {
    return "";
  }

  switch (format) {
    case "integer":
      return Number.isFinite(Number(value)) ? String(Math.trunc(Number(value))) : "";
    case "currency":
      return formatCsvCurrency(value);
    case "date":
      return formatCsvDate(value);
    case "datetime":
      return formatCsvDateTime(value, timeZone);
    case "percent":
      return Number.isFinite(Number(value))
        ? `${Number(value).toFixed(1).replace(".", ",")} %`
        : "";
    default:
      return String(value);
  }
}

/**
 * Escapa una celda: comillas dobles, separador o saltos de línea entre comillas
 * y prefijo `'` cuando el valor empieza con un carácter de fórmula.
 */
export function escapeCsvCell(value: string): string {
  const guarded = FORMULA_PREFIX.test(value) ? `'${value}` : value;

  if (/[;"\r\n]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }

  return guarded;
}

/**
 * Serializa el reporte completo. `rows` no se recorta: el tope de filas lo
 * aplica la capa de datos antes de llamar aquí.
 */
export function serializeReportCsv(
  columns: CsvColumn[],
  rows: CsvRow[],
  timeZone = "America/La_Paz",
): string {
  const lines: string[] = [];
  lines.push(columns.map((column) => escapeCsvCell(column.label)).join(";"));

  for (const row of rows) {
    lines.push(
      columns
        .map((column) =>
          escapeCsvCell(formatCell(row[column.key] ?? null, column.format, timeZone)),
        )
        .join(";"),
    );
  }

  return `${BOM}${lines.join(LINE_BREAK)}${LINE_BREAK}`;
}

/** Nombre de archivo acordado para la descarga. */
export function csvFilename(slug: string, from: string, to: string): string {
  return `reporte-${slug}-${from}_${to}.csv`;
}
