"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  MoreHorizontal,
  Pencil,
  UserRoundCheck,
  UserRoundX,
} from "lucide-react";
import {
  createColumnHelper,
  createSortedRowModel,
  flexRender,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type SortingState,
} from "@tanstack/react-table";

import { MemberFormDialog } from "@/components/members/member-form-dialog";
import { MemberStatusAlert } from "@/components/members/member-status-alert";
import {
  MembershipBadge,
  MemberStatusBadge,
} from "@/components/members/member-status-badge";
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
import { formatISODate } from "@/lib/utils/date";
import type { MemberFormMember, MemberListItem } from "@/types/members";

type MembersTableProps = {
  members: MemberListItem[];
};

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<typeof features, MemberListItem>();

function toFormMember(member: MemberListItem): MemberFormMember {
  return {
    id: member.id,
    name: member.name,
    ci: member.ci,
    phone: member.phone,
    email: member.email,
    profileImage: member.profileImage,
    status: member.status,
  };
}

export function MembersTable({ members }: MembersTableProps) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [editing, setEditing] = useState<MemberFormMember | null>(null);
  const [statusTarget, setStatusTarget] = useState<MemberListItem | null>(null);

  const columns = useMemo(
    () =>
      columnHelper.columns([
      columnHelper.accessor("name", {
        header: "Miembro",
        cell: (info) => {
          const member = info.row.original;
          return (
            <div className="min-w-0">
              <Link
                href={`/dashboard/members/${member.id}`}
                className="block max-w-56 truncate font-medium hover:text-brand hover:underline"
              >
                {member.name}
              </Link>
              {member.email ? (
                <p className="max-w-56 truncate text-xs text-muted-foreground">
                  {member.email}
                </p>
              ) : null}
            </div>
          );
        },
      }),
      columnHelper.accessor("ci", {
        header: "CI",
        cell: (info) => (
          <span className="font-mono text-xs text-muted-foreground">
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor("phone", {
        header: "Teléfono",
        enableSorting: false,
        cell: (info) => (
          <span className="text-xs text-muted-foreground">
            {info.getValue() ?? "—"}
          </span>
        ),
      }),
      columnHelper.accessor((row) => row.membership?.planName ?? "", {
        id: "membership",
        header: "Membresía actual",
        enableSorting: false,
        cell: (info) => {
          const membership = info.row.original.membership;

          if (!membership) {
            return (
              <span className="text-xs text-muted-foreground">
                Sin membresía
              </span>
            );
          }

          return (
            <div className="min-w-0">
              <p className="max-w-44 truncate text-xs font-medium">
                {membership.planName}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <MembershipBadge
                  status={membership.status}
                  isCurrent={membership.isCurrent}
                />
                <span className="text-[0.7rem] whitespace-nowrap text-muted-foreground">
                  {formatISODate(membership.endDate)}
                </span>
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor("status", {
        header: "Estado",
        enableSorting: false,
        cell: (info) => <MemberStatusBadge status={info.getValue()} />,
      }),
      columnHelper.display({
        id: "actions",
        header: () => <span className="sr-only">Acciones</span>,
        cell: (info) => {
          const member = info.row.original;

          return (
            <div className="flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Acciones para ${member.name}`}
                  >
                    <MoreHorizontal aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem asChild>
                    <Link href={`/dashboard/members/${member.id}`}>
                      <Eye aria-hidden="true" />
                      Ver perfil
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setEditing(toFormMember(member))}
                  >
                    <Pencil aria-hidden="true" />
                    Editar datos
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant={member.status === "active" ? "destructive" : "default"}
                    onSelect={() => setStatusTarget(member)}
                  >
                    {member.status === "active" ? (
                      <>
                        <UserRoundX aria-hidden="true" />
                        Desactivar
                      </>
                    ) : (
                      <>
                        <UserRoundCheck aria-hidden="true" />
                        Reactivar
                      </>
                    )}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      }),
      ]),
    [],
  );

  const table = useTable({
    features,
    data: members,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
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
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground uppercase transition-colors hover:text-foreground"
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                        {header.column.getIsSorted() === "asc" ? (
                          <ArrowUp className="size-3" aria-hidden="true" />
                        ) : header.column.getIsSorted() === "desc" ? (
                          <ArrowDown className="size-3" aria-hidden="true" />
                        ) : (
                          <ArrowUpDown
                            className="size-3 opacity-40"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    ) : (
                      flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )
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

      <MemberFormDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
          }
        }}
        member={editing}
      />

      {statusTarget ? (
        <MemberStatusAlert
          open={statusTarget !== null}
          onOpenChange={(open) => {
            if (!open) {
              setStatusTarget(null);
            }
          }}
          member={{
            id: statusTarget.id,
            name: statusTarget.name,
            status: statusTarget.status,
          }}
        />
      ) : null}
    </>
  );
}
