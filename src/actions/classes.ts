"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actionError, actionOk, type ActionResult } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  classActiveSchema,
  classIdSchema,
  classSessionSchema,
  classSessionStatusSchema,
  gymClassPayloadSchema,
} from "@/lib/validations/class";

const ADMIN_ONLY_MESSAGE =
  "Solo un administrador puede administrar las clases.";

function revalidateClassViews(): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/classes");
}

function revalidateSessionViews(): void {
  revalidateClassViews();
  revalidatePath("/dashboard/bookings");
}

export async function saveClass(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = gymClassPayloadSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa los datos de la clase.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const { id, name, instructor, durationMinutes, isActive } = parsed.data;
  const supabase = await createClient();
  const record = {
    name,
    instructor,
    duration_minutes: durationMinutes,
    is_active: isActive,
  };

  if (id) {
    const { data, error } = await supabase
      .from("classes")
      .update(record)
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      return actionError(
        "No se pudo actualizar la clase. Inténtalo nuevamente.",
      );
    }

    if (!data) {
      return actionError(
        "La clase no existe o no tienes permisos para modificarla.",
      );
    }

    revalidateClassViews();
    return actionOk({ id: data.id });
  }

  const { data, error } = await supabase
    .from("classes")
    .insert(record)
    .select("id")
    .single();

  if (error) {
    return actionError("No se pudo crear la clase. Inténtalo nuevamente.");
  }

  revalidateClassViews();
  return actionOk({ id: data.id });
}

export async function setClassActive(
  input: unknown,
): Promise<ActionResult<undefined>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = classActiveSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El cambio de estado no es válido.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("classes")
    .update({ is_active: parsed.data.isActive })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return actionError(
      "No se pudo cambiar el estado de la clase. Inténtalo nuevamente.",
    );
  }

  if (!data) {
    return actionError(
      "La clase no existe o no tienes permisos para modificarla.",
    );
  }

  revalidateClassViews();
  return actionOk(undefined);
}

export async function deleteClass(
  input: unknown,
): Promise<ActionResult<undefined>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = classIdSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El identificador de la clase no es válido.");
  }

  const supabase = await createClient();
  const { count, error: countError } = await supabase
    .from("class_sessions")
    .select("id", { count: "exact", head: true })
    .eq("class_id", parsed.data);

  if (countError) {
    return actionError(
      "No se pudo verificar el historial de la clase. Inténtalo nuevamente.",
    );
  }

  if ((count ?? 0) > 0) {
    return actionError(
      "No se puede eliminar una clase con sesiones registradas. Desactívala en su lugar para conservar el historial.",
    );
  }

  const { data, error } = await supabase
    .from("classes")
    .delete()
    .eq("id", parsed.data)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23503") {
      return actionError(
        "No se puede eliminar una clase con sesiones registradas. Desactívala en su lugar.",
      );
    }

    return actionError("No se pudo eliminar la clase. Inténtalo nuevamente.");
  }

  if (!data) {
    return actionError(
      "La clase no existe o no tienes permisos para eliminarla.",
    );
  }

  revalidateClassViews();
  return actionOk(undefined);
}

const SAVE_SESSION_MESSAGES: Record<string, string> = {
  saved: "Sesión guardada.",
  invalid_capacity: "El cupo debe ser mayor que cero.",
  class_not_found_or_inactive:
    "La clase no existe o está inactiva. Actívala antes de programar sesiones.",
  session_not_found: "La sesión ya no existe.",
  session_not_editable: "Solo se pueden editar sesiones programadas.",
  session_in_past: "No puedes programar una sesión en el pasado.",
  outside_opening_hours:
    "La sesión debe empezar dentro del horario del gimnasio y terminar antes del cierre.",
  slot_taken: "Ya existe una sesión de esta clase en esa fecha y hora.",
  capacity_below_bookings:
    "El cupo no puede ser menor que las reservas ya registradas para esta sesión.",
};

const SESSION_STATUS_MESSAGES: Record<string, string> = {
  updated: "Sesión actualizada.",
  not_found: "La sesión ya no existe.",
  invalid_status: "El cambio de estado no es válido para esta sesión.",
  already_in_status: "La sesión ya está en ese estado.",
  session_in_future: "No puedes completar una sesión que todavía no ocurrió.",
};

/**
 * El tipo generado declara `p_id` como string, pero el RPC acepta NULL para
 * crear una sesión nueva. El cast se limita a esta llamada.
 */
type SaveSessionRpcArgs = {
  p_capacity: number;
  p_class_id: string;
  p_id: string;
  p_session_date: string;
  p_start_time: string;
};

export async function saveSession(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = classSessionSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa los datos de la sesión.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const payload = parsed.data;
  const supabase = await createClient();
  const rpcArgs = {
    p_id: payload.id ?? null,
    p_class_id: payload.classId,
    p_session_date: payload.sessionDate,
    p_start_time: payload.startTime,
    p_capacity: payload.capacity,
  } as unknown as SaveSessionRpcArgs;

  const { data, error } = await supabase
    .rpc("save_class_session", rpcArgs)
    .maybeSingle();

  if (error) {
    return actionError(
      "No se pudo guardar la sesión. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "saved" || !data.session_id) {
    return actionError(
      SAVE_SESSION_MESSAGES[data?.outcome ?? ""] ??
        "No se pudo guardar la sesión.",
    );
  }

  revalidateSessionViews();
  return actionOk({ id: data.session_id });
}

export async function setSessionStatus(
  input: unknown,
): Promise<ActionResult<{ cancelledBookings: number }>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = classSessionStatusSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El cambio de estado no es válido.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("set_class_session_status", {
      p_id: parsed.data.id,
      p_status: parsed.data.status,
    })
    .maybeSingle();

  if (error) {
    return actionError(
      "No se pudo cambiar el estado de la sesión. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "updated") {
    return actionError(
      SESSION_STATUS_MESSAGES[data?.outcome ?? ""] ??
        "No se pudo cambiar el estado de la sesión.",
    );
  }

  revalidateSessionViews();
  return actionOk({ cancelledBookings: data.cancelled_bookings });
}
