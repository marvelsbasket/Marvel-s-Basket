'use client';

import React from 'react';
import { formatINR } from '@/lib/utils/currency';

interface TrendPoint {
  date: string;
  orders: number;
  netSales: number;
  grossSales?: number;
}

export function SalesTrendChart({ data }: { data: TrendPoint[] }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-card border border-dashed border-border bg-surface-subtle text-sm text-ink-muted">
        No sales data recorded for the selected period.
      </div>
    );
  }

  const maxSales = Math.max(...data.map((d) => d.netSales), 1);
  const width = 640;
  const height = 210;
  const padX = 32;
  const padY = 20;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;
  const barWidth = Math.max(12, Math.min(36, Math.floor(chartW / data.length) - 8));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full min-w-[360px]"
        role="img"
        aria-label="Sales trend chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padY + chartH * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="#E5E7EB"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          );
        })}
        {data.map((point, idx) => {
          const step = chartW / data.length;
          const x = padX + idx * step + (step - barWidth) / 2;
          const barH = Math.max(3, (point.netSales / maxSales) * chartH);
          const y = padY + chartH - barH;
          const shortDate = point.date.slice(5);
          return (
            <g key={point.date}>
              <title>{`${point.date}: ${formatINR(point.netSales)} (${point.orders} orders)`}</title>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={6}
                fill="#15803D"
                className="transition-opacity hover:opacity-85"
              />
              {data.length <= 15 || idx % Math.ceil(data.length / 10) === 0 ? (
                <text
                  x={x + barWidth / 2}
                  y={height - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#6B7280"
                >
                  {shortDate}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
