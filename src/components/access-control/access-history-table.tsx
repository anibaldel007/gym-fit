"use client";

import Link from "next/link";
import {
  createColumnHelper,
  flexRender,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";

import { AccessDecisionBadge } from "@/components/access-control/access-decision-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatInstantDate, formatInstantTime } from "@/lib/utils/date";
import type { AccessHistoryItem } from "@/types/access";
import {
  ACCESS_METHOD_LABELS,
  ACCESS_REASON_LABELS,
} from "@/types/domain";

type AccessHistoryTableProps = {
  entries: AccessHistoryItem[];
  /** Zona horaria del gimnasio para mostrar la fecha y la hora del intento. */
  timezone: string;
};

const features = tableFeatures({});

const columnHelper = createColumnHelper<typeof features, AccessHistoryItem>();

export function AccessHistoryTable({
  entries,
  timezone,
}: AccessHistoryTableProps) {
  const columns = columnHelper.columns([
    columnHelper.accessor("memberName", {
      header: "Miembro",
      cell: (info) => {
        const entry = info.row.original;

        if (!entry.memberId || !entry.memberName) {
          return (
            <span className="text-xs text-muted-foreground">Sin miembro</span>
          );
        }

        return (
          <div className="min-w-0">
            <Link
              href={`/dashboard/members/${entry.memberId}`}
              className="block max-w-52 truncate font-medium hover:text-brand hover:underline"
            >
              {entry.memberName}
            </Link>
            {entry.memberCiMasked ? (
              <p className="font-mono text-xs text-muted-foreground">
                CI {entry.memberCiMasked}
              </p>
            ) : null}
          </div>
        );
      },
    }),
    columnHelper.accessor("checkedAt", {
      header: "Fecha",
      cell: (info) => (
        <span className="whitespace-nowrap text-xs font-medium">
          {formatInstantDate(info.getValue(), timezone)}
        </span>
      ),
    }),
    columnHelper.accessor("checkedAt", {
      id: "checkedTime",
      header: "Hora",
      cell: (info) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
          {formatInstantTime(info.getValue(), timezone)}
        </span>
      ),
    }),
    columnHelper.accessor("decision", {
      header: "Resultado",
      cell: (info) => <AccessDecisionBadge decision={info.getValue()} />,
    }),
    columnHelper.accessor("reason", {
      header: "Motivo",
      cell: (info) => {
        const reason = info.getValue();

        return (
          <span className="text-xs">
            {reason === "allowed"
              ? "Membresía vigente"
              : ACCESS_REASON_LABELS[reason]}
          </span>
        );
      },
    }),
    columnHelper.accessor("method", {
      header: "Método",
      cell: (info) => (
        <span className="text-xs text-muted-foreground">
          {ACCESS_METHOD_LABELS[info.getValue()]}
        </span>
      ),
    }),
    columnHelper.accessor("userName", {
      header: "Usuario",
      cell: (info) => (
        <span className="text-xs text-muted-foreground">
          {info.getValue() ?? "—"}
        </span>
      ),
    }),
  ]);

  const table = useTable({
    features,
    data: entries,
    columns,
  });

  return (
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
  );
}
