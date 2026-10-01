import { useEffect, useState } from 'react';
import { DollarSign } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { formatZMW, PAYMENT_STATUS_COLOR } from '@/lib/finance';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, Th, Td } from '@/components/ui/Table';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { Student, StudentCharge, Payment } from '@/types';

export function ParentFeesPage() {
  const { profile, currentSchool } = useAuth();
  const schoolId = currentSchool?.id;
  const [loading, setLoading] = useState(true);
  const [children, setChildren] = useState<Student[]>([]);
  const [charges, setCharges] = useState<StudentCharge[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  useEffect(() => {
    async function load() {
      if (!schoolId || !profile) return;
      setLoading(true);
      const { data: parent } = await supabase
        .from('parents')
        .select('id')
        .eq('school_id', schoolId)
        .eq('user_id', profile.id)
        .eq('status', 'active')
        .maybeSingle();
      if (!parent) { setLoading(false); return; }

      const { data: links } = await supabase
        .from('student_parents')
        .select('student:students(*)')
        .eq('parent_id', parent.id);

      const kids = (links ?? []).map((l: any) => l.student as Student).filter(Boolean);
      const kidIds = kids.map((k) => k.id);

      let chargesList: StudentCharge[] = [];
      let paymentsList: Payment[] = [];
      if (kidIds.length > 0) {
        const [c, p] = await Promise.all([
          supabase.from('student_charges').select('*, fee_structure:fee_structures(*, fee_type:fee_types(name))').in('student_id', kidIds),
          supabase.from('payments').select('*').in('student_id', kidIds).order('payment_date', { ascending: false }),
        ]);
        chargesList = (c.data ?? []) as StudentCharge[];
        paymentsList = (p.data ?? []) as Payment[];
      }

      setChildren(kids);
      setCharges(chargesList);
      setPayments(paymentsList);
      setLoading(false);
    }
    load();
  }, [schoolId, profile?.id]);

  if (loading) return <LoadingSpinner className="py-24" />;

  if (children.length === 0) {
    return <EmptyState icon={DollarSign} title="No Linked Children" description="You are not linked to any students. Contact your school administrator." />;
  }

  const totals = {
    charges: charges.reduce((s, r) => s + Number(r.amount), 0),
    paid: charges.reduce((s, r) => s + (Number(r.amount) - Number(r.balance ?? 0)), 0),
    outstanding: charges.reduce((s, r) => s + Number(r.balance ?? 0), 0),
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900">Fees & Payments</h1>
        <p className="text-sm text-slate-500">View your linked children's financial information</p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card padding="sm">
          <p className="text-sm text-slate-500">Total Charges</p>
          <p className="text-2xl font-bold text-slate-900">{formatZMW(totals.charges)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-sm text-slate-500">Paid</p>
          <p className="text-2xl font-bold text-emerald-600">{formatZMW(totals.paid)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-sm text-slate-500">Outstanding</p>
          <p className="text-2xl font-bold text-red-600">{formatZMW(totals.outstanding)}</p>
        </Card>
      </div>

      <Card title="Charges">
        {charges.length === 0 ? (
          <EmptyState title="No charges" description="Your child's charges will appear here when created." />
        ) : (
          <Table>
            <TableHeader><TableRow><Th>Student</Th><Th>Fee</Th><Th>Amount</Th><Th>Balance</Th><Th>Status</Th></TableRow></TableHeader>
            <TableBody>
              {charges.map((sc) => {
                const child = children.find((c) => c.id === sc.student_id);
                return (
                  <TableRow key={sc.id}>
                    <Td>{child?.first_name} {child?.last_name}</Td>
                    <Td>{sc.fee_structure?.fee_type?.name ?? '?'}</Td>
                    <Td>{formatZMW(sc.amount)}</Td>
                    <Td>{formatZMW(sc.balance)}</Td>
                    <Td><Badge>{sc.status}</Badge></Td>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card title="Payments" className="mt-6">
        {payments.length === 0 ? (
          <EmptyState title="No payments" description="Payments made toward your child's fees will appear here." />
        ) : (
          <Table>
            <TableHeader><TableRow><Th>Student</Th><Th>Date</Th><Th>Amount</Th><Th>Method</Th><Th>Status</Th></TableRow></TableHeader>
            <TableBody>
              {payments.map((p) => {
                const child = children.find((c) => c.id === p.student_id);
                return (
                  <TableRow key={p.id}>
                    <Td>{child?.first_name} {child?.last_name}</Td>
                    <Td>{p.payment_date}</Td>
                    <Td>{formatZMW(p.amount)}</Td>
                    <Td>{p.payment_method}</Td>
                    <Td><Badge color={PAYMENT_STATUS_COLOR[p.status]}>{p.status}</Badge></Td>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
