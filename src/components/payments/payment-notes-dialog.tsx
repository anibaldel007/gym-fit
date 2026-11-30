"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, StickyNote } from "lucide-react";
import { toast } from "sonner";

import { savePaidPaymentNotes } from "@/actions/payments";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrencyBs } from "@/lib/utils/format";
import type { PaymentListItem } from "@/types/payments";

const MAX_NOTES_LENGTH = 500;

type PaymentNotesDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: PaymentListItem;
};

export function PaymentNotesDialog({
  open,
  onOpenChange,
  payment,
}: PaymentNotesDialogProps) {
  const router = useRouter();
  const [notes, setNotes] = useState(payment.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      setError(null);
      const result = await savePaidPaymentNotes({ id: payment.id, notes });

      if (!result.ok) {
        setError(result.message);
        toast.error(result.message);
        return;
      }

      toast.success("Notas del pago actualizadas.");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <StickyNote className="size-4 text-brand" aria-hidden="true" />
            Notas del pago
          </DialogTitle>
          <DialogDescription>
            Pago confirmado de{" "}
            <span className="font-medium text-foreground">
              {payment.memberName}
            </span>{" "}
            por {formatCurrencyBs(payment.amount)} (comprobante #
            {payment.receiptNumber}). Las notas aparecen en el comprobante
            impreso.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="payment-notes-edit">Notas</Label>
          <Textarea
            id="payment-notes-edit"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={4}
            maxLength={MAX_NOTES_LENGTH}
            placeholder="Referencia de la transferencia, observaciones del cobro…"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "payment-notes-error" : undefined}
            disabled={isPending}
          />
          <div className="flex items-start justify-between gap-3">
            {error ? (
              <p id="payment-notes-error" className="text-xs text-danger">
                {error}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Solo un administrador puede modificar las notas de un pago
                confirmado.
              </p>
            )}
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {notes.length}/{MAX_NOTES_LENGTH}
            </span>
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isPending}>
              Cancelar
            </Button>
          </DialogClose>
          <Button type="button" disabled={isPending} onClick={save}>
            {isPending ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <StickyNote aria-hidden="true" />
            )}
            Guardar notas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
