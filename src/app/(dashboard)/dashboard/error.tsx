"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleExclamationPoint } from "lucide-react";

import { Button } from "@/components/ui/button";

type DashboardErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function DashboardError({
  error,
  reset,
}: DashboardErrorProps) {
  useEffect(() => {
    console.error("Error en el panel de Fit IA:", error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-danger/30 bg-card p-6 text-center">
        <span className="mx-auto grid size-11 place-items-center rounded-xl bg-danger/10 text-danger">
          <TriangleExclamationPoint className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-lg font-extrabold">
          No se pudo cargar el panel
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          Ocurrió un error al consultar Supabase con tu sesión. Verifica tu
          conexión e inténtalo de nuevo.
        </p>
        <Button type="button" onClick={reset} className="mt-5">
          <RotateCcw className="size-4" aria-hidden="true" />
          Reintentar
        </Button>
      </div>
    </div>
  );
}
