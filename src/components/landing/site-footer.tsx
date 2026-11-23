import Link from "next/link";

import { Brand } from "@/components/layout/brand";

const links = [
  { href: "#modulos", label: "Módulos" },
  { href: "#acceso", label: "Control de acceso" },
  { href: "#como-funciona", label: "Cómo funciona" },
  { href: "/login", label: "Iniciar sesión" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-white/5 bg-[#080908]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="space-y-3">
          <Brand />
          <p className="max-w-sm text-sm text-muted-foreground">
            Sistema de administración y control de acceso para gimnasios. Gestión de
            membresías y verificación de ingreso por dictado de CI.
          </p>
        </div>

        <nav aria-label="Navegación del pie de página">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/5">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© 2026 Fit IA. Todos los derechos reservados.</p>
          <p>Pagos registrados manualmente · Sin procesamiento online</p>
        </div>
      </div>
    </footer>
  );
}
