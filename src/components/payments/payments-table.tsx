"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  MoreHorizontal,
  Pencil,
  StickyNote,
  Trash2,
} from "lucide-react";
import {
  createColumnHelper,
  flexRender,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";

import { PaymentConfirmAlert } from "@/components/payments/payment-confirm-alert";
import { PaymentDeleteAlert } from "@/components/payments/payment-delete-alert";
import { PaymentFormDialog } from "@/components/payments/payment-form-dialog";
import { PaymentNotesDialog } from "@/components/payments/payment-notes-dialog";
import { PaymentStatusBadge } from "@/components/payments/payment-status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrencyBs } from "@/lib/utils/format";
import { formatISODate } from "@/lib/utils/date";
import { PAYMENT_METHOD_LABELS } from "@/types/domain";
import type { ActivePlanOption, PaymentListItem } from "@/types/payments";

type PaymentsTableProps = {
  payments: PaymentListItem[];
  plans: ActivePlanOption[];
  /** Suma de los pagos confirmados que cumplen el filtro aplicado. */
  paidTotal: number;
  /** Notas y eliminación de pagos están reservadas al administrador. */
  canManage: boolean;
};

const features = tableFeatures({});

const columnHelper = createColumnHelper<typeof features, PaymentListItem>();

export function PaymentsTable({
  payments,
  plans,
  paidTotal,
  canManage,
}: PaymentsTableProps) {
  const [confirmTarget, setConfirmTarget] = useState<PaymentListItem | null>(
    null,
  );
  const [editTarget, setEditTarget] = useState<PaymentListItem | null>(null);
  const [notesTarget, setNotesTarget] = useState<PaymentListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PaymentListItem | null>(
    null,
  );

  const columns = columnHelper.columns([
    columnHelper.accessor("memberName", {
      header: "Miembro",
      cell: (info) => {
        const payment = info.row.original;

        return (
          <div className="min-w-0">
            <Link
              href={`/dashboard/members/${payment.memberId}`}
              className="block max-w-52 truncate font-medium hover:text-brand hover:underline"
            >
              {payment.memberName}
            </Link>
            <p className="font-mono text-xs text-muted-foreground">
              CI {payment.memberCi}
            </p>
          </div>
        );
      },
    }),
    columnHelper.accessor("concept", {
      header: "Concepto",
      cell: (info) => {
        const payment = info.row.original;

        return (
          <div className="min-w-0">
            <p className="max-w-56 truncate text-sm font-medium">
              {payment.concept}
            </p>
            {payment.planName ? (
              <p className="max-w-56 truncate text-xs text-muted-foreground">
                {payment.planName}
              </p>
            ) : null}
            {payment.startDate && payment.endDate ? (
              <p className="text-[0.7rem] whitespace-nowrap text-muted-foreground">
                {formatISODate(payment.startDate)} –{" "}
                {formatISODate(payment.endDate)}
                {payment.status === "pending" ? " (estimado)" : ""}
              </p>
            ) : null}
          </div>
        );
      },
    }),
    columnHelper.accessor("amount", {
      header: "Monto",
      cell: (info) => (
        <span className="font-semibold tabular-nums">
          {formatCurrencyBs(info.getValue())}
        </span>
      ),
    }),
    columnHelper.accessor("paymentDate", {
      header: "Fecha",
      cell: (info) => {
        const payment = info.row.original;

        return (
          <div className="text-xs">
            <p className="whitespace-nowrap font-medium">
              {formatISODate(payment.paymentDate)}
            </p>
            <p className="tabular-nums text-muted-foreground">
              Comprobante #{payment.receiptNumber}
            </p>
          </div>
        );
      },
    }),
    columnHelper.accessor("method", {
      header: "Método",
      cell: (info) => (
        <span className="text-xs">{PAYMENT_METHOD_LABELS[info.getValue()]}</span>
      ),
    }),
    columnHelper.accessor("status", {
      header: "Estado",
      cell: (info) => <PaymentStatusBadge status={info.getValue()} />,
    }),
    columnHelper.accessor("registeredByName", {
      header: "Registrado por",
      cell: (info) => {
        const name = info.getValue();

        return (
          <span className="block max-w-40 truncate text-xs text-muted-foreground">
            {name ?? "—"}
          </span>
        );
      },
    }),
    columnHelper.display({
      id: "actions",
      header: () => <span className="sr-only">Acciones</span>,
      cell: (info) => {
        const payment = info.row.original;
        const isPending = payment.status === "pending";
        const canConfirm = isPending;
        const canEdit = isPending;
        const canEditNotes = canManage && !isPending;
        const canDelete = canManage && isPending;

        if (!canConfirm && !canEdit && !canEditNotes && !canDelete) {
          return (
            <span className="block text-right text-xs text-muted-foreground">
              —
            </span>
          );
        }

        return (
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Acciones del pago de ${payment.memberName}`}
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {canConfirm ? (
                  <DropdownMenuItem
                    onSelect={() => setConfirmTarget(payment)}
                  >
                    <BadgeCheck aria-hidden="true" />
                    Confirmar pago
                  </DropdownMenuItem>
                ) : null}

                {canEdit ? (
                  <DropdownMenuItem onSelect={() => setEditTarget(payment)}>
                    <Pencil aria-hidden="true" />
                    Editar pendiente
                  </DropdownMenuItem>
                ) : null}

                {canEditNotes ? (
                  <DropdownMenuItem onSelect={() => setNotesTarget(payment)}>
                    <StickyNote aria-hidden="true" />
                    Editar notas
                  </DropdownMenuItem>
                ) : null}

                {canDelete ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setDeleteTarget(payment)}
                    >
                      <Trash2 aria-hidden="true" />
                      Eliminar pendiente
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    }),
  ]);

  const table = useTable({
    features,
    data: payments,
    columns,
  });

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="bg-muted/40">
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id} className="px-3">
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id} className="px-3 py-2.5">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableCell
                colSpan={columns.length}
                className="px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Total cobrado del filtro (solo pagos confirmados)
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrencyBs(paidTotal)}
                  </span>
                </div>
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      {confirmTarget ? (
        <PaymentConfirmAlert
          open
          onOpenChange={(open) => {
            if (!open) {
              setConfirmTarget(null);
            }
          }}
          payment={confirmTarget}
        />
      ) : null}

      {notesTarget ? (
        <PaymentNotesDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setNotesTarget(null);
            }
          }}
          payment={notesTarget}
        />
      ) : null}

      {deleteTarget ? (
        <PaymentDeleteAlert
          open
          onOpenChange={(open) => {
            if (!open) {
              setDeleteTarget(null);
            }
          }}
          payment={deleteTarget}
        />
      ) : null}

      <PaymentFormDialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setEditTarget(null);
          }
        }}
        plans={plans}
        payment={editTarget}
      />
    </>
  );
}
