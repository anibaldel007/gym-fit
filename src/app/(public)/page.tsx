import type { Metadata } from "next";

import { AccessSection } from "@/components/landing/access-section";
import { CtaSection } from "@/components/landing/cta-section";
import { Features } from "@/components/landing/features";
import { Hero } from "@/components/landing/hero";
import { Modules } from "@/components/landing/modules";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";

export const metadata: Metadata = {
  title: {
    absolute: "Fit IA — Gestión integral y control de acceso para gimnasios",
  },
  description:
    "Administra miembros, membresías, clases, reservas y pagos manuales. Controla el ingreso del gimnasio con dictado de Cédula de Identidad y verificación de membresía en tiempo real.",
};

export default function LandingPage() {
  return (
    <div className="dark flex min-h-svh flex-1 flex-col bg-background text-foreground">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Features />
        <AccessSection />
        <Modules />
        <CtaSection />
      </main>
      <SiteFooter />
    </div>
  );
}
