import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesColumn,
  ClipboardCheck,
  CreditCard,
  ScanLine,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";

import { SectionHeading } from "@/components/landing/section-heading";
import { Button } from "@/components/ui/button";

const modules = [
  {
    icon: Users,
    name: "Miembros",
    description: "Alta, edición, búsqueda por nombre o CI y ficha con historial completo.",
  },
  {
    icon: CreditCard,
    name: "Membresías",
    description: "Planes con precio en Bs, duración y beneficios. Asociados y estado.",
  },
  {
    icon: CalendarDays,
    name: "Clases",
    description: "Calendario diario, semanal y mensual con instructor y cupos.",
  },
  {
    icon: ClipboardCheck,
    name: "Reservas",
    description: "Reservas por sesión con control de capacidad y estados.",
  },
  {
    icon: CreditCard,
    name: "Pagos manuales",
    description: "Efectivo, transferencia y POS. Comprobantes e ingresos del día.",
  },
  {
    icon: ScanLine,
    name: "Control de acceso",
    description: "Pantalla de recepción con dictado de CI y verificación segura.",
  },
  {
    icon: ScrollText,
    name: "Historial de accesos",
    description: "Cada intento con resultado, motivo, método y responsable.",
  },
  {
    icon: ChartNoAxesColumn,
    name: "Reportes",
    description: "Asistencia, renovaciones, ingresos y denegaciones con exportación.",
  },
  {
    icon: UserCog,
    name: "Usuarios",
    description: "Administradores y recepcionistas con permisos diferenciados.",
  },
  {
    icon: Settings,
    name: "Configuración",
    description: "Datos del gimnasio, zona horaria y horarios de atención.",
  },
  {
    icon: ShieldCheck,
    name: "Seguridad",
    description: "Autenticación, roles y políticas RLS sobre datos reales.",
  },
];

export function Modules() {
  return (
    <section
      id="modulos"
      aria-labelledby="modules-title"
      className="border-b border-white/5 py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            id="modules-title"
            align="left"
            eyebrow="Módulos del sistema"
            title="Un panel para toda la operación del gimnasio"
            description="Acceso según rol, desde cualquier computadora, tablet o celular de recepción."
          />
          <Button
            asChild
            variant="outline"
            size="lg"
            className="h-10 shrink-0 border-white/15 bg-white/5 font-semibold hover:bg-white/10"
          >
            <Link href="/login">
              Acceder
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((module) => (
            <li
              key={module.name}
              className="flex gap-3.5 rounded-xl border border-white/8 bg-white/[0.02] p-4 transition-colors hover:border-brand/25"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
                <module.icon className="size-4.5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">{module.name}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {module.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
