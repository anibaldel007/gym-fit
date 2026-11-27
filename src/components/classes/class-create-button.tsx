"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { ClassFormDialog } from "@/components/classes/class-form-dialog";
import { Button } from "@/components/ui/button";

export function ClassCreateButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Nueva clase
      </Button>
      <ClassFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
