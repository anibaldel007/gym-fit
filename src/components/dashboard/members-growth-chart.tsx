"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { MembersGrowthPoint } from "@/services/dashboard";

type MembersGrowthChartProps = {
  data: MembersGrowthPoint[];
};

export function MembersGrowthChart({ data }: MembersGrowthChartProps) {
  const hasData = data.some((point) => point.total > 0);

  if (!hasData) {
    return (
      <div className="grid h-64 place-items-center rounded-lg border border-dashed border-border bg-muted/20 px-6 text-center">
        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
          Aún no hay miembros registrados. La evolución aparecerá cuando
          registres el primer miembro.
        </p>
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="membersFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c55e" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#22c55e" stopOpacity={0.02} />
            </linearGradient>
          </defs>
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
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            width={44}
          />
          <Tooltip
            cursor={{ stroke: "#22c55e", strokeOpacity: 0.25 }}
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
            formatter={(value, name) => [
              String(value),
              name === "total" ? "Miembros totales" : "Nuevos",
            ]}
          />
          <Area
            type="monotone"
            dataKey="total"
            stroke="#22c55e"
            strokeWidth={2.5}
            fill="url(#membersFill)"
            name="total"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
