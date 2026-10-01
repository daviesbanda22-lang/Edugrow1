import { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import { formatZMW, CHARGE_STATUS_COLOR } from '@/lib/finance';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Table, TableHeader, TableBody, TableRow, Th, Td } from '@/components/ui/Table';
import type { StudentCharge, Student, FeeStructure, FeeType, AcademicYear, Term, SchoolClass, StudentEnrollment } from '@/types';

export function StudentChargesPage() {
  const { currentSchool, currentRole } = useAuth();
  const schoolId = currentSchool?.id;
  const [items, setItems] = useState<StudentCharge[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterTerm, setFilterTerm] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 20;

  const [genModal, setGenModal] = useState(false);
  const [genStructId, setGenStructId] = useState('');
  const [genPreview, setGenPreview] = useState<{ created: number; skipped: number; eligible: number } | null>(null);
  const [genSaving, setGenSaving] = useState(false);

  useEffect(() => { if (schoolId) load(); }, [schoolId]);

  async function load() {
    setLoading(true);
    const [c, s, e, fs, ft, y, t, cl] = await Promise.all([
      supabase.from('student_charges').select('*, student:students(id, first_name, last_name, admission_number)').eq('school_id', schoolId!).order('created_at', { ascending: false }),
      supabase.from('students').select('id, first_name, last_name, admission_number').eq('school_id', schoolId!).in('status', ['active']),
      supabase.from('student_enrollments').select('*').eq('school_id', schoolId!),
      supabase.from('fee_structures').select('*, fee_type:fee_types(id, name)').eq('school_id', schoolId!).order('created_at', { ascending: false }),
      supabase.from('fee_types').select('id, name').eq('school_id', schoolId!).eq('status', 'active'),
      supabase.from('academic_years').select('id, name').eq('school_id', schoolId!),
      supabase.from('terms').select('id, name, academic_year_id').eq('school_id', schoolId!),
      supabase.from('classes').select('id, name').eq('school_id', schoolId!),
    ]);
    setItems((c.data ?? []) as StudentCharge[]);
    setStudents((s.data ?? []) as Student[]);
    setEnrollments((e.data ?? []) as StudentEnrollment[]);
    setStructures((fs.data ?? []) as FeeStructure[]);
    setFeeTypes((ft.data ?? []) as FeeType[]);
    setYears((y.data ?? []) as AcademicYear[]);
    setTerms((t.data ?? []) as Term[]);
    setClasses((cl.data ?? []) as SchoolClass[]);
    setLoading(false);
  }

  async function generateCharges() {
    if (!genStructId) { toast.error('Select a fee structure'); return; }
    setGenSaving(true);
    const struct = structures.find((r) => r.id === genStructId);
    if (!struct) { toast.error('Structure not found'); setGenSaving(false); return; }

    // Which students are in this class (or active, if school-wide)?
    const eligible = struct.class_id
      ? enrollments.filter((e) => e.class_id === struct.class_id && e.status === 'active').map((e) => e.student_id)
      : students.map((s) => s.id);

    const { data: existing } = await supabase
      .from('student_charges')
      .select('student_id')
      .eq('fee_structure_id', struct.id)
      .in('student_id', eligible);

    const existingIds = new Set((existing ?? []).map((r) => r.student_id));
    const toCreate = eligible.filter((id) => !existingIds.has(id));

    if (toCreate.length === 0) {
      toast.success(genStructId ? 'All eligible students already have this charge' : 'Nothing to do');
      setGenSaving(false);
      setGenModal(false);
      return;
    }

    const structType = feeTypes.find((t) => t.id === struct.fee_type_id);
    const year = years.find((y) => y.id === struct.academic_year_id);
    const term = terms.find((t) => t.id === struct.term_id);

    const insertRows = toCreate.map((sid) => ({
      school_id: schoolId!,
      student_id: sid,
      fee_structure_id: struct.id,
      amount: struct.amount,
      balance: struct.amount,
      status: 'pending' as const,
    }));

    const { error } = await supabase.from('student_charges').insert(insertRows);
    if (error) {
      toast.error(error.message.includes('duplicate') ? 'Duplicates prevented by database' : error.message);
      setGenSaving(false);
      return;
    }

    await createAuditLog({
      schoolId,
      action: 'charges.generated',
      entityType: 'fee_structure',
      entityId: struct.id,
      metadata: { created: toCreate.length, skipped: eligible.length - toCreate.length },
    });
    setGenPreview({ created: toCreate.length, skipped: eligible.length - toCreate.length, eligible: eligible.length });
    toast.success(`${toCreate.length} charges created`);
    setGenSaving(false);
    setGenModal(false);
    load();
  }

  const filtered = items.filter((s) => {
    if (search && !s.student?.first_name?.toLowerCase().includes(search.toLowerCase()) && !s.student?.last_name?.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterStatus && s.status !== filterStatus) return false;
    if (filterClass && !s.student?.id || enrollments.find((e) => e.student_id === s.student?.id)?.class_id !== filterClass) return false;
    if (filterTerm && structures.find((fs) => fs.id === s.fee_structure_id)?.term_id !== filterTerm) return false;
    return true;
  });

  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Student Charges</h1>
        {currentRole === 'school_admin' && (
          <Button size="sm" onClick={() => { setGenStructId(''); setGenPreview(null); setGenModal(true); }}>
            <Zap className="h-4 w-4" /> Generate Charges
          </Button>
        )}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-5">
        <Input placeholder="Search student..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
        <Select placeholder="Status" value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(0); }} options={[{ value: '', label: 'All statuses' }, ...['pending', 'partial', 'paid', 'waived'].map((s) => ({ value: s, label: s }))]} />
        <Select placeholder="Class" value={filterClass} onChange={(e) => { setFilterClass(e.target.value); setPage(0); }} options={[{ value: '', label: 'All classes' }, ...classes.map((c) => ({ value: c.id, label: c.name }))]} />
        <Select placeholder="Term" value={filterTerm} onChange={(e) => { setFilterTerm(e.target.value); setPage(0); }} options={[{ value: '', label: 'All terms' }, ...terms.map((t) => ({ value: t.id, label: t.name }))]} />
        <div className="text-sm text-slate-500">{filtered.length} charge(s)</div>
      </div>

      <Card>
        {loading ? <LoadingSpinner /> : paginated.length === 0 ? (
          <EmptyState title="No charges found" description="Charges will appear here when fees are generated for students." />
        ) : (
          <>
          <Table>
            <TableHeader>
              <TableRow>
                <Th>Student</Th>
                <Th>Fee</Th>
                <Th>Term</Th>
                <Th>Amount</Th>
                <Th>Balance</Th>
                <Th>Status</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((sc) => {
                const fs = structures.find((s) => s.id === sc.fee_structure_id);
                const ft = feeTypes.find((t) => t.id === fs?.fee_type_id);
                const tm = terms.find((t) => t.id === fs?.term_id);
                return (
                  <TableRow key={sc.id}>
                    <Td>{sc.student?.first_name} {sc.student?.last_name}</Td>
                    <Td>{ft?.name ?? '?'}</Td>
                    <Td>{tm?.name ?? '?'}</Td>
                    <Td>{formatZMW(sc.amount)}</Td>
                    <Td className="font-medium">{formatZMW(sc.balance)}</Td>
                    <Td><Badge color={CHARGE_STATUS_COLOR[sc.status] ?? 'default'}>{sc.status}</Badge></Td>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {pageCount > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
              <span className="text-sm text-slate-500">Page {page + 1} of {pageCount} ({filtered.length} results)</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</Button>
                <Button variant="secondary" size="sm" disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            </div>
          )}
          </>
        )}
      </Card>

      <Modal open={genModal} onClose={() => setGenModal(false)} title="Generate Student Charges">
        <div className="space-y-4">
          <Select
            label="Fee Structure"
            value={genStructId}
            onChange={(e) => setGenStructId(e.target.value)}
            placeholder="Select a structure"
            options={structures.map((s) => ({
              value: s.id,
              label: `${feeTypes.find((t) => t.id === s.fee_type_id)?.name ?? '?'} / ${terms.find((t) => t.id === s.term_id)?.name ?? '?'} / ${s.class_id ? (classes.find((c) => c.id === s.class_id)?.name ?? '?') : 'School-wide'} / ${formatZMW(s.amount)}`,
            }))}
          />
          {genPreview && (
            <div className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800">
              {genPreview.eligible} eligible student(s). {genPreview.skipped} already had charges. {genPreview.created} created.
            </div>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setGenModal(false)}>Cancel</Button>
            <Button onClick={generateCharges} loading={genSaving}>Generate</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
