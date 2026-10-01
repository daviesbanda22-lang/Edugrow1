import React from 'react';
import { TrendingUp, TrendingDown, type LucideIcon } from 'lucide-react';
import clsx from 'clsx';

interface StatsCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  change?: number;         // e.g. 12.5 for +12.5 %
  changeLabel?: string;    // e.g. "vs last month"
  className?: string;
}

export function StatsCard({
  icon: Icon,
  label,
  value,
  change,
  changeLabel,
  className,
}: StatsCardProps) {
  const isPositive = change !== undefined && change >= 0;

  return (
    <div
      className={clsx(
        'rounded-xl border border-slate-200 bg-white p-5 shadow-sm',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-50">
          <Icon className="h-5 w-5 text-teal-600" />
        </div>
        <p className="text-sm font-medium text-slate-500">{label}</p>
      </div>

      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>

      {change !== undefined && (
        <div className="mt-2 flex items-center gap-1 text-xs font-medium">
          {isPositive ? (
            <TrendingUp className="h-3.5 w-3.5 text-green-600" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5 text-red-600" />
          )}
          <span className={isPositive ? 'text-green-600' : 'text-red-600'}>
            {isPositive ? '+' : ''}
            {change}%
          </span>
          {changeLabel && (
            <span className="text-slate-400">{changeLabel}</span>
          )}
        </div>
      )}
    </div>
  );
}
