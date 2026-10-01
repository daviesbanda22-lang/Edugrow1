import React from 'react';
import clsx from 'clsx';

const paddings = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

interface CardProps {
  title?: string;
  subtitle?: string;
  padding?: keyof typeof paddings;
  className?: string;
  children: React.ReactNode;
}

export function Card({
  title,
  subtitle,
  padding = 'md',
  className,
  children,
}: CardProps) {
  return (
    <div
      className={clsx(
        'rounded-xl border border-slate-200 bg-white shadow-sm',
        paddings[padding],
        className,
      )}
    >
      {(title || subtitle) && (
        <div className={clsx('mb-4', padding === 'none' && 'px-6 pt-6')}>
          {title && (
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          )}
          {subtitle && (
            <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
