import { z } from "zod";

import { isValidISODate } from "@/lib/validations/class";
import { ACCESS_DECISIONS, ACCESS_METHODS } from "@/types/domain";

/**
 * Normaliza el CI dictado o tecleado a dígitos. Los separadores que agrega el
 * reconocedor de voz (espacios, puntos, guiones) no deben impedir el ingreso,
 * y los ceros iniciales se conservan porque el CI se guarda como texto.
 */
export const accessCiSchema = z
  .string("Escribe o dicta el número de CI.")
  .trim()
  .transform((value) => value.replace(/\D/g, ""))
  .pipe(
    z
      .string()
      .min(3, "El CI debe tener al menos 3 dígitos.")
      .max(20, "El CI no puede superar los 20 dígitos."),
  );

export const accessVerifySchema = z.object({
  ci: accessCiSchema,
  method: z.enum(ACCESS_METHODS, "Selecciona el método de identificación."),
});

const dateFilterSchema = z
  .string()
  .trim()
  .default("")
  .refine(
    (value) => value === "" || isValidISODate(value),
    "Selecciona una fecha válida.",
  );

export const accessDecisionFilterSchema = z.enum([
  ...ACCESS_DECISIONS,
  "all",
] as const);

export const accessMethodFilterSchema = z.enum([
  ...ACCESS_METHODS,
  "all",
] as const);

export const accessHistoryFiltersSchema = z
  .object({
    from: dateFilterSchema,
    to: dateFilterSchema,
    decision: accessDecisionFilterSchema.default("all"),
    method: accessMethodFilterSchema.default("all"),
    query: z
      .string()
      .trim()
      .max(80, "La búsqueda es demasiado larga.")
      .default(""),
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

export type AccessHistoryFiltersInput = z.infer<
  typeof accessHistoryFiltersSchema
>;
