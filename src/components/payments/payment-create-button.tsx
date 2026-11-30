"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { PaymentFormDialog } from "@/components/payments/payment-form-dialog";
import { Button } from "@/components/ui/button";
import type {
  ActivePlanOption,
  PaymentMemberOption,
} from "@/types/payments";

type PaymentCreateButtonProps = {
  plans: ActivePlanOption[];
  /** Miembro preseleccionado cuando el alta parte de su perfil. */
  member?: PaymentMemberOption | null;
};

export function PaymentCreateButton({
  plans,
  member,
}: PaymentCreateButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Registrar pago
      </Button>

      <PaymentFormDialog
        open={open}
        onOpenChange={setOpen}
        plans={plans}
        fixedMember={member}
      />
    </>
  );
}
