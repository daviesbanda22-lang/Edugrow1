import React from 'react';
import clsx from 'clsx';

/* ── Root ─────────────────────────────────────────── */
interface TableProps {
  className?: string;
  children: React.ReactNode;
}

export function Table({ className, children }: TableProps) {
  return (
    <div className={clsx('w-full overflow-x-auto', className)}>
      <p className="mb-2 text-xs text-slate-400 sm:hidden">
        ← Scroll horizontally to see more →
      </p>
      <table className="w-full min-w-[600px] text-sm">{children}</table>
    </div>
  );
}

/* ── Header ───────────────────────────────────────── */
interface TableHeaderProps {
  children: React.ReactNode;
}

export function TableHeader({ children }: TableHeaderProps) {
  return (
    <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wider text-slate-500">
      {children}
    </thead>
  );
}

/* ── Body ─────────────────────────────────────────── */
interface TableBodyProps {
  children: React.ReactNode;
}

export function TableBody({ children }: TableBodyProps) {
  return <tbody className="divide-y divide-slate-100">{children}</tbody>;
}

/* ── Row ──────────────────────────────────────────── */
interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  children: React.ReactNode;
}

export function TableRow({ className, children, ...props }: TableRowProps) {
  return (
    <tr className={clsx('hover:bg-slate-50 transition-colors', className)} {...props}>
      {children}
    </tr>
  );
}

/* ── Cell shortcuts ───────────────────────────────── */
interface CellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  children?: React.ReactNode;
}

export function Th({ className, children, ...props }: CellProps) {
  return (
    <th className={clsx('px-4 py-3', className)} {...props}>
      {children}
    </th>
  );
}

export function Td({ className, children, ...props }: CellProps) {
  return (
    <td className={clsx('px-4 py-3 text-slate-700', className)} {...props}>
      {children}
    </td>
  );
}

/* ── Empty state row ──────────────────────────────── */
interface TableEmptyProps {
  colSpan: number;
  message?: string;
}

export function TableEmpty({ colSpan, message = 'No data available.' }: TableEmptyProps) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center text-sm text-slate-400">
        {message}
      </td>
    </tr>
  );
}
