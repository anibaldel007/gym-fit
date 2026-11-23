import {
  Lock,
  Mic,
  ShieldX,
  ShieldCheck,
  Timer,
  UserCheck,
} from "lucide-react";

import { SectionHeading } from "@/components/landing/section-heading";

const steps = [
  {
    icon: Mic,
    title: "1. Dictado del CI",
    description:
      "El recepcionista activa el micrófono y la persona dicta su cédula. También se puede escribir manualmente.",
  },
  {
    icon: UserCheck,
    title: "2. Revisión del número",
    description:
      "El CI reconocido aparece en un campo editable para corregir cualquier error antes de continuar.",
  },
  {
    icon: ShieldCheck,
    title: "3. Verificación en el servidor",
    description:
      "Una función segura consulta al miembro, su membresía vigente y las fechas según la zona horaria del gimnasio.",
  },
  {
    icon: Timer,
    title: "4. Respuesta y registro",
    description:
      "Se muestra ACCESO PERMITIDO o DENEGADO con el motivo, y el intento queda registrado en el historial.",
  },
];

const safeguards = [
  {
    icon: Lock,
    title: "Autorización solo en el backend",
    description:
      "El navegador nunca decide si una persona puede ingresar: no se confía en estados enviados desde el cliente.",
  },
  {
    icon: ShieldX,
    title: "Datos mínimos",
    description:
      "El historial guarda el resultado y el motivo, no el número completo de cédula.",
  },
];

export function AccessSection() {
  return (
    <section
      id="acceso"
      aria-labelledby="access-title"
      className="relative overflow-hidden border-b border-white/5 py-20 lg:py-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 -left-32 h-80 w-80 -translate-y-1/2 rounded-full bg-brand/10 blur-[100px]"
      />
      <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-start lg:gap-16 lg:px-8">
        <div className="lg:sticky lg:top-24">
          <SectionHeading
            id="access-title"
            align="left"
            eyebrow="Funcionalidad diferenciadora"
            title="Control de acceso con dictado de Cédula de Identidad"
            description="Pensado para la recepción del gimnasio: grande, claro y rápido. Si el navegador no soporta reconocimiento de voz, el ingreso manual está siempre disponible."
          />

          <div className="mt-8 space-y-4">
            {safeguards.map((item) => (
              <div
                key={item.title}
                className="flex gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-4"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <ol className="relative space-y-3">
          {steps.map((step) => (
            <li
              key={step.title}
              className="flex gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-brand/20 bg-brand/10 text-brand">
                <step.icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold">{step.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
