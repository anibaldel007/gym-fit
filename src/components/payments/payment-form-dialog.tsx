"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Controller,
  useForm,
  useWatch,
  type Resolver,
} from "react-hook-form";
import { Banknote, LoaderCircle, Search } from "lucide-react";
import { toast } from "sonner";

import {
  registerPayment,
  searchPaymentMembers,
  updatePendingPayment,
} from "@/actions/payments";
import { Badge } from "@/components/ui/badge";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { ActionFieldErrors } from "@/lib/actions/result";
import { formatISODate, todayISO } from "@/lib/utils/date";
import { formatCurrencyBs } from "@/lib/utils/format";
import {
  paymentCreateSchema,
  paymentUpdateSchema,
  type PaymentCreateInput,
} from "@/lib/validations/payment";
import type { BookableMember } from "@/types/bookings";
import {
  MEMBER_STATUS_LABELS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  type PaymentMethod,
  type PaymentStatus,
} from "@/types/domain";
import type {
  ActivePlanOption,
  PaymentListItem,
  PaymentMemberOption,
} from "@/types/payments";

const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

/** En edición solo se validan los campos editables de un pendiente. */
const editFormSchema = paymentUpdateSchema.omit({ id: true });

const PAYMENT_FIELDS = [
  "memberId",
  "membershipId",
  "amount",
  "concept",
  "paymentDate",
  "method",
  "status",
  "notes",
] as const;

type PaymentField = (typeof PAYMENT_FIELDS)[number];

function isPaymentField(value: string): value is PaymentField {
  return (PAYMENT_FIELDS as readonly string[]).includes(value);
}

type PaymentFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: ActivePlanOption[];
  /** Pago pendiente que se está editando; ausente en el alta. */
  payment?: PaymentListItem | null;
  /** Miembro preseleccionado al abrir el diálogo desde su perfil. */
  fixedMember?: PaymentMemberOption | null;
};

function toDefaults(
  payment: PaymentListItem | null | undefined,
  plans: ActivePlanOption[],
  fixedMember: PaymentMemberOption | null | undefined,
): PaymentCreateInput {
  if (payment) {
    return {
      memberId: payment.memberId,
      membershipId: payment.membershipId ?? "",
      amount: payment.amount,
      concept: payment.concept,
      paymentDate: payment.paymentDate,
      method: payment.method,
      status: payment.status,
      notes: payment.notes ?? "",
    };
  }

  const plan = plans[0];

  return {
    memberId: fixedMember?.id ?? "",
    membershipId: plan?.id ?? "",
    amount: plan?.price ?? 0,
    concept: plan ? `Membresía ${plan.name}` : "",
    paymentDate: todayISO(),
    method: "cash",
    status: "paid",
    notes: "",
  };
}

