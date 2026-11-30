"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import { confirmPayment } from "@/actions/payments";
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
import { formatISODate } from "@/lib/utils/date";
import { formatCurrencyBs } from "@/lib/utils/format";
import { PAYMENT_METHOD_LABELS } from "@/types/domain";
import type { PaymentListItem } from "@/types/payments";

type PaymentConfirmAlertProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: PaymentListItem;
};

export function PaymentConfirmAlert({
  open,
  onOpenChange,
  payment,
}: PaymentConfirmAlertProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await confirmPayment({ id: payment.id });

      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      toast.success(
        `Pago confirmado. Membresía activa del ${formatISODate(
          result.data.startDate,
        )} al ${formatISODate(result.data.endDate)}.`,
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
            <BadgeCheck className="size-4 text-brand" aria-hidden="true" />
            Confirmar pago
          </AlertDialogTitle>
          <AlertDialogDescription>
            Al confirmar, el pago pasará a Pagado y su membresía quedará
            activa. Si el miembro todavía tiene una membresía vigente, el nuevo
            período comenzará al día siguiente de su vencimiento para no perder
            días ya pagados.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-border bg-muted/30 px-3 py-3 text-sm">
          <dt className="text-muted-foreground">Miembro</dt>
          <dd className="min-w-0 text-right font-medium">
            <span className="block truncate">{payment.memberName}</span>
            <span className="block font-mono text-xs font-normal text-muted-foreground">
              CI {payment.memberCi}
            </span>
          </dd>

          <dt className="text-muted-foreground">Concepto</dt>
          <dd className="min-w-0 truncate text-right font-medium">
            {payment.concept}
          </dd>

          {payment.planName ? (
            <>
              <dt className="text-muted-foreground">Plan</dt>
              <dd className="min-w-0 truncate text-right font-medium">
                {payment.planName}
              </dd>
            </>
          ) : null}

          <dt className="text-muted-foreground">Monto</dt>
          <dd className="text-right font-semibold tabular-nums">
            {formatCurrencyBs(payment.amount)}
          </dd>

          <dt className="text-muted-foreground">Fecha</dt>
          <dd className="text-right font-medium">
            {formatISODate(payment.paymentDate)}
          </dd>

          {payment.startDate && payment.endDate ? (
            <>
              <dt className="text-muted-foreground">Período estimado</dt>
              <dd className="text-right font-medium">
                {formatISODate(payment.startDate)} –{" "}
                {formatISODate(payment.endDate)}
              </dd>
            </>
          ) : null}

          <dt className="text-muted-foreground">Método</dt>
          <dd className="text-right font-medium">
            {PAYMENT_METHOD_LABELS[payment.method]}
          </dd>

          <dt className="text-muted-foreground">Comprobante</dt>
          <dd className="text-right font-medium tabular-nums">
            #{payment.receiptNumber}
          </dd>
        </dl>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Volver</AlertDialogCancel>
          <Button type="button" disabled={isPending} onClick={confirm}>
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <BadgeCheck aria-hidden="true" />
            )}
            Sí, confirmar pago
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
