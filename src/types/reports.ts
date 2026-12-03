export const REPORT_SLUGS = [
  "registered-members",
  "active-members",
  "expired-memberships",
  "renewals",
  "revenue",
  "payments-by-method",
  "completed-classes",
  "bookings",
  "class-attendance",
  "gym-entries",
  "denied-access",
] as const;

export type ReportSlug = (typeof REPORT_SLUGS)[number];

/** Filas visibles en la tabla; el CSV conserva el total hasta el tope de origen. */
export const REPORT_TABLE_ROW_LIMIT = 100;

/** Nombres en español del selector y de los encabezados. */
export const REPORT_TITLES: Record<ReportSlug, string> = {
  "registered-members": "Miembros registrados",
  "active-members": "Miembros activos",
  "expired-memberships": "Membresías vencidas",
  renewals: "Renovaciones",
  revenue: "Ingresos económicos",
  "payments-by-method": "Pagos por método",
  "completed-classes": "Clases realizadas",
  bookings: "Reservas",
  "class-attendance": "Asistencia a clases",
  "gym-entries": "Ingresos al gimnasio",
  "denied-access": "Intentos denegados",
};

export type ReportColumnFormat =
  | "text"
  | "integer"
  | "currency"
  | "date"
  | "datetime"
  | "percent";

export type ReportColumn = {
  key: string;
  label: string;
  format?: ReportColumnFormat;
  align?: "left" | "right";
};

export type ReportCell = string | number | null;
export type ReportRow = Record<string, ReportCell>;

export type ReportTable = {
  columns: ReportColumn[];
  rows: ReportRow[];
  total: number; // filas que coinciden, aunque la tabla muestre 100
};

export type ReportMetric = { label: string; value: string; hint?: string };
export type ReportSeriesPoint = { bucket: string; value: number };
export type ReportSlice = { label: string; value: number };

export type ReportData = {
  slug: ReportSlug;
  title: string;
  description: string;
  metrics: ReportMetric[];
  table: ReportTable;
  series?: ReportSeriesPoint[];
  distribution?: ReportSlice[];
  ranking?: ReportTable;
  seriesFormat?: "currency" | "integer";
  distributionFormat?: "currency" | "integer";
};
