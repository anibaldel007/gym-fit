import { z } from "zod";

import { isValidISODate } from "@/lib/validations/class";
import { todayISO } from "@/lib/utils/date";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "@/types/domain";

export const paymentIdSchema = z.uuid(
  "El identificador del pago no es válido.",
);

const moneySchema = z
  .number("Ingresa un monto válido.")
  .min(0, "El monto no puede ser negativo.")
  .max(9_999_999_999.99, "El monto supera el máximo permitido.")
  .multipleOf(0.01, "El monto admite como máximo dos decimales.");

const conceptSchema = z
  .string()
  .trim()
  .min(1, "El concepto es obligatorio.")
  .max(120, "El concepto no puede superar los 120 caracteres.");

/**
 * La fecha de negocio puede ser retroactiva, nunca futura. La comparación usa
 * el día del gimnasio (America/La Paz por defecto) y la RPC vuelve a validar.
 */
const paymentDateSchema = z
  .string()
  .trim()
  .refine(isValidISODate, "Selecciona una fecha válida.")
  .refine(
    (value) => value <= todayISO(),
    "La fecha del pago no puede ser futura.",
  );

const notesSchema = z
  .string()
  .trim()
  .max(500, "Las notas no pueden superar los 500 caracteres.")
  .default("");

export const paymentCreateSchema = z.object({
  memberId: z.uuid("Selecciona un miembro válido."),
  membershipId: z.uuid("Selecciona un plan de membresía válido."),
  amount: moneySchema,
  concept: conceptSchema,
  paymentDate: paymentDateSchema,
  method: z.enum(PAYMENT_METHODS, "Selecciona un método de pago válido."),
  status: z.enum(PAYMENT_STATUSES, "Selecciona un estado válido."),
  notes: notesSchema,
});

export type PaymentCreateInput = z.infer<typeof paymentCreateSchema>;

export const paymentUpdateSchema = z.object({
  id: paymentIdSchema,
  amount: moneySchema,
  concept: conceptSchema,
  paymentDate: paymentDateSchema,
  method: z.enum(PAYMENT_METHODS, "Selecciona un método de pago válido."),
  notes: notesSchema,
});

export type PaymentUpdateInput = z.infer<typeof paymentUpdateSchema>;

export const paymentNotesSchema = z.object({
  id: paymentIdSchema,
  notes: notesSchema,
});

export const paymentConfirmSchema = z.object({
  id: paymentIdSchema,
});

export const paymentDeleteSchema = z.object({
  id: paymentIdSchema,
});

export const paymentMethodFilterSchema = z.enum([
  ...PAYMENT_METHODS,
  "all",
] as const);

export type PaymentMethodFilter = z.infer<typeof paymentMethodFilterSchema>;

export const paymentStatusFilterSchema = z.enum([
  ...PAYMENT_STATUSES,
  "all",
] as const);

export type PaymentStatusFilter = z.infer<typeof paymentStatusFilterSchema>;

const dateFilterSchema = z
  .string()
  .trim()
  .default("")
  .refine(
    (value) => value === "" || isValidISODate(value),
    "Selecciona una fecha válida.",
  );

export const paymentFiltersSchema = z
  .object({
    query: z
      .string()
      .trim()
      .max(120, "La búsqueda es demasiado larga.")
      .default(""),
    method: paymentMethodFilterSchema.default("all"),
    status: paymentStatusFilterSchema.default("all"),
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
      Date.parse(`${value.from}T00:00:00Z`) <=
        Date.parse(`${value.to}T00:00:00Z`),
    {
      message: "La fecha final no puede ser anterior a la inicial.",
      path: ["to"],
    },
  );

export type PaymentFiltersInput = z.infer<typeof paymentFiltersSchema>;
