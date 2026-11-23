import { z } from "zod";

import { MEMBER_STATUSES } from "@/types/domain";

const phoneSchema = z
  .string()
  .trim()
  .max(20, "El teléfono no puede superar los 20 caracteres.")
  .refine(
    (value) => value === "" || /^[0-9+()\s-]{6,20}$/.test(value),
    "Ingresa un teléfono válido (solo números, espacios, +, - y paréntesis).",
  );

const emailSchema = z
  .string()
  .trim()
  .max(254, "El correo electrónico es demasiado largo.")
  .refine(
    (value) => value === "" || z.email().safeParse(value).success,
    "Ingresa un correo electrónico válido.",
  );

const profileImageSchema = z
  .string()
  .trim()
  .max(500, "La URL de la foto es demasiado larga.")
  .refine(
    (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
    "Ingresa una URL válida que empiece con http:// o https://.",
  );

export const memberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "El nombre debe tener al menos 3 caracteres.")
    .max(120, "El nombre no puede superar los 120 caracteres."),
  ci: z
    .string()
    .trim()
    .min(3, "La CI debe tener al menos 3 caracteres.")
    .max(20, "La CI no puede superar los 20 caracteres.")
    .regex(
      /^[0-9A-Za-z-]+$/,
      "La CI solo admite números, letras y guiones (sin espacios).",
    ),
  phone: phoneSchema,
  email: emailSchema,
  profileImage: profileImageSchema,
  status: z.enum(MEMBER_STATUSES),
});

export type MemberInput = z.infer<typeof memberSchema>;

export const memberIdSchema = z.uuid("El identificador del miembro no es válido.");

export const memberStatusSchema = z.object({
  id: memberIdSchema,
  status: z.enum(MEMBER_STATUSES),
});

export function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
