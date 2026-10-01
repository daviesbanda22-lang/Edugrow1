import { format } from 'date-fns';
import { Badge } from '@/components/ui';
import type { LucideIcon } from 'lucide-react';

/* Shared announcement list used by all school-level dashboards */
export function AnnouncementList({
  items,
}: {
  items: { id: string; title: string; priority: string; published_at: string | null; created_at: string }[];
}) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-400">No announcements yet.</p>;
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((a) => (
        <li key={a.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-800">{a.title}</p>
            <p className="text-xs text-slate-400">
              {format(new Date(a.published_at ?? a.created_at), 'dd MMM yyyy')}
            </p>
          </div>
          <Badge color={a.priority === 'urgent' ? 'danger' : a.priority === 'high' ? 'warning' : 'info'}>
            {a.priority}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/* Reusable quick-action button tile */
export function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:shadow-md"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50">
        <Icon className="h-5 w-5 text-teal-600" />
      </div>
      <span className="text-xs font-medium text-slate-700">{label}</span>
    </button>
  );
}
