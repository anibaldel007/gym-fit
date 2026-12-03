import Link from "next/link";
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  History,
  LayoutDashboard,
  Layers,
  Mic,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { Brand } from "@/components/layout/brand";
import { cn } from "@/lib/utils";
import { GYM_ROLE_LABELS, type GymRole, type SessionUser } from "@/types/domain";

type NavLink = {
  kind: "link";
  href: string;
  label: string;
  icon: LucideIcon;
  roles: GymRole[];
};

type NavUpcoming = {
  kind: "upcoming";
  label: string;
  icon: LucideIcon;
  stage: string;
  roles: GymRole[];
};

type NavItem = NavLink | NavUpcoming;

const ALL_ROLES: GymRole[] = ["admin", "receptionist"];
const ADMIN_ONLY: GymRole[] = ["admin"];

const NAV_ITEMS: NavItem[] = [
  {
    kind: "link",
    href: "/dashboard",
    label: "Panel",
    icon: LayoutDashboard,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/members",
    label: "Miembros",
    icon: Users,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/memberships",
    label: "Membresías",
    icon: Layers,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/classes",
    label: "Clases",
    icon: CalendarDays,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/bookings",
    label: "Reservas",
    icon: ClipboardList,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/payments",
    label: "Pagos",
    icon: Wallet,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/access-control",
    label: "Control de acceso",
    icon: Mic,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/access-history",
    label: "Historial de accesos",
    icon: History,
    roles: ALL_ROLES,
  },
  {
    kind: "link",
    href: "/dashboard/reports",
    label: "Reportes",
    icon: BarChart3,
    roles: ADMIN_ONLY,
  },
  {
    kind: "upcoming",
    label: "Usuarios",
    icon: ShieldCheck,
    stage: "Etapa 7",
    roles: ADMIN_ONLY,
  },
  {
    kind: "upcoming",
    label: "Configuración",
    icon: Settings,
    stage: "Etapa 7",
    roles: ADMIN_ONLY,
  },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

type SidebarNavProps = {
  pathname: string;
  user: SessionUser;
  onNavigate?: () => void;
};

function SidebarNav({ pathname, user, onNavigate }: SidebarNavProps) {
  const visibleItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(user.role),
  );

  return (
    <nav aria-label="Módulos del panel" className="flex-1 overflow-y-auto px-3 py-4">
      <p className="px-2 pb-2 text-[0.65rem] font-semibold tracking-[0.18em] text-white/35 uppercase">
        Gestión
      </p>
      <ul className="space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;

          if (item.kind === "upcoming") {
            return (
              <li key={item.label}>
                <span
                  aria-disabled="true"
                  title={`Disponible en la ${item.stage}`}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-white/35"
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[0.6rem] font-medium text-white/40">
                    {item.stage}
                  </span>
                </span>
              </li>
            );
          }

          const active = isActive(pathname, item.href);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-white",
                )}
              >
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    active ? "text-brand" : "text-white/50",
                  )}
                  aria-hidden="true"
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SidebarFooter({ user }: { user: SessionUser }) {
  return (
    <div className="border-t border-sidebar-border p-3">
      <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-2.5 py-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand">
          {user.fullName
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part.charAt(0).toUpperCase())
            .join("")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">
            {user.fullName}
          </p>
          <p className="truncate text-[0.7rem] text-white/45">
            {GYM_ROLE_LABELS[user.role]}
          </p>
        </div>
      </div>
    </div>
  );
}

export function SidebarContent({
  pathname,
  user,
  onNavigate,
}: SidebarNavProps) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-4">
        <Brand href="/dashboard" tone="inverse" />
      </div>
      <SidebarNav pathname={pathname} user={user} onNavigate={onNavigate} />
      <SidebarFooter user={user} />
    </div>
  );
}
