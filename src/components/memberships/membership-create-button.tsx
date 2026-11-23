"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { MembershipFormDialog } from "@/components/memberships/membership-form-dialog";
import { Button } from "@/components/ui/button";

export function MembershipCreateButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Nuevo plan
      </Button>
      <MembershipFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
