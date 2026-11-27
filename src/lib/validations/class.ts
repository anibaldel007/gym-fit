import { z } from "zod";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export function isValidISODate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const classDateSchema = z
  .string()
  .trim()
  .refine(isValidISODate, "Selecciona una fecha válida.");

export const classTimeSchema = z
  .string()
  .trim()
  .regex(TIME_PATTERN, "Selecciona una hora válida.");

export const gymClassSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "El nombre de la clase debe tener al menos 3 caracteres.")
    .max(80, "El nombre de la clase no puede superar los 80 caracteres."),
  instructor: z
    .string()
    .trim()
    .min(3, "El instructor debe tener al menos 3 caracteres.")
    .max(120, "El instructor no puede superar los 120 caracteres."),
  durationMinutes: z
    .number("Ingresa la duración en minutos.")
    .int("La duración debe expresarse en minutos completos.")
    .min(5, "La duración debe ser de al menos 5 minutos.")
    .max(300, "La duración no puede superar los 300 minutos."),
  isActive: z.boolean(),
});

export type GymClassInput = z.infer<typeof gymClassSchema>;

export const classIdSchema = z.uuid("El identificador de la clase no es válido.");

export const gymClassPayloadSchema = gymClassSchema.extend({
  id: classIdSchema.optional(),
});

export const classActiveSchema = z.object({
  id: classIdSchema,
  isActive: z.boolean(),
});

export const classSessionIdSchema = z.uuid(
  "El identificador de la sesión no es válido.",
);

export const classSessionSchema = z.object({
  id: classSessionIdSchema.optional(),
  classId: z.uuid("Selecciona una clase válida."),
  sessionDate: classDateSchema,
  startTime: classTimeSchema,
  capacity: z
    .number("Ingresa un cupo válido.")
    .int("El cupo debe ser un número entero.")
    .min(1, "El cupo debe ser de al menos 1 persona.")
    .max(500, "El cupo no puede superar las 500 personas."),
});

export type ClassSessionInput = z.infer<typeof classSessionSchema>;

export const classSessionStatusSchema = z.object({
  id: classSessionIdSchema,
  status: z.enum(["cancelled", "completed"]),
});

/** Máximo de días que puede abarcar una consulta de calendario. */
export const CALENDAR_MAX_RANGE_DAYS = 62;

export const classSessionRangeSchema = z
  .object({
    from: classDateSchema,
    to: classDateSchema,
  })
  .refine(
    (value) =>
      Date.parse(`${value.to}T00:00:00Z`) >= Date.parse(`${value.from}T00:00:00Z`),
    {
      message: "La fecha final no puede ser anterior a la inicial.",
      path: ["to"],
    },
  )
  .refine(
    (value) => {
      const from = Date.parse(`${value.from}T00:00:00Z`);
      const to = Date.parse(`${value.to}T00:00:00Z`);
      const days = Math.round((to - from) / 86_400_000) + 1;
      return days <= CALENDAR_MAX_RANGE_DAYS;
    },
    {
      message: `El rango no puede superar ${CALENDAR_MAX_RANGE_DAYS} días.`,
      path: ["to"],
    },
  );

export type ClassSessionRangeInput = z.infer<typeof classSessionRangeSchema>;
