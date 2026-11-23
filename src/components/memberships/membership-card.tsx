"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Power,
  PowerOff,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import {
  deleteMembership,
  setMembershipActive,
} from "@/actions/memberships";
import { MembershipFormDialog } from "@/components/memberships/membership-form-dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { formatCurrencyBs } from "@/lib/utils/format";
import type { MembershipPlan } from "@/types/memberships";

type MembershipCardProps = {
  plan: MembershipPlan;
  canManage: boolean;
};

export function MembershipCard({ plan, canManage }: MembershipCardProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [activeOpen, setActiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const planLabel = plan.durationDays === 1 ? "1 día" : `${plan.durationDays} días`;

  function toggleActive() {
    startTransition(async () => {
      const result = await setMembershipActive({
        id: plan.id,
        isActive: !plan.isActive,
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(
        plan.isActive
          ? "Plan desactivado. Ya no se podrá asignar ni renovar."
          : "Plan activado. Ya está disponible para asignaciones.",
      );
      setActiveOpen(false);
      router.refresh();
    });
  }

  function confirmDelete() {
    startTransition(async () => {
      const result = await deleteMembership(plan.id);

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success("Plan de membresía eliminado.");
      setDeleteOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Card className={cn(!plan.isActive && "opacity-90")}>
        <CardHeader>
          <CardTitle className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate">{plan.name}</span>
            <Badge
              variant="outline"
              className={cn(
                "font-medium",
                plan.isActive
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-border bg-muted text-muted-foreground",
              )}
            >
              {plan.isActive ? "Activo" : "Inactivo"}
            </Badge>
          </CardTitle>
          <CardDescription className="flex items-center gap-1.5">
            <CalendarClock className="size-3.5" aria-hidden="true" />
            Duración: {planLabel}
          </CardDescription>

          {canManage ? (
            <CardAction>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Acciones para el plan ${plan.name}`}
                  >
                    <MoreHorizontal aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                    <Pencil aria-hidden="true" />
                    Editar plan
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setActiveOpen(true)}>
                    {plan.isActive ? (
                      <>
                        <PowerOff aria-hidden="true" />
                        Desactivar
                      </>
                    ) : (
                      <>
                        <Power aria-hidden="true" />
                        Activar
                      </>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setDeleteOpen(true)}
                  >
                    <Trash2 aria-hidden="true" />
                    Eliminar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </CardAction>
          ) : null}
        </CardHeader>

        <CardContent className="space-y-4">
          <div>
            <p className="text-2xl font-extrabold tabular-nums">
              {formatCurrencyBs(plan.price)}
            </p>
            <p className="text-xs text-muted-foreground">
              Precio por {planLabel.toLowerCase()}
            </p>
          </div>

          {plan.benefits.length > 0 ? (
            <ul className="space-y-1.5">
              {plan.benefits.map((benefit) => (
                <li
                  key={benefit}
                  className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"
                >
                  <Check
                    className="mt-0.5 size-3.5 shrink-0 text-brand"
                    aria-hidden="true"
                  />
                  <span className="break-words">{benefit}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              Sin beneficios detallados.
            </p>
          )}

          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2 text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              {plan.memberCount}{" "}
              {plan.memberCount === 1 ? "miembro" : "miembros"}
            </span>
            <span className="text-muted-foreground">
              {plan.activeCount} con plan vigente
            </span>
          </div>
        </CardContent>
      </Card>

      {canManage ? (
        <>
          <MembershipFormDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            plan={plan}
          />

          <AlertDialog open={activeOpen} onOpenChange={setActiveOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {plan.isActive ? "Desactivar plan" : "Activar plan"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {plan.isActive ? (
                    <>
                      <span className="font-medium text-foreground">
                        {plan.name}
                      </span>{" "}
                      dejará de estar disponible para nuevas asignaciones y
                      renovaciones. Los miembros con este plan asignado
                      conservan sus fechas, pero el ingreso no se autoriza con
                      un plan desactivado.
                    </>
                  ) : (
                    <>
                      <span className="font-medium text-foreground">
                        {plan.name}
                      </span>{" "}
                      volverá a estar disponible para asignar y renovar.
                    </>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>
                  Cancelar
                </AlertDialogCancel>
                <Button
                  type="button"
                  variant={plan.isActive ? "destructive" : "default"}
                  disabled={isPending}
                  onClick={toggleActive}
                >
                  {isPending ? (
                    <LoaderCircle
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : plan.isActive ? (
                    <PowerOff aria-hidden="true" />
                  ) : (
                    <Power aria-hidden="true" />
                  )}
                  {plan.isActive ? "Sí, desactivar" : "Sí, activar"}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Eliminar plan</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta acción es permanente. No podrás eliminar{" "}
                  <span className="font-medium text-foreground">
                    {plan.name}
                  </span>{" "}
                  si tiene membresías o pagos asociados: en ese caso desactívalo
                  en su lugar.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>
                  Cancelar
                </AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={confirmDelete}
                >
                  {isPending ? (
                    <LoaderCircle
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Trash2 aria-hidden="true" />
                  )}
                  Sí, eliminar
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : null}
    </>
  );
}
