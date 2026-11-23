"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";

import { MemberFormDialog } from "@/components/members/member-form-dialog";
import { Button } from "@/components/ui/button";
import type { MemberFormMember } from "@/types/members";

export function MemberEditButton({ member }: { member: MemberFormMember }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil aria-hidden="true" />
        Editar datos
      </Button>
      <MemberFormDialog open={open} onOpenChange={setOpen} member={member} />
    </>
  );
}
