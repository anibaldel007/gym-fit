"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Clock,
  Dumbbell,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Power,
  PowerOff,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { deleteClass } from "@/actions/classes";
import { ClassFormDialog } from "@/components/classes/class-form-dialog";
import { ClassStatusAlert } from "@/components/classes/class-status-alert";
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
import type { ClassCatalogItem } from "@/types/classes";

type ClassCardProps = {
  gymClass: ClassCatalogItem;
  canManage: boolean;
};

export function ClassCard({ gymClass, canManage }: ClassCardProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const sessionLabel = gymClass.sessionCount === 1 ? "sesión" : "sesiones";

  function confirmDelete() {
    startTransition(async () => {
      const result = await deleteClass(gymClass.id);

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success("Clase eliminada.");
      setDeleteOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Card className={cn(!gymClass.isActive && "opacity-90")}>
        <CardHeader>
          <CardTitle className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
              <Dumbbell className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">{gymClass.name}</span>
            <Badge
              variant="outline"
              className={cn(
                "font-medium",
                gymClass.isActive
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-border bg-muted text-muted-foreground",
              )}
            >
              {gymClass.isActive ? "Activa" : "Inactiva"}
            </Badge>
          </CardTitle>
          <CardDescription className="flex items-center gap-1.5">
            <UserRound className="size-3.5" aria-hidden="true" />
            {gymClass.instructor}
          </CardDescription>

          {canManage ? (
            <CardAction>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Acciones para la clase ${gymClass.name}`}
                  >
                    <MoreHorizontal aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                    <Pencil aria-hidden="true" />
                    Editar clase
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setStatusOpen(true)}>
                    {gymClass.isActive ? (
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

        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="gap-1 font-medium">
              <Clock aria-hidden="true" />
              {gymClass.durationMinutes} min
            </Badge>
            <Badge variant="outline" className="gap-1 font-medium">
              <CalendarDays aria-hidden="true" />
              {gymClass.sessionCount} {sessionLabel}
            </Badge>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            {gymClass.sessionCount === 0
              ? "Sin sesiones programadas. Puedes eliminarla si ya no la usarás."
              : "Tiene historial de sesiones. Desactívala en lugar de eliminarla."}
          </p>
        </CardContent>
      </Card>

      {canManage ? (
        <>
          <ClassFormDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            gymClass={gymClass}
          />
          <ClassStatusAlert
            open={statusOpen}
            onOpenChange={setStatusOpen}
            gymClass={gymClass}
          />

          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Eliminar clase</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta acción es permanente.{" "}
                  <span className="font-medium text-foreground">
                    {gymClass.name}
                  </span>{" "}
                  {gymClass.sessionCount > 0
                    ? `tiene ${gymClass.sessionCount} ${sessionLabel} registradas: no se podrá eliminar y deberás desactivarla para conservar el historial.`
                    : "no tiene sesiones registradas y se puede eliminar."}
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
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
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
