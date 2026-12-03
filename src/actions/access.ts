"use server";

import { z } from "zod";

import { actionError, actionOk, type ActionResult } from "@/lib/actions/result";
import { getAccessGate } from "@/lib/access/gate";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { accessVerifySchema } from "@/lib/validations/access";
import type { AccessVerifyResult } from "@/types/access";
import {
  toAccessDecision,
  toAccessReason,
  type AccessMethod,
} from "@/types/domain";

const STAFF_ONLY_MESSAGE =
  "Solo el personal del gimnasio puede verificar accesos.";
const NETWORK_MESSAGE =
  "No se pudo verificar el acceso. Revisa la conexión e inténtalo de nuevo.";
const GENERIC_MESSAGE =
  "No se pudo verificar el acceso. Inténtalo nuevamente.";

async function requestVerification(ci: string, method: AccessMethod) {
  const supabase = await createClient();

  return supabase
    .rpc("verify_access", { p_ci: ci, p_method: method })
    .single();
}

type VerificationResponse = Awaited<ReturnType<typeof requestVerification>>;

/**
 * Verificación de ingreso por CI. La decisión la toma `verify_access` en
 * PostgreSQL: el cliente solo aporta el CI y el método de entrada. El historial
 * se renderiza por request, así que no se revalida ninguna ruta.
 */
export async function verifyAccess(
  input: unknown,
): Promise<ActionResult<AccessVerifyResult>> {
  await requireUser();

  const parsed = accessVerifySchema.safeParse(input);

  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;

    return actionError(
      fieldErrors.ci?.[0] ?? "Revisa el número de CI.",
      fieldErrors,
    );
  }

  let response: VerificationResponse;

  try {
    response = await requestVerification(parsed.data.ci, parsed.data.method);
  } catch {
    return actionError(NETWORK_MESSAGE);
  }

  const { data, error } = response;

  if (error) {
    if (error.code === "42501") {
      return actionError(STAFF_ONLY_MESSAGE);
    }

    return actionError(error.code === "" ? NETWORK_MESSAGE : GENERIC_MESSAGE);
  }

  if (!data) {
    return actionError(GENERIC_MESSAGE);
  }

  const result: AccessVerifyResult = {
    decision: toAccessDecision(data.decision),
    reason: toAccessReason(data.reason),
    logId: data.log_id,
    checkedAt: data.checked_at,
    firstCheckedAt: data.first_checked_at,
    memberName: data.member_name,
    memberCiMasked: data.member_ci_masked,
    memberPhotoUrl: data.member_photo_url,
    membershipName: data.membership_name,
    membershipEndDate: data.membership_end_date,
  };

  if (result.decision === "allowed" && result.logId) {
    try {
      await getAccessGate().notify({
        logId: result.logId,
        checkedAt: result.checkedAt,
      });
    } catch {
      // La autorización ya quedó registrada; un fallo del adaptador no la revierte.
    }
  }

  return actionOk(result);
}
