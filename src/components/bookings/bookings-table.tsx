"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarX2,
  LoaderCircle,
  MoreHorizontal,
  RotateCcw,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createColumnHelper,
  flexRender,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";

import { cancelBooking, setAttendance } from "@/actions/bookings";
import { BookingStatusBadge } from "@/components/bookings/booking-status-badge";
import { SessionStatusBadge } from "@/components/classes/session-status-badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatISODate, formatTimeValue, todayISO } from "@/lib/utils/date";
import type { BookingListItem } from "@/types/bookings";

type BookingsTableProps = {
  bookings: BookingListItem[];
};

const features = tableFeatures({});

const columnHelper = createColumnHelper<typeof features, BookingListItem>();

export function BookingsTable({ bookings }: BookingsTableProps) {
  const router = useRouter();
  const [cancelTarget, setCancelTarget] = useState<BookingListItem | null>(
    null,
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const today = todayISO();

  function changeAttendance(booking: BookingListItem, attended: boolean) {
    setPendingId(booking.id);

    startTransition(async () => {
      const result = await setAttendance({ id: booking.id, attended });

      if (!result.ok) {
        toast.error(result.message);
        setPendingId(null);
        return;
      }

      toast.success(
        attended ? "Asistencia registrada." : "Asistencia revertida.",
      );
      setPendingId(null);
      router.refresh();
    });
  }

  function confirmCancel() {
    if (!cancelTarget) {
      return;
    }

    const target = cancelTarget;

    setPendingId(target.id);

    startTransition(async () => {
      const result = await cancelBooking({ id: target.id });

      if (!result.ok) {
        toast.error(result.message);
        setPendingId(null);
        return;
      }

      toast.success(`Reserva de ${target.memberName} cancelada.`);
      setCancelTarget(null);
      setPendingId(null);
      router.refresh();
    });
  }

  const columns = columnHelper.columns([
    columnHelper.accessor("memberName", {
      header: "Miembro",
      cell: (info) => {
        const booking = info.row.original;

        return (
          <div className="min-w-0">
            <Link
              href={`/dashboard/members/${booking.memberId}`}
              className="block max-w-52 truncate font-medium hover:text-brand hover:underline"
            >
              {booking.memberName}
            </Link>
            <p className="font-mono text-xs text-muted-foreground">
              CI {booking.memberCi}
            </p>
          </div>
        );
      },
    }),
    columnHelper.accessor("className", {
      header: "Clase",
      cell: (info) => {
        const booking = info.row.original;

        return (
          <div className="min-w-0">
            <p className="max-w-44 truncate text-sm font-medium">
              {booking.className}
            </p>
            <p className="max-w-44 truncate text-xs text-muted-foreground">
              {booking.instructor}
            </p>
          </div>
        );
      },
    }),
    columnHelper.accessor("sessionDate", {
      header: "Fecha y hora",
      cell: (info) => {
        const booking = info.row.original;

        return (
          <div className="text-xs">
            <p className="whitespace-nowrap font-medium">
              {formatISODate(booking.sessionDate)}
            </p>
            <p className="tabular-nums text-muted-foreground">
              {formatTimeValue(booking.startTime)}
            </p>
          </div>
        );
      },
    }),
    columnHelper.accessor("sessionStatus", {
      header: "Sesión",
      cell: (info) => <SessionStatusBadge status={info.getValue()} />,
    }),
    columnHelper.accessor("status", {
      header: "Reserva",
      cell: (info) => <BookingStatusBadge status={info.getValue()} />,
    }),
    columnHelper.display({
      id: "actions",
      header: () => <span className="sr-only">Acciones</span>,
      cell: (info) => {
        const booking = info.row.original;
        const canCancel = booking.status === "confirmed";
        const canAttend =
          booking.status === "confirmed" &&
          booking.sessionStatus !== "cancelled" &&
          booking.sessionDate <= today;
        const canRevert =
          booking.status === "attended" && booking.sessionDate === today;
        const disabled = isPending || pendingId === booking.id;

        if (!canCancel && !canAttend && !canRevert) {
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
                  aria-label={`Acciones para la reserva de ${booking.memberName}`}
                  disabled={disabled}
                >
                  {disabled ? (
                    <LoaderCircle
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <MoreHorizontal aria-hidden="true" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {canAttend ? (
                  <DropdownMenuItem
                    disabled={disabled}
                    onSelect={() => changeAttendance(booking, true)}
                  >
                    <UserCheck aria-hidden="true" />
                    Marcar asistencia
                  </DropdownMenuItem>
                ) : null}

                {canRevert ? (
                  <DropdownMenuItem
                    disabled={disabled}
                    onSelect={() => changeAttendance(booking, false)}
                  >
                    <RotateCcw aria-hidden="true" />
                    Revertir asistencia
                  </DropdownMenuItem>
                ) : null}

                {canCancel ? (
                  <>
                    {canAttend || canRevert ? <DropdownMenuSeparator /> : null}
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={disabled}
                      onSelect={() => setCancelTarget(booking)}
                    >
                      <X aria-hidden="true" />
                      Cancelar reserva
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
    data: bookings,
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
        </Table>
      </div>

      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CalendarX2 className="size-4 text-danger" aria-hidden="true" />
              Cancelar reserva
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se cancelará la reserva de{" "}
              <span className="font-medium text-foreground">
                {cancelTarget?.memberName}
              </span>{" "}
              para{" "}
              <span className="font-medium text-foreground">
                {cancelTarget?.className}
              </span>{" "}
              del {formatISODate(cancelTarget?.sessionDate)} a las{" "}
              {formatTimeValue(cancelTarget?.startTime)}. El cupo quedará
              disponible para otro miembro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Volver</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={confirmCancel}
            >
              {isPending ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <X aria-hidden="true" />
              )}
              Sí, cancelar reserva
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
