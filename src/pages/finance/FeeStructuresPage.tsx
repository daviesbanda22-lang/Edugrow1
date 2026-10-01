import { useEffect, useState, useMemo } from 'react';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import { formatZMW } from '@/lib/finance';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, Th, Td } from '@/components/ui/Table';
import type { FeeStructure, FeeType, AcademicYear, Term, SchoolClass } from '@/types';

export function FeeStructuresPage() {
  const { currentSchool } = useAuth();
  const schoolId = currentSchool?.id;
  const [items, setItems] = useState<FeeStructure[]>([]);
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterYear, setFilterYear] = useState('');
  const [filterTerm, setFilterTerm] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeeStructure | null>(null);

  const [form, setForm] = useState({
    feeTypeId: '',
    academicYearId: '',
    termId: '',
    classId: '',
    amount: '',
    dueDate: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (schoolId) load(); }, [schoolId]);

  async function load() {
    setLoading(true);
    const [fs, ftp, yrs, trms, cls] = await Promise.all([
      supabase.from('fee_structures').select('*').eq('school_id', schoolId!).order('created_at', { ascending: false }),
      supabase.from('fee_types').select('id, name').eq('school_id', schoolId!).eq('status', 'active').order('name'),
      supabase.from('academic_years').select('id, name').eq('school_id', schoolId!).order('start_date', { ascending: false }),
      supabase.from('terms').select('id, name, academic_year_id').eq('school_id', schoolId!).order('start_date', { ascending: false }),
      supabase.from('classes').select('id, name').eq('school_id', schoolId!).order('name'),
    ]);
    setItems((fs.data ?? []) as FeeStructure[]);
    setFeeTypes((ftp.data ?? []) as FeeType[]);
    setYears((yrs.data ?? []) as AcademicYear[]);
    setTerms((trms.data ?? []) as Term[]);
    setClasses((cls.data ?? []) as SchoolClass[]);
    setLoading(false);
  }

  function openModal(existing?: FeeStructure) {
    setEditing(existing ?? null);
    setForm({
      feeTypeId: existing?.fee_type_id ?? '',
      academicYearId: existing?.academic_year_id ?? '',
      termId: existing?.term_id ?? '',
      classId: existing?.class_id ?? '',
      amount: existing?.amount?.toString() ?? '',
      dueDate: existing?.due_date ?? '',
    });
    setModalOpen(true);
  }

  async function save() {
    if (!form.feeTypeId || !form.academicYearId || !form.termId) {
      toast.error('Fee type, academic year, and term are required');
      return;
    }
    const amount = parseFloat(form.amount);
    if (isNaN(amount) || amount < 0) { toast.error('Amount must be a positive number'); return; }

    setSaving(true);
    const payload = {
      fee_type_id: form.feeTypeId,
      academic_year_id: form.academicYearId,
      term_id: form.termId,
      class_id: form.classId || null,
      amount,
      due_date: form.dueDate || null,
      school_id: schoolId!,
    };

    if (editing) {
      await supabase.from('fee_structures').update(payload).eq('id', editing.id);
      await createAuditLog({ schoolId, action: 'fee_structure.updated', entityType: 'fee_structure', entityId: editing.id, metadata: payload });
      toast.success('Fee structure updated');
    } else {
      const { data, error } = await supabase.from('fee_structures').insert(payload).select('id');
      if (error) {
        toast.error(error.message.includes('duplicate') ? 'A fee structure for this combination already exists' : 'Failed to save');
        setSaving(false);
        return;
      }
      await createAuditLog({ schoolId, action: 'fee_structure.created', entityType: 'fee_structure', entityId: data?.[0]?.id, metadata: payload });
      toast.success('Fee structure created');
    }
    setSaving(false);
    setModalOpen(false);
    load();
  }

  function label(ids: { feeTypeId: string; year: string; term: string; cls: string }) {
    const ft = feeTypes.find((f) => f.id === ids.feeTypeId);
    const yr = years.find((y) => y.id === ids.year);
    const tm = terms.find((t) => t.id === ids.term);
    const cl = ids.cls ? classes.find((c) => c.id === ids.cls) : null;
    return `${ft?.name ?? '?'} / ${yr?.name ?? '?'} / ${tm?.name ?? '?'} / ${cl?.name ?? 'School-wide'}`;
  }

  const filtered = useMemo(() => {
    let out = items;
    if (filterYear) out = items.filter((x) => x.academic_year_id === filterYear);
    if (filterTerm) out = out.filter((x) => x.term_id === filterTerm);
    if (filterClass) out = out.filter((x) => x.class_id === filterClass);
    return out;
  }, [items, filterYear, filterTerm, filterClass]);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Fee Structures</h1>
        <Button size="sm" onClick={() => openModal()}>
          <Plus className="h-4 w-4" /> Add Structure
        </Button>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Select label="Academic Year" value={filterYear} onChange={(e) => setFilterYear(e.target.value)} options={[{ value: '', label: 'All years' }, ...years.map((y) => ({ value: y.id, label: y.name }))]} />
        <Select label="Term" value={filterTerm} onChange={(e) => setFilterTerm(e.target.value)} options={[{ value: '', label: 'All terms' }, ...terms.filter((t) => !filterYear || t.academic_year_id === filterYear).map((t) => ({ value: t.id, label: t.name }))]} />
        <Select label="Class" value={filterClass} onChange={(e) => setFilterClass(e.target.value)} options={[{ value: '', label: 'All classes' }, ...classes.map((c) => ({ value: c.id, label: c.name }))]} />
      </div>

      <Card>
        {loading ? <EmptyState title="Loading..." /> : filtered.length === 0 ? (
          <EmptyState title="No fee structures" description="Create a fee structure to define how fees apply to classes/terms." />
        ) : (
          <Table>
            <TableHeader><TableRow>
              <Th>Fee Type</Th><Th>Year</Th><Th>Term</Th><Th>Class</Th><Th>Amount</Th><Th>Due Date</Th><Th></Th>
            </TableRow></TableHeader>
            <TableBody>
              {filtered.map((fs) => {
                const ft = feeTypes.find((f) => f.id === fs.fee_type_id);
                const yr = years.find((y) => y.id === fs.academic_year_id);
                const tm = terms.find((t) => t.id === fs.term_id);
                const cl = fs.class_id ? classes.find((c) => c.id === fs.class_id) : null;
                return (
                  <TableRow key={fs.id}>
                    <Td>{ft?.name ?? '?'}</Td>
                    <Td>{yr?.name ?? '?'}</Td>
                    <Td>{tm?.name ?? '?'}</Td>
                    <Td>{cl?.name ?? <Badge>School-wide</Badge>}</Td>
                    <Td className="font-medium">{formatZMW(fs.amount)}</Td>
                    <Td>{fs.due_date ?? '--'}</Td>
                    <Td>
                      <Button variant="ghost" size="sm" onClick={() => openModal(fs)}>Edit</Button>
                    </Td>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Fee Structure' : 'New Fee Structure'}>
        <div className="space-y-4">
          <Select label="Fee Type" value={form.feeTypeId} onChange={(e) => setForm({ ...form, feeTypeId: e.target.value })} options={feeTypes.map((f) => ({ value: f.id, label: f.name }))} placeholder="Select fee type" />
          <Select label="Academic Year" value={form.academicYearId} onChange={(e) => { setForm({ ...form, academicYearId: e.target.value, termId: '' }); const available = terms.filter((t) => t.academic_year_id === e.target.value); if (available.length > 0) setForm({ ...form, academicYearId: e.target.value, termId: available[0].id }); } } options={years.map((y) => ({ value: y.id, label: y.name }))} placeholder="Select year" />
          <Select label="Term" value={form.termId} onChange={(e) => setForm({ ...form, termId: e.target.value })} options={terms.filter((t) => t.academic_year_id === form.academicYearId).map((t) => ({ value: t.id, label: t.name }))} placeholder="Select term" />
          <Select label="Class (optional - leave blank for school-wide)" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} options={[{ value: '', label: 'School-wide (all classes)' }, ...classes.map((c) => ({ value: c.id, label: c.name }))]} />
          <Input label="Amount (ZMW)" type="number" step="0.01" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <Input label="Due Date (optional)" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={save} loading={saving}>Save</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
