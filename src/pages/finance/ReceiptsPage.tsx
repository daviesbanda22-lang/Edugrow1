import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { formatZMW, formatPaymentMethod } from '@/lib/finance';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { Table, TableHeader, TableBody, TableRow, Th, Td } from '@/components/ui/Table';
import type { Receipt, Payment, Student, PaymentAllocation, StudentCharge } from '@/types';

interface ReceiptDetail extends Receipt {
  payment?: Payment & { student?: Student };
  allocations?: (PaymentAllocation & { student_charge?: StudentCharge })[];
}

export function ReceiptsPage() {
  const { currentSchool } = useAuth();
  const schoolId = currentSchool?.id;
  const [items, setItems] = useState<ReceiptDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<ReceiptDetail | null>(null);

  useEffect(() => { if (schoolId) load(); }, [schoolId]);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from('receipts')
      .select('*, payment:payments(*, student:students(id, first_name, last_name, admission_number))')
      .eq('school_id', schoolId!)
      .order('issued_date', { ascending: false });

    const items = (data ?? []) as ReceiptDetail[];
    if (items.length > 0) {
      const { data: allocations } = await supabase
        .from('payment_allocations')
        .select('*, student_charge:student_charges(*)')
        .eq('school_id', schoolId);
      const allocMap = new Map<string, (PaymentAllocation & { student_charge?: StudentCharge })[]>();
      (allocations ?? []).forEach((a) => {
        const list = allocMap.get(a.payment_id) ?? [];
        list.push(a);
        allocMap.set(a.payment_id, list);
      });
      items.forEach((x) => { x.allocations = allocMap.get(x.payment_id) ?? []; });
    }
    setItems(items);
    setLoading(false);
  }

  const filtered = items.filter((r) =>
    !search || r.payment?.student?.first_name?.toLowerCase().includes(search.toLowerCase()) ||
    r.payment?.student?.last_name?.toLowerCase().includes(search.toLowerCase()) ||
    r.receipt_number.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Receipts</h1>
      </div>

      <div className="mb-4 max-w-sm">
        <Input placeholder="Search student / receipt..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card>
        {loading ? <EmptyState title="Loading..." /> : filtered.length === 0 ? (
          <EmptyState title="No receipts found" description="Receipts are created automatically when payments are recorded." />
        ) : (
          <Table>
            <TableHeader><TableRow>
              <Th>Receipt #</Th><Th>Student</Th><Th>Payment Date</Th><Th>Amount</Th><Th>Method</Th><Th>Status</Th><Th></Th>
            </TableRow></TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id} onClick={() => setSelected(r)}>
                  <Td className="font-medium">{r.receipt_number}</Td>
                  <Td>{r.payment?.student?.first_name} {r.payment?.student?.last_name}</Td>
                  <Td>{r.payment?.payment_date}</Td>
                  <Td>{formatZMW(r.payment?.amount ?? 0)}</Td>
                  <Td>{r.payment ? formatPaymentMethod(r.payment.payment_method) : '--'}</Td>
                  <Td><Badge>{r.payment?.status ?? '--'}</Badge></Td>
                  <Td><span className="text-sm text-teal-600">View</span></Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {selected && (
        <Modal open={!!selected} onClose={() => setSelected(null)} title={`Receipt ${selected.receipt_number}`}>
          <div className="space-y-3">
            <div className="grid gap-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Student</span><span>{selected.payment?.student?.first_name} {selected.payment?.student?.last_name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="font-medium">{formatZMW(selected.payment?.amount ?? 0)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Method</span><span>{selected.payment ? formatPaymentMethod(selected.payment.payment_method) : '--'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Date</span><span>{selected.payment?.payment_date ?? selected.issued_date}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Status</span><Badge>{selected.payment?.status ?? '--'}</Badge></div>
            </div>
            {selected.allocations && selected.allocations.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Allocations</p>
                {selected.allocations.map((a) => (
                  <div key={a.id} className="flex justify-between border-t border-slate-100 py-2 text-sm">
                    <span>{a.student_charge?.fee_structure?.fee_type?.name ?? 'Charge'}</span>
                    <span className="font-medium">{formatZMW(a.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
