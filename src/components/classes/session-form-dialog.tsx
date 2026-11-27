"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { CalendarPlus, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { saveSession } from "@/actions/classes";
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
import { todayISO, formatTimeValue } from "@/lib/utils/date";
import { classSessionSchema } from "@/lib/validations/class";
import type { ClassOption, ClassSessionSummary } from "@/types/classes";

type SessionFormValues = z.infer<typeof classSessionSchema>;

function toDefaults(
  session: ClassSessionSummary | null | undefined,
  classes: ClassOption[],
): SessionFormValues {
  return {
    id: session?.id,
    classId: session?.classId ?? classes[0]?.id ?? "",
    sessionDate: session?.sessionDate ?? todayISO(),
    startTime: formatTimeValue(session?.startTime) || "18:00",
    capacity: session?.capacity ?? 20,
  };
}

type SessionFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: ClassOption[];
  session?: ClassSessionSummary | null;
};

export function SessionFormDialog({
  open,
  onOpenChange,
  classes,
  session,
}: SessionFormDialogProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(classSessionSchema),
    defaultValues: toDefaults(session, classes),
  });

  useEffect(() => {
    if (open) {
      reset(toDefaults(session, classes));
    }
  }, [open, session, classes, reset]);

  const isEditing = Boolean(session);

  const onSubmit = handleSubmit(async (values) => {
    const result = await saveSession(values);

    if (!result.ok) {
      for (const field of [
        "classId",
        "sessionDate",
        "startTime",
        "capacity",
      ] as const) {
        const message = result.fieldErrors?.[field]?.[0];
        if (message) {
          setError(field, { type: "server", message });
        }
      }

      toast.error(result.message);
      return;
    }

    toast.success(isEditing ? "Sesión actualizada." : "Sesión programada.");
    onOpenChange(false);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarPlus className="size-4 text-brand" aria-hidden="true" />
            {isEditing ? "Editar sesión" : "Programar sesión"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Solo las sesiones programadas se pueden editar. El cupo no puede quedar por debajo de las reservas registradas."
              : "Elige la clase, la fecha, la hora y el cupo. La sesión debe quedar dentro del horario de apertura del gimnasio."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="session-class">Clase</Label>
            <Controller
              control={control}
              name="classId"
              render={({ field }) => (
                <Select
                  value={field.value || undefined}
                  onValueChange={field.onChange}
                  disabled={classes.length === 0}
                >
                  <SelectTrigger
                    id="session-class"
                    className="w-full"
                    aria-invalid={Boolean(errors.classId)}
                  >
                    <SelectValue placeholder="Selecciona una clase activa" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((gymClass) => (
                      <SelectItem key={gymClass.id} value={gymClass.id}>
                        {gymClass.name} · {gymClass.instructor}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.classId ? (
              <p className="text-xs text-danger">{errors.classId.message}</p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="session-date">Fecha</Label>
              <Input
                id="session-date"
                type="date"
                aria-invalid={Boolean(errors.sessionDate)}
                {...register("sessionDate")}
              />
              {errors.sessionDate ? (
                <p className="text-xs text-danger">
                  {errors.sessionDate.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="session-time">Hora de inicio</Label>
              <Input
                id="session-time"
                type="time"
                aria-invalid={Boolean(errors.startTime)}
                {...register("startTime")}
              />
              {errors.startTime ? (
                <p className="text-xs text-danger">{errors.startTime.message}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-capacity">Cupo</Label>
            <Input
              id="session-capacity"
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              step={1}
              aria-invalid={Boolean(errors.capacity)}
              {...register("capacity", { valueAsNumber: true })}
            />
            {errors.capacity ? (
              <p className="text-xs text-danger">{errors.capacity.message}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Cantidad máxima de reservas para esta sesión.
              </p>
            )}
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isSubmitting}>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              type="submit"
              disabled={isSubmitting || classes.length === 0}
            >
              {isSubmitting ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : null}
              {isEditing ? "Guardar cambios" : "Programar sesión"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
