"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, UserRoundCheck, UserRoundX } from "lucide-react";
import { toast } from "sonner";

import { setMemberStatus } from "@/actions/members";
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
import type { MemberStatus } from "@/types/domain";

type MemberStatusActionProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: {
    id: string;
    name: string;
    status: MemberStatus;
  };
};

export function MemberStatusAlert({
  open,
  onOpenChange,
  member,
}: MemberStatusActionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const nextStatus: MemberStatus =
    member.status === "active" ? "inactive" : "active";
  const deactivating = nextStatus === "inactive";

  function confirm() {
    startTransition(async () => {
      const result = await setMemberStatus({
        id: member.id,
        status: nextStatus,
      });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(
        deactivating
          ? "Miembro desactivado. Ya no podrá ingresar."
          : "Miembro reactivado.",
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
            {deactivating ? "Desactivar miembro" : "Reactivar miembro"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {deactivating ? (
              <>
                <span className="font-medium text-foreground">
                  {member.name}
                </span>{" "}
                quedará inactivo y el control de acceso le negará el ingreso,
                aunque tenga una membresía vigente. Puedes reactivarlo cuando
                quieras.
              </>
            ) : (
              <>
                <span className="font-medium text-foreground">
                  {member.name}
                </span>{" "}
                volverá a estar activo. El ingreso seguirá dependiendo de su
                membresía vigente.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
          <Button
            type="button"
            variant={deactivating ? "destructive" : "default"}
            disabled={isPending}
            onClick={confirm}
          >
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : deactivating ? (
              <UserRoundX aria-hidden="true" />
            ) : (
              <UserRoundCheck aria-hidden="true" />
            )}
            {deactivating ? "Sí, desactivar" : "Sí, reactivar"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
