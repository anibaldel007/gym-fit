import { NextResponse, type NextRequest } from "next/server";

import { getAuthState } from "@/lib/auth/session";
import { csvFilename, serializeReportCsv } from "@/lib/reports/csv";
import {
  reportSlugSchema,
  resolveReportRange,
} from "@/lib/validations/report";
import { getGymConfig } from "@/services/gym-config";
import { getReportData, ReportTooLargeError } from "@/services/reports";

type ReportExportContext = {
  params: Promise<{ report: string }>;
};

function jsonError(message: string, status: number): NextResponse {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Exportación CSV de un reporte (SPEC 05).
 *
 * Solo admin: la sesión se verifica aquí y no en el layout, porque esta ruta
 * vive fuera de `/dashboard`. El slug y el rango usan las mismas validaciones
 * que la página para que ambos coincidan.
 */
export async function GET(request: NextRequest, context: ReportExportContext) {
  const state = await getAuthState();

  if (state.status === "unauthenticated") {
    return jsonError("Debes iniciar sesión para exportar reportes.", 401);
  }

  if (state.status === "missing-profile") {
    return jsonError("La cuenta no tiene un perfil de Fit IA asociado.", 403);
  }

  if (state.user.role !== "admin") {
    return jsonError("Solo un administrador puede exportar reportes.", 403);
  }

  const { report } = await context.params;
  const parsedSlug = reportSlugSchema.safeParse(report);

  if (!parsedSlug.success) {
    return jsonError("El reporte solicitado no existe.", 400);
  }

  const config = await getGymConfig();
  const timezone = config?.timezone ?? "America/La_Paz";
  const params = request.nextUrl.searchParams;
  const resolved = resolveReportRange(
    { from: params.get("from"), to: params.get("to") },
    timezone,
  );

  if (resolved.error) {
    return jsonError(resolved.error, 400);
  }

  const { range } = resolved;

  try {
    const data = await getReportData(parsedSlug.data, range);
    const csv = serializeReportCsv(
      data.table.columns,
      data.table.rows,
      timezone,
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${csvFilename(
          parsedSlug.data,
          range.from,
          range.to,
        )}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof ReportTooLargeError) {
      return jsonError(error.message, 400);
    }

    console.error("No se pudo exportar el reporte", error);

    return jsonError("No se pudo generar el reporte.", 500);
  }
}
