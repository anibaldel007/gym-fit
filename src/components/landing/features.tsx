import {
  CalendarDays,
  ChartNoAxesColumn,
  Mic,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";

import { SectionHeading } from "@/components/landing/section-heading";

const features = [
  {
    icon: Mic,
    title: "Ingreso por dictado de CI",
    description:
      "La persona dicta su cédula, el sistema la convierte en números y verifica la membresía en el backend antes de autorizar.",
    highlight: true,
  },
  {
    icon: Users,
    title: "Miembros y membresías",
    description:
      "Ficha completa de cada miembro, historial de planes, renovaciones y fechas de vencimiento siempre al día.",
  },
  {
    icon: CalendarDays,
    title: "Clases y reservas",
    description:
      "Calendario de sesiones con instructor, cupos y control de capacidad. Sin reservas duplicadas.",
  },
  {
    icon: Wallet,
    title: "Pagos manuales",
    description:
      "Efectivo, transferencia o POS físico. Un pago pendiente no habilita el acceso hasta confirmarse.",
  },
  {
    icon: ChartNoAxesColumn,
    title: "Reportes con datos reales",
    description:
      "Ingresos del día y del mes, asistencia, vencimientos y accesos denegados, exportables a CSV.",
  },
  {
    icon: ShieldCheck,
    title: "Roles y permisos",
    description:
      "Administrador y recepcionista con permisos definidos en el servidor y protegidos con RLS.",
  },
];

export function Features() {
  return (
    <section
      id="como-funciona"
      aria-labelledby="features-title"
      className="relative border-b border-white/5 py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="features-title"
          eyebrow="Todo en un solo sistema"
          title="Menos planillas, más control de tu operación"
          description="Cada módulo comparte la misma base de datos y las mismas reglas de negocio, así la información de recepción coincide siempre con la de administración."
        />

        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <li
              key={feature.title}
              className="group relative overflow-hidden rounded-2xl border border-white/8 bg-white/[0.02] p-6 transition-colors hover:border-brand/30 hover:bg-white/[0.04]"
            >
              {feature.highlight ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/60 to-transparent"
                />
              ) : null}
              <span className="grid size-11 place-items-center rounded-xl border border-brand/20 bg-brand/10 text-brand">
                <feature.icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-base font-bold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {feature.description}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
