import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getAuthState } from "@/lib/auth/session";
import { classSessionRangeSchema } from "@/lib/validations/class";
import { getSessionsInRange } from "@/services/classes";

/**
 * Sesiones de un rango para el calendario.
 * Exige sesión autenticada: la ruta no es pública aunque viva fuera de /dashboard.
 */
export async function GET(request: NextRequest) {
  const state = await getAuthState();

  if (state.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Debes iniciar sesión para consultar el calendario." },
      { status: 401 },
    );
  }

  if (state.status === "missing-profile") {
    return NextResponse.json(
      { error: "La cuenta no tiene un perfil de Fit IA asociado." },
      { status: 403 },
    );
  }

  const params = request.nextUrl.searchParams;
  const parsed = classSessionRangeSchema.safeParse({
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;

    return NextResponse.json(
      {
        error:
          fieldErrors.to?.[0] ??
          fieldErrors.from?.[0] ??
          "El rango de fechas no es válido.",
        fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const sessions = await getSessionsInRange(parsed.data.from, parsed.data.to);

    return NextResponse.json(
      { sessions },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("No se pudieron cargar las sesiones del calendario", error);

    return NextResponse.json(
      { error: "No se pudieron cargar las sesiones del calendario." },
      { status: 500 },
    );
  }
}
