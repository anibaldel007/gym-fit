"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actionError, actionOk, type ActionResult } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { bookingMemberSearchSchema } from "@/lib/validations/booking";
import {
  paymentConfirmSchema,
  paymentCreateSchema,
  paymentDeleteSchema,
  paymentNotesSchema,
  paymentUpdateSchema,
} from "@/lib/validations/payment";
import { searchMembersWithMembership } from "@/services/members";
import type { BookableMember } from "@/types/bookings";
import type { PaymentStatus } from "@/types/domain";

const STAFF_ONLY_MESSAGE =
  "Solo el personal del gimnasio puede gestionar los pagos.";

const ADMIN_ONLY_MESSAGE =
  "Solo un administrador puede realizar esta operación sobre un pago.";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * El listado, el dashboard, el perfil del miembro y el comprobante muestran el
 * mismo cobro desde rutas distintas: todas se revalidan tras una mutación.
 */
function revalidatePaymentViews(
  memberId?: string | null,
  paymentId?: string | null,
): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/payments");
  revalidatePath("/dashboard/members");
  revalidatePath("/dashboard/memberships");

  if (memberId) {
    revalidatePath(`/dashboard/members/${memberId}`);
  }

  if (paymentId) {
    revalidatePath(`/print/payments/${paymentId}`);
  }
}

/**
 * Algunas RPC no devuelven el miembro afectado. Se lee antes de mutar solo para
 * saber qué perfil revalidar; la RPC sigue siendo la autoridad del resultado.
 */
async function getPaymentMemberId(
  supabase: SupabaseClient,
  paymentId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("payments")
    .select("member_id")
    .eq("id", paymentId)
    .maybeSingle();

  if (error) {
    return null;
  }

  return data?.member_id ?? null;
}

const REGISTER_MESSAGES: Record<string, string> = {
  member_not_found: "El miembro ya no existe.",
  member_inactive:
    "El miembro está inactivo. Reactívalo antes de registrar un pago.",
  membership_not_found: "El plan de membresía ya no existe.",
  membership_inactive:
    "El plan está desactivado. Elige un plan activo para el cobro.",
  invalid_amount: "El monto del pago no es válido.",
  invalid_concept: "El concepto debe tener entre 1 y 120 caracteres.",
  invalid_payment_date: "Selecciona una fecha de pago válida.",
  payment_date_in_future: "La fecha del pago no puede ser futura.",
  invalid_method: "El método de pago no es válido.",
  invalid_status: "El estado del pago no es válido.",
};

const CONFIRM_MESSAGES: Record<string, string> = {
  not_found: "El pago ya no existe.",
  already_paid: "El pago ya estaba confirmado.",
  member_inactive:
    "El miembro está inactivo. No se puede activar la membresía.",
  membership_missing: "El pago no tiene una membresía asociada.",
  membership_inactive: "El plan de la membresía está desactivado.",
};

const UPDATE_MESSAGES: Record<string, string> = {
  not_found: "El pago ya no existe.",
  not_pending: "Solo se pueden editar pagos pendientes.",
  invalid_amount: "El monto del pago no es válido.",
  invalid_concept: "El concepto debe tener entre 1 y 120 caracteres.",
  invalid_payment_date: "Selecciona una fecha de pago válida.",
  payment_date_in_future: "La fecha del pago no puede ser futura.",
  invalid_method: "El método de pago no es válido.",
};

const NOTES_MESSAGES: Record<string, string> = {
  not_found: "El pago ya no existe.",
  not_paid: "Solo se pueden editar las notas de un pago confirmado.",
  invalid_notes: "Las notas no pueden superar los 500 caracteres.",
};

const DELETE_MESSAGES: Record<string, string> = {
  not_found: "El pago ya no existe.",
  not_pending: "Solo se pueden eliminar pagos pendientes.",
  membership_not_pending:
    "La membresía vinculada ya no está pendiente; no se eliminó nada.",
};

type RegisterPaymentResult = {
  paymentId: string;
  receiptNumber: number;
  status: PaymentStatus;
  startDate: string;
  endDate: string;
};

/** Registra un cobro manual y su membresía (activa si está pagado). */
export async function registerPayment(
  input: unknown,
): Promise<ActionResult<RegisterPaymentResult>> {
  await requireUser();

  const parsed = paymentCreateSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa los datos del pago.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const { memberId, membershipId, amount, concept, paymentDate, method, status, notes } =
    parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("register_payment", {
      p_member_id: memberId,
      p_membership_id: membershipId,
      p_amount: amount,
      p_concept: concept,
      p_payment_date: paymentDate,
      p_method: method,
      p_status: status,
      p_notes: notes,
    })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? STAFF_ONLY_MESSAGE
        : "No se pudo registrar el pago. Inténtalo nuevamente.",
    );
  }

  if (
    !data ||
    data.outcome !== "registered" ||
    !data.payment_id ||
    !data.start_date ||
    !data.end_date
  ) {
    return actionError(
      REGISTER_MESSAGES[data?.outcome ?? ""] ?? "No se pudo registrar el pago.",
    );
  }

  revalidatePaymentViews(memberId, data.payment_id);

  return actionOk({
    paymentId: data.payment_id,
    receiptNumber: data.receipt_number,
    status,
    startDate: data.start_date,
    endDate: data.end_date,
  });
}

