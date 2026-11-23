"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, UserRoundPlus } from "lucide-react";
import { toast } from "sonner";

import { saveMember } from "@/actions/members";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  memberSchema,
  type MemberInput,
} from "@/lib/validations/member";
import {
  MEMBER_STATUSES,
  MEMBER_STATUS_LABELS,
  type MemberStatus,
} from "@/types/domain";
import type { MemberFormMember } from "@/types/members";

type MemberFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member?: MemberFormMember | null;
};

const MEMBER_FIELDS = [
  "name",
  "ci",
  "phone",
  "email",
  "profileImage",
  "status",
] as const;

type MemberField = (typeof MEMBER_FIELDS)[number];

function isMemberField(value: string): value is MemberField {
  return (MEMBER_FIELDS as readonly string[]).includes(value);
}

function toDefaults(member?: MemberFormMember | null): MemberInput {
  return {
    name: member?.name ?? "",
    ci: member?.ci ?? "",
    phone: member?.phone ?? "",
    email: member?.email ?? "",
    profileImage: member?.profileImage ?? "",
    status: member?.status ?? "active",
  };
}

export function MemberFormDialog({
  open,
  onOpenChange,
  member,
}: MemberFormDialogProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MemberInput>({
    resolver: zodResolver(memberSchema),
    defaultValues: toDefaults(member),
  });

  useEffect(() => {
    if (open) {
      reset(toDefaults(member));
    }
  }, [open, member, reset]);

  const isEditing = Boolean(member);

  const onSubmit = handleSubmit(async (values) => {
    const result = await saveMember({ ...values, id: member?.id });

    if (!result.ok) {
      if (result.fieldErrors) {
        for (const [field, messages] of Object.entries(result.fieldErrors)) {
          if (isMemberField(field) && messages?.[0]) {
            setError(field, { type: "server", message: messages[0] });
          }
        }
      }

      toast.error(result.message);
      return;
    }

    toast.success(
      isEditing ? "Miembro actualizado correctamente." : "Miembro registrado.",
    );
    onOpenChange(false);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserRoundPlus className="size-4 text-brand" aria-hidden="true" />
            {isEditing ? "Editar miembro" : "Registrar miembro"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Actualiza los datos de contacto del miembro. La CI debe seguir siendo única."
              : "La CI es obligatoria y única. Se guarda como texto para conservar los ceros iniciales."}
          </DialogDescription>
        </DialogHeader>

        <form id="member-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="member-name">Nombre completo</Label>
              <Input
                id="member-name"
                autoComplete="name"
                placeholder="Nombre y apellidos"
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name ? (
                <p className="text-xs text-danger">{errors.name.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-ci">CI</Label>
              <Input
                id="member-ci"
                inputMode="numeric"
                placeholder="12345678"
                aria-invalid={Boolean(errors.ci)}
                {...register("ci")}
              />
              {errors.ci ? (
                <p className="text-xs text-danger">{errors.ci.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-status">Estado</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) =>
                      field.onChange(value as MemberStatus)
                    }
                  >
                    <SelectTrigger id="member-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MEMBER_STATUSES.map((value) => (
                        <SelectItem key={value} value={value}>
                          {MEMBER_STATUS_LABELS[value]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.status ? (
                <p className="text-xs text-danger">{errors.status.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-phone">Teléfono</Label>
              <Input
                id="member-phone"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+591 70000000"
                aria-invalid={Boolean(errors.phone)}
                {...register("phone")}
              />
              {errors.phone ? (
                <p className="text-xs text-danger">{errors.phone.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="member-email">Correo electrónico</Label>
              <Input
                id="member-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="miembro@correo.com"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              {errors.email ? (
                <p className="text-xs text-danger">{errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="member-photo">
                Foto (URL opcional)
              </Label>
              <Input
                id="member-photo"
                inputMode="url"
                placeholder="https://…"
                aria-invalid={Boolean(errors.profileImage)}
                {...register("profileImage")}
              />
              {errors.profileImage ? (
                <p className="text-xs text-danger">
                  {errors.profileImage.message}
                </p>
              ) : null}
            </div>
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isSubmitting}>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : null}
              {isEditing ? "Guardar cambios" : "Registrar miembro"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
