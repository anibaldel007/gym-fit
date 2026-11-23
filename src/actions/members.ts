"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { actionError, actionOk, type ActionResult } from "@/lib/actions/result";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  emptyToNull,
  memberIdSchema,
  memberSchema,
  memberStatusSchema,
} from "@/lib/validations/member";

const memberPayloadSchema = memberSchema.extend({
  id: memberIdSchema.optional(),
});

type MemberPayload = z.infer<typeof memberPayloadSchema>;

function revalidateMemberViews(memberId?: string): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/members");
  if (memberId) {
    revalidatePath(`/dashboard/members/${memberId}`);
  }
}

function toRecord(payload: MemberPayload) {
  return {
    name: payload.name,
    ci: payload.ci,
    phone: emptyToNull(payload.phone),
    email: emptyToNull(payload.email),
    profile_image: emptyToNull(payload.profileImage),
    status: payload.status,
  };
}

export async function saveMember(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  await requireUser();

  const parsed = memberPayloadSchema.safeParse(input);

  if (!parsed.success) {
    return actionError(
      "Revisa los datos del miembro.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  const payload = parsed.data;
  const supabase = await createClient();
  const record = toRecord(payload);

  if (payload.id) {
    const { data, error } = await supabase
      .from("members")
      .update(record)
      .eq("id", payload.id)
      .select("id")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return actionError("Ya existe un miembro con esa CI.", {
          ci: ["La CI ya está registrada en otro miembro."],
        });
      }

      return actionError(
        "No se pudo actualizar el miembro. Inténtalo nuevamente.",
      );
    }

    if (!data) {
      return actionError(
        "El miembro no existe o no tienes permisos para modificarlo.",
      );
    }

    revalidateMemberViews(payload.id);
    return actionOk({ id: data.id });
  }

  const { data, error } = await supabase
    .from("members")
    .insert(record)
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return actionError("Ya existe un miembro con esa CI.", {
        ci: ["La CI ya está registrada. Busca al miembro antes de crearlo."],
      });
    }

    return actionError(
      "No se pudo registrar el miembro. Inténtalo nuevamente.",
    );
  }

  revalidateMemberViews(data.id);
  return actionOk({ id: data.id });
}

export async function setMemberStatus(
  input: unknown,
): Promise<ActionResult<undefined>> {
  await requireUser();

  const parsed = memberStatusSchema.safeParse(input);

  if (!parsed.success) {
    return actionError("El cambio de estado no es válido.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return actionError(
      "No se pudo cambiar el estado del miembro. Inténtalo nuevamente.",
    );
  }

  if (!data) {
    return actionError(
      "El miembro no existe o no tienes permisos para modificarlo.",
    );
  }

  revalidateMemberViews(parsed.data.id);
  return actionOk(undefined);
}
