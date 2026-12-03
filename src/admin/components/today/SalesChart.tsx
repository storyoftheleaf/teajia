import React from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { fmtRecordDollars } from '../../../utils/formatNumber';

export interface WeeklyRevenue { week: string; revenue: number; order_count: number }

/**
 * Fulfilled sales by invoice week, one gold line. Its own file so the chart
 * library loads only when the owner opens "The business at a glance".
 */
export default function SalesChart({ weeks }: { weeks: WeeklyRevenue[] }) {
  return (
    <div className="mt-5 h-40 min-w-0" aria-label="Fulfilled sales by invoice week">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={weeks} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
          <XAxis dataKey="week" stroke="var(--tea-text-dim)" fontSize={10} tickLine={false} axisLine={false} />
          <YAxis width={48} stroke="var(--tea-text-dim)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `$${v}`} />
          <Tooltip contentStyle={{ background: 'var(--tea-surface)', borderColor: 'var(--tea-border)', color: 'var(--tea-text)' }} formatter={(v: number) => [fmtRecordDollars(v), 'Sales']} />
          <Line dataKey="revenue" stroke="var(--tea-gold)" strokeWidth={1.5} dot={weeks.length === 1} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