/**
 * Confirma un pago pendiente y activa su membresía. Devuelve el período real
 * calculado por la RPC, que es el que muestra el toast de confirmación.
 */
export async function confirmPayment(
  input: unknown,
): Promise<ActionResult<{ startDate: string; endDate: string }>> {
  await requireUser();

  const parsed = paymentConfirmSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El identificador del pago no es válido.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("confirm_payment_and_renew", { p_payment_id: parsed.data.id })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? STAFF_ONLY_MESSAGE
        : "No se pudo confirmar el pago. Inténtalo nuevamente.",
    );
  }

  if (
    !data ||
    data.outcome !== "confirmed" ||
    !data.start_date ||
    !data.end_date
  ) {
    revalidatePaymentViews(data?.member_id);
    return actionError(
      CONFIRM_MESSAGES[data?.outcome ?? ""] ?? "No se pudo confirmar el pago.",
    );
  }

  revalidatePaymentViews(data.member_id, parsed.data.id);

  return actionOk({
    startDate: data.start_date,
    endDate: data.end_date,
  });
}

/** Corrige un pago pendiente; el miembro y el plan no cambian. */
export async function updatePendingPayment(
  input: unknown,
): Promise<ActionResult<undefined>> {
  await requireUser();

  const parsed = paymentUpdateSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa los datos del pago.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const { id, amount, concept, paymentDate, method, notes } = parsed.data;
  const supabase = await createClient();
  const memberId = await getPaymentMemberId(supabase, id);
  const { data, error } = await supabase
    .rpc("update_pending_payment", {
      p_payment_id: id,
      p_amount: amount,
      p_concept: concept,
      p_payment_date: paymentDate,
      p_method: method,
      p_notes: notes,
    })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? STAFF_ONLY_MESSAGE
        : "No se pudo actualizar el pago. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "updated") {
    return actionError(
      UPDATE_MESSAGES[data?.outcome ?? ""] ?? "No se pudo actualizar el pago.",
    );
  }

  revalidatePaymentViews(memberId, id);
  return actionOk(undefined);
}

/** Notas de un pago confirmado: único campo editable y solo para admin. */
export async function savePaidPaymentNotes(
  input: unknown,
): Promise<ActionResult<undefined>> {
  await requireUser();

  const parsed = paymentNotesSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa las notas del pago.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const supabase = await createClient();
  const memberId = await getPaymentMemberId(supabase, parsed.data.id);
  const { data, error } = await supabase
    .rpc("set_paid_payment_notes", {
      p_payment_id: parsed.data.id,
      p_notes: parsed.data.notes,
    })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? ADMIN_ONLY_MESSAGE
        : "No se pudieron guardar las notas. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "updated") {
    return actionError(
      NOTES_MESSAGES[data?.outcome ?? ""] ??
        "No se pudieron guardar las notas.",
    );
  }

  revalidatePaymentViews(memberId, parsed.data.id);
  return actionOk(undefined);
}

/** Elimina un pago pendiente y su suscripción pendiente; solo admin. */
export async function deletePendingPayment(
  input: unknown,
): Promise<ActionResult<undefined>> {
  await requireUser();

  const parsed = paymentDeleteSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El identificador del pago no es válido.");
  }

  const supabase = await createClient();
  const memberId = await getPaymentMemberId(supabase, parsed.data.id);
  const { data, error } = await supabase
    .rpc("delete_pending_payment", { p_payment_id: parsed.data.id })
    .maybeSingle();

  if (error) {
    return actionError(
      error.code === "42501"
        ? ADMIN_ONLY_MESSAGE
        : "No se pudo eliminar el pago. Inténtalo nuevamente.",
    );
  }

  if (!data || data.outcome !== "deleted") {
    return actionError(
      DELETE_MESSAGES[data?.outcome ?? ""] ?? "No se pudo eliminar el pago.",
    );
  }

  revalidatePaymentViews(memberId, parsed.data.id);
  return actionOk(undefined);
}

/** Búsqueda de miembro desde el diálogo de pago (mínimo 2 caracteres). */
export async function searchPaymentMembers(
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

  const members = await searchMembersWithMembership(parsed.data.query);

  return actionOk(members);
}
