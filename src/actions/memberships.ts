"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actionError, actionOk, type ActionResult } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  membershipActiveSchema,
  membershipIdSchema,
  membershipSchema,
} from "@/lib/validations/membership";

const membershipPayloadSchema = membershipSchema.extend({
  id: membershipIdSchema.optional(),
});

const ADMIN_ONLY_MESSAGE =
  "Solo un administrador puede administrar los planes de membresía.";

function revalidateMembershipViews(): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/memberships");
  revalidatePath("/dashboard/members");
}

export async function saveMembership(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = membershipPayloadSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa los datos del plan.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const { id, name, price, durationDays, benefits, isActive } = parsed.data;
  const supabase = await createClient();
  const record = {
    name,
    price,
    duration_days: durationDays,
    benefits,
    is_active: isActive,
  };

  if (id) {
    const { data, error } = await supabase
      .from("memberships")
      .update(record)
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return actionError("Ya existe un plan con ese nombre.", {
          name: ["Ese nombre de plan ya está en uso."],
        });
      }

      return actionError(
        "No se pudo actualizar el plan. Inténtalo nuevamente.",
      );
    }

    if (!data) {
      return actionError(
        "El plan no existe o no tienes permisos para modificarlo.",
      );
    }

    revalidateMembershipViews();
    return actionOk({ id: data.id });
  }

  const { data, error } = await supabase
    .from("memberships")
    .insert(record)
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return actionError("Ya existe un plan con ese nombre.", {
        name: ["Ese nombre de plan ya está en uso."],
      });
    }

    return actionError("No se pudo crear el plan. Inténtalo nuevamente.");
  }

  revalidateMembershipViews();
  return actionOk({ id: data.id });
}

export async function setMembershipActive(
  input: unknown,
): Promise<ActionResult<undefined>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = membershipActiveSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El cambio de estado no es válido.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .update({ is_active: parsed.data.isActive })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return actionError(
      "No se pudo cambiar el estado del plan. Inténtalo nuevamente.",
    );
  }

  if (!data) {
    return actionError(
      "El plan no existe o no tienes permisos para modificarlo.",
    );
  }

  revalidateMembershipViews();
  return actionOk(undefined);
}

export async function deleteMembership(
  input: unknown,
): Promise<ActionResult<undefined>> {
  const user = await requireUser();

  if (user.role !== "admin") {
    return actionError(ADMIN_ONLY_MESSAGE);
  }

  const parsed = membershipIdSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El identificador del plan no es válido.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .delete()
    .eq("id", parsed.data)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23503") {
      return actionError(
        "No se puede eliminar el plan porque tiene membresías o pagos asociados. Desactívalo en su lugar.",
      );
    }

    return actionError("No se pudo eliminar el plan. Inténtalo nuevamente.");
  }

  if (!data) {
    return actionError(
      "El plan no existe o no tienes permisos para eliminarlo.",
    );
  }

  revalidateMembershipViews();
  return actionOk(undefined);
}
