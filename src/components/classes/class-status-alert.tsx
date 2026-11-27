"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Power, PowerOff } from "lucide-react";
import { toast } from "sonner";

import { setClassActive } from "@/actions/classes";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ClassCatalogItem } from "@/types/classes";

type ClassStatusAlertProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gymClass: ClassCatalogItem;
};

export function ClassStatusAlert({
  open,
  onOpenChange,
  gymClass,
}: ClassStatusAlertProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function toggleActive() {
    startTransition(async () => {
      const result = await setClassActive({
        id: gymClass.id,
        isActive: !gymClass.isActive,
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(
        gymClass.isActive
          ? "Clase desactivada. Ya no se podrán programar nuevas sesiones."
          : "Clase activada. Ya está disponible para programar sesiones.",
      );
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {gymClass.isActive ? "Desactivar clase" : "Activar clase"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {gymClass.isActive ? (
              <>
                <span className="font-medium text-foreground">
                  {gymClass.name}
                </span>{" "}
                dejará de estar disponible para programar sesiones y para
                reservar. Las sesiones ya programadas conservan su historial,
                pero no aceptarán nuevas reservas.
              </>
            ) : (
              <>
                <span className="font-medium text-foreground">
                  {gymClass.name}
                </span>{" "}
                volverá a estar disponible para programar sesiones y reservar.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
          <Button
            type="button"
            variant={gymClass.isActive ? "destructive" : "default"}
            disabled={isPending}
            onClick={toggleActive}
          >
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : gymClass.isActive ? (
              <PowerOff aria-hidden="true" />
            ) : (
              <Power aria-hidden="true" />
            )}
            {gymClass.isActive ? "Sí, desactivar" : "Sí, activar"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
