import { useEffect, useState } from 'react';
import {
  Card,
  Badge,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  Th,
  Td,
  TableEmpty,
  LoadingSpinner,
  EmptyState,
} from '@/components/ui';
import { supabase } from '@/lib/supabase';
import type { SubscriptionPlan, SchoolSubscription } from '@/types';
import { format } from 'date-fns';
import {
  CreditCard,
  Users,
  GraduationCap,
  CheckCircle2,
  Crown,
  CalendarDays,
} from 'lucide-react';
import toast from 'react-hot-toast';

/* ---------- helpers ---------- */

const subStatusBadge = (status: string) => {
  const map: Record<string, { color: 'info' | 'success' | 'warning' | 'danger' | 'default'; label: string }> = {
    trial: { color: 'info', label: 'Trial' },
    active: { color: 'success', label: 'Active' },
    expired: { color: 'warning', label: 'Expired' },
    cancelled: { color: 'danger', label: 'Cancelled' },
  };
  const cfg = map[status] ?? { color: 'default' as const, label: status };
  return <Badge color={cfg.color}>{cfg.label}</Badge>;
};

const formatMoney = (amount: number) =>
  new Intl.NumberFormat('en-ZM', { style: 'currency', currency: 'ZMW' }).format(amount);

const fmtDate = (d: string | null) =>
  d ? format(new Date(d), 'dd MMM yyyy') : '—';

/* ---------- component ---------- */

export default function AdminSubscriptionsPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subs, setSubs] = useState<SchoolSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAll();
  }, []);

  async function fetchAll() {
    setLoading(true);
    setError(null);

    const [plansRes, subsRes] = await Promise.all([
      supabase
        .from('subscription_plans')
        .select('*')
        .order('price_monthly', { ascending: true }),
      supabase
        .from('school_subscriptions')
        .select('*, school:schools(id, name, slug), plan:subscription_plans(id, name)')
        .order('start_date', { ascending: false }),
    ]);

    if (plansRes.error || subsRes.error) {
      const msg = plansRes.error?.message || subsRes.error?.message || 'Unknown error';
      setError(msg);
      toast.error('Failed to load subscription data');
    } else {
      setPlans(plansRes.data ?? []);
      setSubs(subsRes.data ?? []);
    }
    setLoading(false);
  }

  if (loading) return <LoadingSpinner size="lg" />;

  if (error) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Failed to load subscriptions"
        description={error}
        actionLabel="Retry"
        onAction={fetchAll}
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Subscriptions</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage plans and view school subscription status
        </p>
      </div>

      {/* ========== Plans section ========== */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Crown className="h-5 w-5 text-teal-600" />
          Subscription Plans
        </h2>

        {plans.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="No plans defined"
            description="Create subscription plans to get started."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <Card key={plan.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-slate-900">{plan.name}</h3>
                    <Badge color={plan.is_active ? 'success' : 'default'}>
                      {plan.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  {plan.description && (
                    <p className="mt-1 text-sm text-slate-500">{plan.description}</p>
                  )}

                  {/* Pricing */}
                  <div className="mt-4 flex items-end gap-4">
                    <div>
                      <span className="text-2xl font-bold text-teal-600">
                        {formatMoney(plan.price_monthly)}
                      </span>
                      <span className="text-sm text-slate-400"> /mo</span>
                    </div>
                    <div className="text-sm text-slate-500">
                      {formatMoney(plan.price_yearly)}<span className="text-slate-400"> /yr</span>
                    </div>
                  </div>

                  {/* Limits */}
                  <div className="mt-4 flex gap-4 text-sm text-slate-600">
                    <span className="flex items-center gap-1">
                      <GraduationCap className="h-4 w-4 text-teal-600" />
                      {plan.max_students ?? '∞'} students
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-4 w-4 text-teal-600" />
                      {plan.max_teachers ?? '∞'} teachers
                    </span>
                  </div>
                </div>

                {/* Features */}
                {plan.features.length > 0 && (
                  <ul className="mt-4 space-y-1 border-t border-slate-100 pt-3">
                    {plan.features.map((f, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-sm text-slate-600"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* ========== School Subscriptions section ========== */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <CalendarDays className="h-5 w-5 text-teal-600" />
          School Subscriptions
          <span className="ml-auto text-sm font-normal text-slate-400">
            {subs.length} total
          </span>
        </h2>

        {/* Desktop table */}
        <Card padding="none" className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <Th>School</Th>
                <Th>Plan</Th>
                <Th>Status</Th>
                <Th>Start Date</Th>
                <Th>End Date</Th>
                <Th>Trial Ends</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subs.length === 0 ? (
                <TableEmpty colSpan={6} message="No school subscriptions yet." />
              ) : (
                subs.map((sub) => (
                  <TableRow key={sub.id}>
                    <Td>
                      <div className="font-medium text-slate-900">
                        {sub.school?.name ?? sub.school_id}
                      </div>
                      <div className="text-xs text-slate-400">
                        {sub.school?.slug ?? ''}
                      </div>
                    </Td>
                    <Td className="text-sm text-slate-700">
                      {sub.plan?.name ?? sub.plan_id}
                    </Td>
                    <Td>{subStatusBadge(sub.status)}</Td>
                    <Td className="text-sm text-slate-500">{fmtDate(sub.start_date)}</Td>
                    <Td className="text-sm text-slate-500">{fmtDate(sub.end_date)}</Td>
                    <Td className="text-sm text-slate-500">
                      {fmtDate(sub.trial_ends_at)}
                    </Td>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>

        {/* Mobile cards */}
        <div className="space-y-3 md:hidden">
          {subs.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No subscriptions"
              description="Schools will appear here once they subscribe to a plan."
            />
          ) : (
            subs.map((sub) => (
              <Card key={sub.id}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {sub.school?.name ?? sub.school_id}
                    </p>
                    <p className="text-xs text-slate-400">
                      {sub.plan?.name ?? sub.plan_id}
                    </p>
                  </div>
                  {subStatusBadge(sub.status)}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>
                    <span className="text-slate-400">Start: </span>
                    {fmtDate(sub.start_date)}
                  </span>
                  <span>
                    <span className="text-slate-400">End: </span>
                    {fmtDate(sub.end_date)}
                  </span>
                  {sub.trial_ends_at && (
                    <span className="col-span-2">
                      <span className="text-slate-400">Trial ends: </span>
                      {fmtDate(sub.trial_ends_at)}
                    </span>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
