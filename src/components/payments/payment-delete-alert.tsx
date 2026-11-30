"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deletePendingPayment } from "@/actions/payments";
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
import { formatCurrencyBs } from "@/lib/utils/format";
import type { PaymentListItem } from "@/types/payments";

type PaymentDeleteAlertProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: PaymentListItem;
};

export function PaymentDeleteAlert({
  open,
  onOpenChange,
  payment,
}: PaymentDeleteAlertProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await deletePendingPayment({ id: payment.id });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(
        `Pago pendiente de ${payment.memberName} eliminado. La membresía pendiente también se eliminó.`,
      );
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Trash2 className="size-4 text-danger" aria-hidden="true" />
            Eliminar pago pendiente
          </AlertDialogTitle>
          <AlertDialogDescription>
            Se eliminará el pago pendiente de{" "}
            <span className="font-medium text-foreground">
              {payment.memberName}
            </span>{" "}
            por{" "}
            <span className="font-medium text-foreground">
              {formatCurrencyBs(payment.amount)}
            </span>{" "}
            (comprobante #{payment.receiptNumber}). También se eliminará la
            membresía pendiente asociada. Ninguna membresía activa se verá
            afectada. Esta acción no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Volver</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={confirm}
          >
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            Sí, eliminar pago
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
