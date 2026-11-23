import { z } from "zod";

export const membershipSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "El nombre del plan debe tener al menos 3 caracteres.")
    .max(80, "El nombre del plan no puede superar los 80 caracteres."),
  price: z
    .number("Ingresa un precio válido.")
    .min(0, "El precio no puede ser negativo.")
    .max(1_000_000, "El precio supera el máximo permitido."),
  durationDays: z
    .number("Ingresa una duración válida.")
    .int("La duración debe expresarse en días completos.")
    .min(1, "La duración debe ser de al menos 1 día.")
    .max(3650, "La duración no puede superar los 10 años."),
  benefits: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Los beneficios no pueden estar vacíos.")
        .max(120, "Cada beneficio puede tener hasta 120 caracteres."),
    )
    .max(20, "Puedes registrar hasta 20 beneficios por plan."),
  isActive: z.boolean(),
});

export type MembershipInput = z.infer<typeof membershipSchema>;

export const membershipIdSchema = z.uuid(
  "El identificador del plan no es válido.",
);

export const membershipActiveSchema = z.object({
  id: membershipIdSchema,
  isActive: z.boolean(),
});
