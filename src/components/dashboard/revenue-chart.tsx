"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCurrencyBs } from "@/lib/utils/format";
import type { RevenuePoint } from "@/services/dashboard";

type RevenueChartProps = {
  data: RevenuePoint[];
};

export function RevenueChart({ data }: RevenueChartProps) {
  const hasData = data.some((point) => point.ingresos > 0);

  if (!hasData) {
    return (
      <div className="grid h-64 place-items-center rounded-lg border border-dashed border-border bg-muted/20 px-6 text-center">
        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
          Todavía no hay pagos confirmados. Los ingresos se calcularán solo con
          pagos en estado <span className="font-medium">pagado</span>.
        </p>
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--border)"
            vertical={false}
          />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            dy={6}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            width={52}
          />
          <Tooltip
            cursor={{ fill: "rgba(34,197,94,0.08)" }}
            contentStyle={{
              borderRadius: 10,
              border: "1px solid var(--border)",
              backgroundColor: "var(--popover)",
              color: "var(--popover-foreground)",
              fontSize: 12,
              boxShadow: "0 8px 24px -12px rgba(15,15,15,0.25)",
            }}
            itemStyle={{ color: "var(--popover-foreground)" }}
            labelStyle={{ color: "var(--muted-foreground)" }}
            formatter={(value) => [formatCurrencyBs(Number(value)), "Ingresos"]}
          />
          <Bar
            dataKey="ingresos"
            fill="#22c55e"
            radius={[6, 6, 0, 0]}
            maxBarSize={38}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
