"use client";

import { useState } from "react";
import { UserRoundPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MemberFormDialog } from "@/components/members/member-form-dialog";

export function MemberCreateButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserRoundPlus aria-hidden="true" />
        Nuevo miembro
      </Button>
      <MemberFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
