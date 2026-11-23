import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Mic, ShieldCheck, Users } from "lucide-react";

import { Brand } from "@/components/layout/brand";

const benefits = [
  {
    icon: Mic,
    title: "Ingreso por dictado de CI",
    description: "Verificación de membresía en tiempo real desde la recepción.",
  },
  {
    icon: Users,
    title: "Miembros y membresías",
    description: "Historial completo, renovaciones y vencimientos al día.",
  },
  {
    icon: ShieldCheck,
    title: "Acceso seguro",
    description: "Roles definidos en el servidor y datos protegidos con RLS.",
  },
];

type AuthShellProps = {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthShell({
  title,
  description,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="dark grid min-h-svh flex-1 bg-[#0a0b0a] text-foreground lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden border-r border-white/5 p-12 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-brand/20 blur-[120px]"
        />

        <div className="relative">
          <Brand />
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl leading-tight font-extrabold">
            Control total de tu gimnasio, desde la puerta hasta los reportes.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Fit IA centraliza miembros, membresías, clases, reservas y pagos
            manuales en un solo panel.
          </p>

          <ul className="mt-8 space-y-4">
            {benefits.map((benefit) => (
              <li key={benefit.title} className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
                  <benefit.icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{benefit.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {benefit.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-muted-foreground">
          Acceso restringido al personal autorizado del gimnasio.
        </p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Brand />
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>

          <div className="mt-8">{children}</div>

          {footer ? <div className="mt-8">{footer}</div> : null}

          <Link
            href="/"
            className="mt-8 inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Volver al inicio
          </Link>
        </div>
      </main>
    </div>
  );
}
