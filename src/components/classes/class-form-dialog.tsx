"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Dumbbell, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { saveClass } from "@/actions/classes";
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
import { gymClassSchema } from "@/lib/validations/class";
import type { ClassCatalogItem } from "@/types/classes";

type ClassFormValues = z.infer<typeof gymClassSchema>;

function toDefaults(gymClass?: ClassCatalogItem | null): ClassFormValues {
  return {
    name: gymClass?.name ?? "",
    instructor: gymClass?.instructor ?? "",
    durationMinutes: gymClass?.durationMinutes ?? 60,
    isActive: gymClass?.isActive ?? true,
  };
}

type ClassFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gymClass?: ClassCatalogItem | null;
};

export function ClassFormDialog({
  open,
  onOpenChange,
  gymClass,
}: ClassFormDialogProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ClassFormValues>({
    resolver: zodResolver(gymClassSchema),
    defaultValues: toDefaults(gymClass),
  });

  useEffect(() => {
    if (open) {
      reset(toDefaults(gymClass));
    }
  }, [open, gymClass, reset]);

  const isEditing = Boolean(gymClass);

  const onSubmit = handleSubmit(async (values) => {
    const result = await saveClass({ id: gymClass?.id, ...values });

    if (!result.ok) {
      for (const field of ["name", "instructor", "durationMinutes"] as const) {
        const message = result.fieldErrors?.[field]?.[0];
        if (message) {
          setError(field, { type: "server", message });
        }
      }

      toast.error(result.message);
      return;
    }

    toast.success(isEditing ? "Clase actualizada." : "Clase creada.");
    onOpenChange(false);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Dumbbell className="size-4 text-brand" aria-hidden="true" />
            {isEditing ? "Editar clase" : "Nueva clase"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Los cambios aplican a las próximas sesiones. Las sesiones ya programadas conservan su fecha y cupo."
              : "Registra el nombre, el instructor y la duración. Después podrás programar sesiones en el calendario."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="class-name">Nombre de la clase</Label>
            <Input
              id="class-name"
              placeholder="Spinning, Funcional, Yoga…"
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            {errors.name ? (
              <p className="text-xs text-danger">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="class-instructor">Instructor</Label>
            <Input
              id="class-instructor"
              placeholder="Nombre del instructor"
              aria-invalid={Boolean(errors.instructor)}
              {...register("instructor")}
            />
            {errors.instructor ? (
              <p className="text-xs text-danger">{errors.instructor.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="class-duration">Duración (minutos)</Label>
            <Input
              id="class-duration"
              type="number"
              inputMode="numeric"
              min={5}
              max={300}
              step={5}
              aria-invalid={Boolean(errors.durationMinutes)}
              {...register("durationMinutes", { valueAsNumber: true })}
            />
            {errors.durationMinutes ? (
              <p className="text-xs text-danger">
                {errors.durationMinutes.message}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Se usa para validar que la sesión termine dentro del horario del
                gimnasio.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <Checkbox
                  id="class-active"
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
              )}
            />
            <div className="min-w-0">
              <Label htmlFor="class-active" className="text-sm">
                Clase activa
              </Label>
              <p className="text-xs text-muted-foreground">
                Solo las clases activas permiten programar sesiones y reservar.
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
              {isEditing ? "Guardar cambios" : "Crear clase"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
