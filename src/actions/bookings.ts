"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actionError, actionOk, type ActionResult } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  bookingAttendanceSchema,
  bookingCancelSchema,
  bookingCreateSchema,
  bookingMemberSearchSchema,
  bookingSessionSchema,
} from "@/lib/validations/booking";
import {
  getSessionParticipants,
  searchBookableMembers,
} from "@/services/bookings";
import type { BookableMember, SessionParticipant } from "@/types/bookings";

const STAFF_ONLY_MESSAGE =
  "Solo el personal del gimnasio puede gestionar las reservas.";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * El panel de la reserva, las clases y el perfil del miembro muestran el mismo
 * dato desde rutas distintas: todas se revalidan tras una mutación.
 */
function revalidateBookingViews(memberId: string): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/classes");
  revalidatePath("/dashboard/bookings");
  revalidatePath(`/dashboard/members/${memberId}`);
}

/**
 * La RPC no devuelve el miembro afectado y forzar el id desde el cliente no es
 * confiable. Se lee antes de mutar solo para saber qué perfil revalidar; si la
 * lectura falla, la RPC sigue siendo la autoridad sobre el resultado.
 */
async function getBookingMemberId(
  supabase: SupabaseClient,
  bookingId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("bookings")
    .select("member_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (error) {
    return null;
  }

  return data?.member_id ?? null;
}

const BOOK_MESSAGES: Record<string, string> = {
  booked: "Reserva registrada.",
  member_not_found: "El miembro ya no existe.",
  member_inactive:
    "El miembro está inactivo. Reactívalo antes de registrar una reserva.",
  membership_invalid:
    "El miembro no tiene una membresía vigente con el plan activo.",
  session_not_found: "La sesión ya no existe.",
  session_not_bookable:
    "La sesión no admite reservas: está cancelada, la clase está inactiva o ya comenzó.",
  capacity_full: "La sesión no tiene cupos disponibles.",
  already_booked: "El miembro ya tiene una reserva activa en esta sesión.",
};

const CANCEL_MESSAGES: Record<string, string> = {
  cancelled: "Reserva cancelada.",
  not_found: "La reserva ya no existe.",
  already_cancelled: "La reserva ya estaba cancelada.",
  not_cancellable:
    "La reserva tiene asistencia registrada. Revierte la asistencia antes de cancelarla.",
};

const ATTENDANCE_MESSAGES: Record<string, string> = {
  updated: "Asistencia actualizada.",
  not_found: "La reserva ya no existe.",
  not_confirmed: "Solo se puede marcar asistencia en reservas confirmadas.",
  session_in_future:
    "No puedes marcar asistencia en una sesión que todavía no ocurrió.",
  revert_window_closed:
    "Solo puedes revertir la asistencia el mismo día de la sesión.",
};

export async function bookSession(
  input: unknown,
): Promise<ActionResult<{ bookingId: string }>> {
  await requireUser();

  const parsed = bookingCreateSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa los datos de la reserva.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const { memberId, classSessionId } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("book_class_session", {
      p_member_id: memberId,
      p_class_session_id: classSessionId,
    })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? STAFF_ONLY_MESSAGE
        : "No se pudo registrar la reserva. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "booked" || !data.booking_id) {
    return actionError(
      BOOK_MESSAGES[data?.outcome ?? ""] ?? "No se pudo registrar la reserva.",
    );
  }

  revalidateBookingViews(memberId);
  return actionOk({ bookingId: data.booking_id });
}

export async function cancelBooking(
  input: unknown,
): Promise<ActionResult<undefined>> {
  await requireUser();

  const parsed = bookingCancelSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El identificador de la reserva no es válido.");
  }

  const supabase = await createClient();
  const memberId = await getBookingMemberId(supabase, parsed.data.id);
  const { data, error } = await supabase
    .rpc("cancel_booking", { p_booking_id: parsed.data.id })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? STAFF_ONLY_MESSAGE
        : "No se pudo cancelar la reserva. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "cancelled") {
    return actionError(
      CANCEL_MESSAGES[data?.outcome ?? ""] ?? "No se pudo cancelar la reserva.",
    );
  }

  if (memberId) {
    revalidateBookingViews(memberId);
  }

  return actionOk(undefined);
}

export async function setAttendance(
  input: unknown,
): Promise<ActionResult<undefined>> {
  await requireUser();

  const parsed = bookingAttendanceSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("Los datos de asistencia no son válidos.");
  }

  const supabase = await createClient();
  const memberId = await getBookingMemberId(supabase, parsed.data.id);
  const { data, error } = await supabase
    .rpc("set_booking_attendance", {
      p_booking_id: parsed.data.id,
      p_attended: parsed.data.attended,
    })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? STAFF_ONLY_MESSAGE
        : "No se pudo actualizar la asistencia. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "updated") {
    return actionError(
      ATTENDANCE_MESSAGES[data?.outcome ?? ""] ??
        "No se pudo actualizar la asistencia.",
    );
  }

  if (memberId) {
    revalidateBookingViews(memberId);
  }

  return actionOk(undefined);
}

/** Búsqueda de miembro desde el diálogo de reserva (mínimo 2 caracteres). */
export async function searchMembers(
  input: unknown,
): Promise<ActionResult<BookableMember[]>> {
  await requireUser();

  const parsed = bookingMemberSearchSchema.safeParse(input);

  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;

    return actionError(
      fieldErrors.query?.[0] ?? "Escribe al menos 2 caracteres para buscar.",
      fieldErrors,
    );
  }

  const members = await searchBookableMembers(parsed.data.query);

  return actionOk(members);
}

/** Participantes activos de una sesión, cargados al abrir su detalle. */
export async function getParticipants(
  input: unknown,
): Promise<ActionResult<SessionParticipant[]>> {
  await requireUser();

  const parsed = bookingSessionSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El identificador de la sesión no es válido.");
  }

  const participants = await getSessionParticipants(parsed.data.sessionId);

  return actionOk(participants);
}
