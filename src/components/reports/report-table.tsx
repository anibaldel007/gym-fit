import { cn } from "@/lib/utils";
import { formatReportCell } from "@/lib/reports/format";
import type { ReportTable as ReportTableData } from "@/types/reports";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ReportTableProps = {
  table: ReportTableData;
  timezone: string;
};

export function ReportTable({ table, timezone }: ReportTableProps) {
  const trimmed = table.total > table.rows.length;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              {table.columns.map((column) => (
                <TableHead
                  key={column.key}
                  className={cn(
                    "px-3 whitespace-nowrap",
                    column.align === "right" && "text-right",
                  )}
                >
                  {column.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row, index) => (
              <TableRow key={index}>
                {table.columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(
                      "px-3 py-2.5 text-xs",
                      column.align === "right" && "text-right tabular-nums",
                      column.format === "currency" && "whitespace-nowrap",
                    )}
                  >
                    {formatReportCell(
                      row[column.key],
                      column.format,
                      timezone,
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        {trimmed
          ? `Mostrando ${table.rows.length} de ${table.total} registros`
          : `${table.total} ${table.total === 1 ? "registro" : "registros"}`}
      </p>
    </div>
  );
}
