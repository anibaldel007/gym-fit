import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

import { Button } from "@/components/ui/button";

const points = [
  "Datos en Supabase con RLS",
  "Roles admin y recepcionista",
  "Pagos manuales, sin pasarelas online",
];

export function CtaSection() {
  return (
    <section className="relative overflow-hidden py-20 lg:py-24">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-brand/25 bg-gradient-to-br from-brand/15 via-white/[0.02] to-transparent p-8 sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-brand/20 blur-[90px]"
          />
          <div className="relative max-w-2xl">
            <h2 className="text-3xl font-extrabold sm:text-4xl">
              Ordena la recepción desde el primer día
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              Registra miembros, asigna membresías y verifica el ingreso por dictado de
              cédula en una pantalla pensada para el mostrador.
            </p>

            <ul className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
              {points.map((point) => (
                <li
                  key={point}
                  className="flex items-center gap-2 text-sm text-muted-foreground"
                >
                  <Check className="size-4 text-brand" aria-hidden="true" />
                  {point}
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <Button asChild size="lg" className="h-11 px-5 text-sm font-semibold">
                <Link href="/login">
                  Iniciar sesión
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
