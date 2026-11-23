import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CircleCheck,
  Clock3,
  Mic,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";

const highlights = [
  "Dictado de CI en español (es-BO)",
  "Verificación en tiempo real",
  "Cada intento queda registrado",
];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-white/5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[32rem] w-[32rem] -translate-x-1/2 rounded-full bg-brand/20 blur-[120px]"
      />

      <div className="relative mx-auto grid w-full max-w-6xl gap-14 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-8 lg:pt-24 lg:pb-28">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-semibold tracking-wide text-brand uppercase">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Sistema de gestión para gimnasios
          </span>

          <h1 className="mt-6 text-4xl leading-[1.05] font-extrabold sm:text-5xl lg:text-6xl">
            Tu gimnasio, bajo control.
            <span className="mt-2 block text-brand-gradient">
              Acceso por voz, sin filas.
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Fit IA administra miembros, membresías, clases, reservas y pagos manuales
            en un solo lugar. En recepción, la persona dicta su Cédula de Identidad y
            el sistema verifica al instante si su membresía está vigente.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-11 px-5 text-sm font-semibold">
              <Link href="/login">
                Ingresar al sistema
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-11 border-white/15 bg-white/5 px-5 text-sm font-semibold hover:bg-white/10"
            >
              <a href="#modulos">Ver módulos</a>
            </Button>
          </div>

          <ul className="mt-8 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {highlights.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <CircleCheck
                  className="size-4 shrink-0 text-brand"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <AccessPreview />
      </div>
    </section>
  );
}

function AccessPreview() {
  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-[2.5rem] bg-brand/10 blur-2xl"
      />

      <div className="relative rounded-[2rem] border border-white/10 bg-[#0e120f] p-5 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)] sm:p-7">
        <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-4">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-brand" />
            </span>
            Recepción · Control de acceso
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2 py-0.5 text-[0.7rem] font-medium text-muted-foreground">
            <Clock3 className="size-3" aria-hidden="true" />
            Vista previa
          </span>
        </div>

        <div className="flex flex-col items-center pt-7 pb-2 text-center">
          <div className="relative grid size-20 place-items-center rounded-full bg-brand text-brand-foreground shadow-[0_0_0_10px_rgba(34,197,94,0.08),0_0_60px_-10px_rgba(34,197,94,0.9)]">
            <Mic className="size-9" strokeWidth={2.2} aria-hidden="true" />
          </div>
          <p className="mt-5 text-sm font-medium text-muted-foreground">
            Dicta tu número de CI para verificar tu ingreso
          </p>

          <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 font-mono text-xl tracking-[0.35em] text-foreground">
            7 8 4 5 1 2 3
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-brand/25 bg-brand/[0.08] p-4">
          <div className="flex items-center gap-2 text-sm font-extrabold tracking-wide text-brand uppercase">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Acceso permitido
          </div>
          <div className="mt-3 flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-bold">
              MG
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">María Gonzales</p>
              <p className="truncate text-xs text-muted-foreground">
                CI ••••123 · Plan Mensual · Vence 30/11/2026
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 text-[0.7rem]">
          <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-muted-foreground">
            <BadgeCheck className="size-3.5 text-brand" aria-hidden="true" />
            Membresía vigente
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-muted-foreground">
            <ShieldCheck className="size-3.5 text-brand" aria-hidden="true" />
            Intento registrado
          </div>
        </div>
      </div>
    </div>
  );
}
