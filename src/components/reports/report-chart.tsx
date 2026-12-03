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

import {
  formatReportBucket,
  formatReportValue,
} from "@/lib/reports/format";
import type { ReportSeriesPoint, ReportSlice } from "@/types/reports";

type ReportChartProps = {
  series?: ReportSeriesPoint[];
  distribution?: ReportSlice[];
  format?: "currency" | "integer";
};

const TOOLTIP_STYLE = {
  borderRadius: 10,
  border: "1px solid var(--border)",
  backgroundColor: "var(--popover)",
  color: "var(--popover-foreground)",
  fontSize: 12,
  boxShadow: "0 8px 24px -12px rgba(15,15,15,0.25)",
};

const CURSOR = { fill: "rgba(34,197,94,0.08)" };

export function ReportChart({
  series,
  distribution,
  format = "integer",
}: ReportChartProps) {
  if (series && series.length > 0) {
    const data = series.map((point) => ({
      label: formatReportBucket(point.bucket),
      value: point.value,
    }));
    const hasData = data.some((point) => point.value > 0);

    if (!hasData) {
      return null;
    }

    return (
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="var(--border)"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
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
              cursor={CURSOR}
              contentStyle={TOOLTIP_STYLE}
              itemStyle={{ color: "var(--popover-foreground)" }}
              labelStyle={{ color: "var(--muted-foreground)" }}
              formatter={(value) => [
                formatReportValue(Number(value), format),
                format === "currency" ? "Monto" : "Cantidad",
              ]}
            />
            <Bar
              dataKey="value"
              fill="#22c55e"
              radius={[6, 6, 0, 0]}
              maxBarSize={38}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (distribution && distribution.length > 0) {
    const data = distribution.map((slice) => ({
      label: slice.label,
      value: slice.value,
    }));
    const hasData = data.some((point) => point.value > 0);

    if (!hasData) {
      return null;
    }

    return (
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="var(--border)"
              horizontal={false}
            />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={130}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <Tooltip
              cursor={CURSOR}
              contentStyle={TOOLTIP_STYLE}
              itemStyle={{ color: "var(--popover-foreground)" }}
              labelStyle={{ color: "var(--muted-foreground)" }}
              formatter={(value) => [
                formatReportValue(Number(value), format),
                format === "currency" ? "Monto" : "Cantidad",
              ]}
            />
            <Bar
              dataKey="value"
              fill="#22c55e"
              radius={[0, 6, 6, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return null;
}
