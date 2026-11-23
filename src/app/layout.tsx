import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Fit IA — Gestión integral de gimnasios",
    template: "%s · Fit IA",
  },
  description:
    "Fit IA es el sistema de gestión y control de acceso para gimnasios: miembros, membresías, clases, reservas, pagos manuales y verificación de ingreso por dictado de CI.",
  applicationName: "Fit IA",
  keywords: [
    "gimnasio",
    "gestión de gimnasios",
    "control de acceso",
    "membresías",
    "Fit IA",
  ],
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#0f0f0f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${jakarta.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
