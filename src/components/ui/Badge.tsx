import React from 'react';
import clsx from 'clsx';

const colorMap = {
  success: 'bg-green-50 text-green-700 ring-green-600/20',
  warning: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  danger: 'bg-red-50 text-red-700 ring-red-600/20',
  info: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  default: 'bg-slate-50 text-slate-700 ring-slate-600/20',
};

interface BadgeProps {
  color?: keyof typeof colorMap;
  className?: string;
  children: React.ReactNode;
}

export function Badge({
  color = 'default',
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        colorMap[color],
        className,
      )}
    >
      {children}
    </span>
  );
}
