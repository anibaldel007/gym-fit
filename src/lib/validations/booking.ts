import { z } from "zod";

import { classSessionIdSchema, isValidISODate } from "@/lib/validations/class";
import { BOOKING_STATUSES } from "@/types/domain";

export const bookingIdSchema = z.uuid(
  "El identificador de la reserva no es válido.",
);

export const bookingCreateSchema = z.object({
  memberId: z.uuid("Selecciona un miembro válido."),
  classSessionId: classSessionIdSchema,
});

export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;

export const bookingCancelSchema = z.object({
  id: bookingIdSchema,
});

export const bookingSessionSchema = z.object({
  sessionId: classSessionIdSchema,
});

export const bookingAttendanceSchema = z.object({
  id: bookingIdSchema,
  attended: z.boolean(),
});

export const bookingStatusFilterSchema = z.enum([
  ...BOOKING_STATUSES,
  "all",
] as const);

export type BookingStatusFilter = z.infer<typeof bookingStatusFilterSchema>;

const dateFilterSchema = z
  .string()
  .trim()
  .default("")
  .refine(
    (value) => value === "" || isValidISODate(value),
    "Selecciona una fecha válida.",
  );

export const bookingFiltersSchema = z
  .object({
    query: z.string().trim().max(120, "La búsqueda es demasiado larga.").default(""),
    classId: z.union([z.uuid(), z.literal("all")]).default("all"),
    status: bookingStatusFilterSchema.default("all"),
    from: dateFilterSchema,
    to: dateFilterSchema,
    page: z.coerce
      .number("La página no es válida.")
      .int("La página no es válida.")
      .min(1, "La página no es válida.")
      .max(10_000, "La página no es válida.")
      .default(1),
  })
  .refine(
    (value) =>
      value.from === "" ||
      value.to === "" ||
      Date.parse(`${value.from}T00:00:00Z`) <= Date.parse(`${value.to}T00:00:00Z`),
    {
      message: "La fecha final no puede ser anterior a la inicial.",
      path: ["to"],
    },
  );

export type BookingFiltersInput = z.infer<typeof bookingFiltersSchema>;

export const bookingMemberSearchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Escribe al menos 2 caracteres para buscar.")
    .max(80, "La búsqueda es demasiado larga."),
});

export type BookingMemberSearchInput = z.infer<typeof bookingMemberSearchSchema>;
