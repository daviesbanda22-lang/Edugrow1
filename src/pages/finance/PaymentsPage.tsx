import { useEffect, useState } from 'react';
import { Plus, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import { formatZMW, formatPaymentMethod, PAYMENT_STATUS_COLOR } from '@/lib/finance';
import { PAYMENT_METHODS } from '@/lib/constants';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Table, TableHeader, TableBody, TableRow, Th, Td } from '@/components/ui/Table';
import type { Payment, Student, StudentCharge, PaymentAllocation, Receipt } from '@/types';

interface PaymentDetail extends Payment {
  student?: Student;
  allocations?: (PaymentAllocation & { student_charge?: StudentCharge })[];
  receipt?: Receipt;
}

export function PaymentsPage() {
  const { currentSchool, currentRole } = useAuth();
  const schoolId = currentSchool?.id;
  const [payments, setPayments] = useState<PaymentDetail[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [charges, setCharges] = useState<StudentCharge[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterStudent, setFilterStudent] = useState('');
  const [filterMethod, setFilterMethod] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [recordModal, setRecordModal] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<PaymentDetail | null>(null);
  const [canceling, setCanceling] = useState<Payment | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  const [formStudent, setFormStudent] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formMethod, setFormMethod] = useState('cash');
  const [formRef, setFormRef] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [allocationDrafts, setAllocationDrafts] = useState<{ chargeId: string; amount: string }[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (schoolId) load(); }, [schoolId]);

  async function load() {
    setLoading(true);
    const [p, s, a, c] = await Promise.all([
      supabase.from('payments').select('*, student:students(id, first_name, last_name, admission_number)').eq('school_id', schoolId!).order('payment_date', { ascending: false }),
      supabase.from('students').select('id, first_name, last_name, admission_number').eq('school_id', schoolId!).in('status', ['active']),
      schoolId ? supabase.from('payment_allocations').select('*, student_charge:student_charges(*), student:students(id, first_name, last_name)').eq('school_id', schoolId) : { data: null },
      supabase
        .from('student_charges')
        .select('*, fee_structure:fee_structures(*, fee_type:fee_types(id, name))')
        .eq('school_id', schoolId!)
        .in('status', ['pending', 'partial'])
        .gt('balance', 0)
        .order('created_at', { ascending: true }),
    ]);
    if (c.error) toast.error(`Could not load outstanding charges: ${c.error.message}`);
    const rawPayments = (p.data ?? []) as PaymentDetail[];
    const allocations = (a.data ?? []) as (Omit<PaymentAllocation, 'student_charge' | 'student'> & { student_charge?: StudentCharge; student?: Student })[];

    const { data: receipts } = await supabase.from('receipts').select('*').eq('school_id', schoolId);
    const recMap = new Map((receipts ?? [] as Receipt[]).map((r) => [r.payment_id, r]));

    setPayments(rawPayments.map((pay) => ({
      ...pay,
      allocations: allocations.filter((al) => al.payment_id === pay.id),
      receipt: recMap.get(pay.id) ?? undefined,
    })));
    setStudents((s.data ?? []) as Student[]);
    setCharges((c.data ?? []) as StudentCharge[]);
    setLoading(false);
  }

  async function createPayment() {
    if (!formStudent) { toast.error('Select a student'); return; }
    const amount = parseFloat(formAmount);
    if (isNaN(amount) || amount <= 0) { toast.error('Enter a valid amount'); return; }
    if (outstandingCharges.length === 0) { toast.error('This student has no outstanding charges to allocate against'); return; }
    const allocations = allocationDrafts.filter((d) => parseFloat(d.amount) > 0);
    if (allocations.length === 0) { toast.error('Add at least one allocation'); return; }
    const seen = new Set<string>();
    for (const d of allocations) {
      const charge = outstandingCharges.find((ch) => ch.id === d.chargeId);
      if (!charge) { toast.error('Each allocation must reference an outstanding charge for this student'); return; }
      if (seen.has(charge.id)) { toast.error('A charge can only be allocated once per payment'); return; }
      seen.add(charge.id);
      if (parseFloat(d.amount) - Number(charge.balance) > 0.001) {
        toast.error(`Allocation exceeds the ${formatZMW(charge.balance)} balance on ${charge.fee_structure?.fee_type?.name ?? 'charge'}`);
        return;
      }
    }
    const totalAlloc = allocations.reduce((s, d) => s + parseFloat(d.amount), 0);
    if (Math.abs(totalAlloc - amount) > 0.001) {
      toast.error(`Allocation total (${formatZMW(totalAlloc)}) must equal payment amount (${formatZMW(amount)})`);
      return;
    }

    setSaving(true);
    const { data: rpcData, error: rpcError } = await supabase.rpc('record_payment', {
      p_school_id: schoolId!,
      p_student_id: formStudent,
      p_amount: amount,
      p_method: formMethod,
      p_payment_date: formDate,
      p_reference_number: formRef || null,
      p_notes: formNotes || null,
      p_confirmed: true,
      p_allocations: allocations.map((a) => ({
        charge_id: a.chargeId,
        amount: parseFloat(a.amount),
      })),
    });

    if (rpcError) {
      toast.error(`Payment failed: ${rpcError.message}`);
      setSaving(false);
      return;
    }

    await createAuditLog({
      schoolId,
      action: 'payment.created',
      entityType: 'payment',
      entityId: rpcData?.payment_id,
      metadata: { student: formStudent, amount, method: formMethod, receipt: rpcData?.receipt_number },
    });
    toast.success('Payment recorded');
    setSaving(false);
    setRecordModal(false);
    resetForm();
    load();
  }

  async function cancelPayment() {
    if (!canceling) return;
    setCancelLoading(true);
    await supabase.from('payments').update({ status: 'cancelled' }).eq('id', canceling.id);
    await createAuditLog({
      schoolId,
      action: 'payment.cancelled',
      entityType: 'payment',
      entityId: canceling.id,
      metadata: { amount: canceling.amount, student: canceling.student_id },
    });
    toast.success('Payment cancelled');
    setCancelLoading(false);
    setCanceling(null);
    load();
  }

  function addAllocationDraft() {
    setAllocationDrafts([...allocationDrafts, { chargeId: '', amount: '' }]);
  }

  function updateDraft(i: number, field: 'chargeId' | 'amount', value: string) {
    const next = [...allocationDrafts];
    next[i][field] = value;
    setAllocationDrafts(next);
  }

  function removeDraft(i: number) {
    setAllocationDrafts(allocationDrafts.filter((_, idx) => idx !== i));
  }

  function resetForm() {
    setFormStudent('');
    setFormAmount('');
    setFormRef('');
    setFormNotes('');
    setAllocationDrafts([]);
  }

  function openPaymentDetail(p: PaymentDetail) {
    setSelectedPayment(p);
  }

  const outstandingCharges = formStudent
    ? charges.filter((c) => c.student_id === formStudent && c.balance > 0)
    : [];

  const filtered = payments.filter((pay) => {
    if (filterStudent && pay.student_id !== filterStudent) return false;
    if (filterMethod && pay.payment_method !== filterMethod) return false;
    if (filterStatus && pay.status !== filterStatus) return false;
    if (dateFrom && pay.payment_date < dateFrom) return false;
    if (dateTo && pay.payment_date > dateTo) return false;
    return true;
  });

  const totalAllocated = allocationDrafts.reduce((s, d) => s + parseFloat(d.amount || '0'), 0);
  const pAmount = parseFloat(formAmount || '0');
  const remaining = pAmount - totalAllocated;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Payments</h1>
        {currentRole === 'school_admin' && (
          <Button size="sm" onClick={() => setRecordModal(true)}>
            <Plus className="h-4 w-4" /> Record Payment
          </Button>
        )}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-5">
        <Select placeholder="Student" value={filterStudent} onChange={(e) => setFilterStudent(e.target.value)} options={[{ value: '', label: 'All students' }, ...students.map((s) => ({ value: s.id, label: `${s.first_name} ${s.last_name}` }))]} />
        <Select placeholder="Method" value={filterMethod} onChange={(e) => setFilterMethod(e.target.value)} options={[{ value: '', label: 'All methods' }, ...PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))]} />
        <Select placeholder="Status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} options={[{ value: '', label: 'All statuses' }, ...['pending', 'confirmed', 'cancelled'].map((s) => ({ value: s, label: s }))]} />
        <Input placeholder="From date" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <Input placeholder="To date" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
      </div>

      <Card>
        {loading ? <EmptyState title="Loading..." /> : filtered.length === 0 ? (
          <EmptyState title="No payments found" description="Record payments using the Record Payment button." />
        ) : (
          <Table>
            <TableHeader><TableRow>
              <Th>Date</Th><Th>Student</Th><Th>Amount</Th><Th>Method</Th><Th>Reference</Th><Th>Status</Th><Th></Th>
            </TableRow></TableHeader>
            <TableBody>
              {filtered.map((pay) => (
                <TableRow key={pay.id} onClick={() => openPaymentDetail(pay)}>
                  <Td>{pay.payment_date}</Td>
                  <Td>{pay.student?.first_name} {pay.student?.last_name}</Td>
                  <Td className="font-medium">{formatZMW(pay.amount)}</Td>
                  <Td>{formatPaymentMethod(pay.payment_method)}</Td>
                  <Td>{pay.reference_number ?? '--'}</Td>
                  <Td><Badge color={PAYMENT_STATUS_COLOR[pay.status]}>{pay.status}</Badge></Td>
                  <Td>
                    {currentRole === 'school_admin' && pay.status === 'confirmed' && (
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setCanceling(pay); }}>
                        <XCircle className="h-4 w-4" />
                      </Button>
                    )}
                  </Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={recordModal} onClose={() => setRecordModal(false)} title="Record Payment">
        <div className="space-y-4">
          <Select label="Student" value={formStudent} onChange={(e) => { setFormStudent(e.target.value); setAllocationDrafts([]); }} options={students.map((s) => ({ value: s.id, label: `${s.first_name} ${s.last_name} (${s.admission_number})` }))} placeholder="Select student" />
          <div className="mb-2 text-sm text-slate-500">
            {outstandingCharges.length} outstanding charge(s)
          </div>
          <Input label="Payment Amount (ZMW)" type="number" step="0.01" value={formAmount} onChange={(e) => setFormAmount(e.target.value)} />
          <Select label="Payment Method" value={formMethod} onChange={(e) => setFormMethod(e.target.value)} options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} />
          <Input label="Reference (optional)" value={formRef} onChange={(e) => setFormRef(e.target.value)} />
          <Input label="Date" type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
          <Input label="Notes (optional)" value={formNotes} onChange={(e) => setFormNotes(e.target.value)} />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-slate-700">Allocations</p>
              <Button variant="ghost" size="sm" onClick={addAllocationDraft} disabled={outstandingCharges.length === 0}>Add allocation</Button>
            </div>
            {allocationDrafts.map((d, i) => (
              <div key={i} className="mb-2 flex gap-2">
                <Select
                  value={d.chargeId}
                  placeholder="Select charge"
                  onChange={(e) => updateDraft(i, 'chargeId', e.target.value)}
                  options={outstandingCharges.map((c) => ({ value: c.id, label: `${c.fee_structure?.fee_type?.name ?? 'Charge'} - ${formatZMW(c.balance)} balance` }))}
                />
                <Input type="number" step="0.01" value={d.amount} onChange={(e) => updateDraft(i, 'amount', e.target.value)} placeholder="Amount" />
                <Button variant="ghost" size="sm" onClick={() => removeDraft(i)}>X</Button>
              </div>
            ))}
            <div className="mt-2 text-sm text-slate-600">
              Payment: {formatZMW(pAmount)} / Allocated: {formatZMW(totalAllocated)} / Remaining: {formatZMW(remaining)}
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setRecordModal(false)}>Cancel</Button>
            <Button onClick={createPayment} loading={saving} disabled={Math.abs(remaining) > 0.001}>Confirm Payment</Button>
          </div>
        </div>
      </Modal>

      {selectedPayment && (
        <Modal open={!!selectedPayment} onClose={() => setSelectedPayment(null)} title="Payment Detail">
          <div className="space-y-3">
            <div className="grid gap-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Student</span><span>{selectedPayment.student?.first_name} {selectedPayment.student?.last_name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="font-medium">{formatZMW(selectedPayment.amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Method</span><span>{formatPaymentMethod(selectedPayment.payment_method)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Date</span><span>{selectedPayment.payment_date}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Status</span><Badge color={PAYMENT_STATUS_COLOR[selectedPayment.status]}>{selectedPayment.status}</Badge></div>
              {selectedPayment.reference_number && <div className="flex justify-between"><span className="text-slate-500">Reference</span><span>{selectedPayment.reference_number}</span></div>}
              {selectedPayment.receipt && <div className="flex justify-between"><span className="text-slate-500">Receipt</span><span>{selectedPayment.receipt.receipt_number}</span></div>}
            </div>
            {selectedPayment.allocations && selectedPayment.allocations.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Allocations</p>
                {selectedPayment.allocations.map((al) => (
                  <div key={al.id} className="flex justify-between border-t border-slate-100 py-2 text-sm">
                    <span>{al.student_charge?.fee_structure?.fee_type?.name ?? 'Charge'}</span>
                    <span className="font-medium">{formatZMW(al.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      <ConfirmDialog
        open={!!canceling}
        onClose={() => setCanceling(null)}
        onConfirm={cancelPayment}
        title="Cancel Payment?"
        description="This will mark the payment as cancelled and restore affected charge balances. The payment record is kept for history."
        confirmLabel="Cancel Payment"
        danger
        loading={cancelLoading}
      />
    </div>
  );
}
