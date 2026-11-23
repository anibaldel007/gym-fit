"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Layers, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { saveMembership } from "@/actions/memberships";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { membershipSchema } from "@/lib/validations/membership";
import type { MembershipPlan } from "@/types/memberships";

const MAX_BENEFITS = 20;
const MAX_BENEFIT_LENGTH = 120;

function parseBenefits(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const planFormSchema = membershipSchema.omit({ benefits: true }).extend({
  benefitsText: z
    .string()
    .refine(
      (value) => parseBenefits(value).length <= MAX_BENEFITS,
      `Puedes registrar hasta ${MAX_BENEFITS} beneficios por plan.`,
    )
    .refine(
      (value) =>
        parseBenefits(value).every(
          (benefit) => benefit.length <= MAX_BENEFIT_LENGTH,
        ),
      `Cada beneficio puede tener hasta ${MAX_BENEFIT_LENGTH} caracteres.`,
    ),
});

type PlanFormValues = z.infer<typeof planFormSchema>;

function toDefaults(plan?: MembershipPlan | null): PlanFormValues {
  return {
    name: plan?.name ?? "",
    price: plan?.price ?? 0,
    durationDays: plan?.durationDays ?? 30,
    isActive: plan?.isActive ?? true,
    benefitsText: (plan?.benefits ?? []).join("\n"),
  };
}

type MembershipFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan?: MembershipPlan | null;
};

export function MembershipFormDialog({
  open,
  onOpenChange,
  plan,
}: MembershipFormDialogProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: toDefaults(plan),
  });

  useEffect(() => {
    if (open) {
      reset(toDefaults(plan));
    }
  }, [open, plan, reset]);

  const isEditing = Boolean(plan);

  const onSubmit = handleSubmit(async (values) => {
    const result = await saveMembership({
      id: plan?.id,
      name: values.name,
      price: values.price,
      durationDays: values.durationDays,
      benefits: parseBenefits(values.benefitsText),
      isActive: values.isActive,
    });

    if (!result.ok) {
      if (result.fieldErrors?.name?.[0]) {
        setError("name", { type: "server", message: result.fieldErrors.name[0] });
      }

      if (result.fieldErrors?.price?.[0]) {
        setError("price", {
          type: "server",
          message: result.fieldErrors.price[0],
        });
      }

      if (result.fieldErrors?.durationDays?.[0]) {
        setError("durationDays", {
          type: "server",
          message: result.fieldErrors.durationDays[0],
        });
      }

      toast.error(result.message);
      return;
    }

    toast.success(
      isEditing ? "Plan de membresía actualizado." : "Plan de membresía creado.",
    );
    onOpenChange(false);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-4 text-brand" aria-hidden="true" />
            {isEditing ? "Editar plan" : "Nuevo plan de membresía"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Los cambios aplican a las nuevas asignaciones y renovaciones. El historial conserva el precio original."
              : "Define el precio en bolivianos y la duración real del plan. Los planes inactivos no se podrán asignar."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="plan-name">Nombre del plan</Label>
            <Input
              id="plan-name"
              placeholder="Mensual, Trimestral, Anual…"
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            {errors.name ? (
              <p className="text-xs text-danger">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="plan-price">Precio (Bs)</Label>
              <Input
                id="plan-price"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                aria-invalid={Boolean(errors.price)}
                {...register("price", { valueAsNumber: true })}
              />
              {errors.price ? (
                <p className="text-xs text-danger">{errors.price.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-days">Duración (días)</Label>
              <Input
                id="plan-days"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                aria-invalid={Boolean(errors.durationDays)}
                {...register("durationDays", { valueAsNumber: true })}
              />
              {errors.durationDays ? (
                <p className="text-xs text-danger">
                  {errors.durationDays.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="plan-benefits">Beneficios (uno por línea)</Label>
            <Textarea
              id="plan-benefits"
              rows={5}
              placeholder={"Acceso ilimitado al gimnasio\nUso de área de pesas\nAsesoría inicial"}
              aria-invalid={Boolean(errors.benefitsText)}
              {...register("benefitsText")}
            />
            {errors.benefitsText ? (
              <p className="text-xs text-danger">
                {errors.benefitsText.message}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Opcional. Hasta {MAX_BENEFITS} beneficios de{" "}
                {MAX_BENEFIT_LENGTH} caracteres cada uno.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <Checkbox
                  id="plan-active"
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
              )}
            />
            <div className="min-w-0">
              <Label htmlFor="plan-active" className="text-sm">
                Plan activo
              </Label>
              <p className="text-xs text-muted-foreground">
                Solo los planes activos pueden asignarse o renovarse.
              </p>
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
              {isEditing ? "Guardar cambios" : "Crear plan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
