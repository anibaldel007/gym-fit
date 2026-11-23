"use client";

import { LogOut } from "lucide-react";

import { signOutAction } from "@/actions/auth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getInitials } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import { GYM_ROLE_LABELS, type SessionUser } from "@/types/domain";

type UserMenuProps = {
  user: SessionUser;
  align?: "start" | "end";
};

export function UserMenu({ user, align = "end" }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex items-center gap-2 rounded-lg border border-transparent p-1 text-left transition-colors",
            "hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          )}
          aria-label={`Menú de ${user.fullName}`}
        >
          <Avatar className="size-8">
            <AvatarFallback className="bg-brand/15 text-xs font-bold text-brand">
              {getInitials(user.fullName)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden min-w-0 flex-col pr-1 sm:flex">
            <span className="max-w-40 truncate text-sm leading-tight font-semibold">
              {user.fullName}
            </span>
            <span className="text-[0.7rem] leading-tight text-muted-foreground">
              {GYM_ROLE_LABELS[user.role]}
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-60">
        <DropdownMenuLabel>
          <p className="truncate text-sm font-semibold">{user.fullName}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">
            {user.email ?? "Sin correo registrado"}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full cursor-pointer">
              <LogOut aria-hidden="true" />
              Cerrar sesión
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