export function PaymentFormDialog({
  open,
  onOpenChange,
  plans,
  payment,
  fixedMember,
}: PaymentFormDialogProps) {
  const router = useRouter();
  const isEditing = Boolean(payment);
  const lockedMember: PaymentMemberOption | null = payment
    ? { id: payment.memberId, name: payment.memberName, ci: payment.memberCi }
    : (fixedMember ?? null);
  const hasLockedMember = Boolean(lockedMember);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookableMember[]>([]);
  const [resultsTerm, setResultsTerm] = useState<string | null>(null);
  const [selectedMember, setSelectedMember] = useState<BookableMember | null>(
    null,
  );
  const requestId = useRef(0);

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PaymentCreateInput>({
    resolver: zodResolver(
      isEditing ? editFormSchema : paymentCreateSchema,
    ) as unknown as Resolver<PaymentCreateInput>,
    defaultValues: toDefaults(payment, plans, fixedMember),
  });

  const status = useWatch({ control, name: "status" });

  useEffect(() => {
    if (!open) {
      return;
    }

    reset(toDefaults(payment, plans, fixedMember));
  }, [open, payment, plans, fixedMember, reset]);

  useEffect(() => {
    if (!open) {
      requestId.current += 1;
    }
  }, [open]);

  const term = query.trim();
  const isSearchable = term.length >= MIN_SEARCH_LENGTH;
  const searching = isSearchable && resultsTerm !== term;

  useEffect(() => {
    const request = ++requestId.current;

    if (!isSearchable || hasLockedMember) {
      return;
    }

    const timer = setTimeout(() => {
      void searchPaymentMembers({ query: term })
        .then((result) => {
          if (request !== requestId.current) {
            return;
          }

          if (!result.ok) {
            setResults([]);
            setResultsTerm(term);
            toast.error(result.message);
            return;
          }

          setResults(result.data);
          setResultsTerm(term);
        })
        .catch(() => {
          if (request !== requestId.current) {
            return;
          }

          setResults([]);
          setResultsTerm(term);
          toast.error("No se pudo buscar miembros. Inténtalo nuevamente.");
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [term, isSearchable, hasLockedMember]);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setQuery("");
      setResults([]);
      setResultsTerm(null);
      setSelectedMember(null);
    }

    onOpenChange(next);
  }

  function selectMember(member: BookableMember) {
    setSelectedMember(member);
    setValue("memberId", member.id, { shouldValidate: true });
    setQuery("");
    setResults([]);
    setResultsTerm(null);
  }

  function clearMember() {
    setSelectedMember(null);
    setValue("memberId", "", { shouldValidate: false });
  }

  function applyPlan(planId: string, onChange: (value: string) => void) {
    onChange(planId);
    const plan = plans.find((item) => item.id === planId);

    if (!plan) {
      return;
    }

    setValue("amount", plan.price, { shouldValidate: true });
    setValue("concept", `Membresía ${plan.name}`, { shouldValidate: true });
  }

  function applyFieldErrors(fieldErrors?: ActionFieldErrors) {
    if (!fieldErrors) {
      return;
    }

    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (isPaymentField(field) && messages?.[0]) {
        setError(field, { type: "server", message: messages[0] });
      }
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    if (payment) {
      const result = await updatePendingPayment({
        id: payment.id,
        amount: values.amount,
        concept: values.concept,
        paymentDate: values.paymentDate,
        method: values.method,
        notes: values.notes,
      });

      if (!result.ok) {
        applyFieldErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }

      toast.success("Pago pendiente actualizado.");
    } else {
      const result = await registerPayment(values);

      if (!result.ok) {
        applyFieldErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }

      toast.success(
        result.data.status === "paid"
          ? `Pago registrado. Comprobante #${result.data.receiptNumber}.`
          : "Pago pendiente registrado. Confírmalo para activar la membresía.",
      );
    }

    handleOpenChange(false);
    router.refresh();
  });

  const selected = selectedMember;
  const blocked = selected?.status === "inactive";
  const canSubmit = isEditing
    ? true
    : Boolean(lockedMember || selected) && plans.length > 0 && !blocked;
  const today = todayISO();

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="size-4 text-brand" aria-hidden="true" />
            {isEditing ? "Editar pago pendiente" : "Registrar pago"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Corrige los datos del cobro pendiente. El miembro y el plan no se pueden cambiar."
              : "Registra un cobro manual en bolivianos. Un pago pagado activa la membresía; uno pendiente queda a la espera de confirmación."}
          </DialogDescription>
        </DialogHeader>

        <form
          id="payment-form"
          onSubmit={onSubmit}
          className="space-y-4"
          noValidate
        >
          <input type="hidden" {...register("memberId")} />

          {lockedMember ? (
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
              <p className="truncate text-sm font-semibold">
                {lockedMember.name}
              </p>
              <p className="text-xs text-muted-foreground">
                CI {lockedMember.ci}
                {isEditing ? " · Miembro fijo del pago" : ""}
              </p>
              {isEditing ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Plan actual: {payment?.planName ?? "Sin plan"}
                </p>
              ) : null}
            </div>
          ) : selected ? (
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {selected.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    CI {selected.ci} · {MEMBER_STATUS_LABELS[selected.status]}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selected.membership
                      ? `${selected.membership.planName} · ${formatISODate(
                          selected.membership.startDate,
                        )} a ${formatISODate(selected.membership.endDate)}`
                      : "Sin membresía registrada"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearMember}
                >
                  Cambiar
                </Button>
              </div>

              {blocked ? (
                <p className="mt-2 rounded-md border border-danger/30 bg-danger/10 px-2 py-1.5 text-xs text-danger">
                  El miembro está inactivo. Reactívalo antes de registrar un
                  pago.
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="payment-member-search" className="text-xs">
                Miembro
              </Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="payment-member-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar miembro por nombre o CI"
                  className="pl-9"
                  autoComplete="off"
                />
              </div>

              {!isSearchable ? (
                <p className="text-xs text-muted-foreground">
                  Escribe al menos {MIN_SEARCH_LENGTH} caracteres para buscar
                  por nombre o CI.
                </p>
              ) : searching ? (
                <div className="space-y-1.5" aria-busy="true">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : results.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                  No se encontraron miembros con ese nombre o CI.
                </p>
              ) : (
                <ul className="max-h-48 space-y-1 overflow-y-auto pr-1">
                  {results.map((member) => (
                    <li key={member.id}>
                      <button
                        type="button"
                        onClick={() => selectMember(member)}
                        className="flex w-full items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-left transition-colors hover:bg-muted/50"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {member.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            CI {member.ci}
                            {member.status === "inactive"
                              ? ` · ${MEMBER_STATUS_LABELS.inactive}`
                              : ""}
                          </span>
                        </span>
                        {member.membership ? (
                          <Badge
                            variant="outline"
                            className="max-w-28 truncate text-[0.7rem]"
                          >
                            {member.membership.planName}
                          </Badge>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {errors.memberId ? (
                <p className="text-xs text-danger">{errors.memberId.message}</p>
              ) : null}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="payment-plan">Plan de membresía</Label>
              {isEditing ? (
                <div className="flex h-9 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm">
                  {payment?.planName ?? "Sin plan"}
                </div>
              ) : (
                <Controller
                  control={control}
                  name="membershipId"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(value) => applyPlan(value, field.onChange)}
                      disabled={plans.length === 0}
                    >
                      <SelectTrigger id="payment-plan" className="w-full">
                        <SelectValue placeholder="Selecciona un plan" />
                      </SelectTrigger>
                      <SelectContent>
                        {plans.map((plan) => (
                          <SelectItem key={plan.id} value={plan.id}>
                            {plan.name} · {formatCurrencyBs(plan.price)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
              {errors.membershipId ? (
                <p className="text-xs text-danger">
                  {errors.membershipId.message}
                </p>
              ) : null}
              {!isEditing && plans.length === 0 ? (
                <p className="rounded-md border border-warning/30 bg-warning/10 px-2 py-1.5 text-xs text-warning">
                  No hay planes activos. Activa un plan de membresía para
                  registrar pagos.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payment-amount">Monto (Bs)</Label>
              <Input
                id="payment-amount"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount)}
                {...register("amount", { valueAsNumber: true })}
              />
              {errors.amount ? (
                <p className="text-xs text-danger">{errors.amount.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="payment-concept">Concepto</Label>
              <Input
                id="payment-concept"
                placeholder="Mensualidad, inscripción, renovación…"
                aria-invalid={Boolean(errors.concept)}
                {...register("concept")}
              />
              {errors.concept ? (
                <p className="text-xs text-danger">{errors.concept.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payment-date">Fecha del pago</Label>
              <Input
                id="payment-date"
                type="date"
                max={today}
                aria-invalid={Boolean(errors.paymentDate)}
                {...register("paymentDate")}
              />
              {errors.paymentDate ? (
                <p className="text-xs text-danger">
                  {errors.paymentDate.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payment-method">Método</Label>
              <Controller
                control={control}
                name="method"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) =>
                      field.onChange(value as PaymentMethod)
                    }
                  >
                    <SelectTrigger id="payment-method" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((method) => (
                        <SelectItem key={method} value={method}>
                          {PAYMENT_METHOD_LABELS[method]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.method ? (
                <p className="text-xs text-danger">{errors.method.message}</p>
              ) : null}
            </div>

            {isEditing ? (
              <input type="hidden" {...register("status")} />
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="payment-status">Estado</Label>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(value) =>
                        field.onChange(value as PaymentStatus)
                      }
                    >
                      <SelectTrigger id="payment-status" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAYMENT_STATUSES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {PAYMENT_STATUS_LABELS[value]}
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
            )}

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="payment-notes">Notas (opcional)</Label>
              <Textarea
                id="payment-notes"
                rows={2}
                maxLength={500}
                placeholder="Referencia de la transferencia, observaciones…"
                aria-invalid={Boolean(errors.notes)}
                {...register("notes")}
              />
              {errors.notes ? (
                <p className="text-xs text-danger">{errors.notes.message}</p>
              ) : null}
            </div>
          </div>

          {!isEditing && status === "pending" ? (
            <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              Un pago pendiente no activa ni renueva la membresía hasta que se
              confirme.
            </p>
          ) : null}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isSubmitting}>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSubmitting || !canSubmit}>
              {isSubmitting ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <Banknote aria-hidden="true" />
              )}
              {isEditing ? "Guardar cambios" : "Registrar pago"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
