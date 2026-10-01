import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { createAuditLog } from '@/lib/audit';
import { uploadAvatar } from '@/lib/upload';
import { GENDER_OPTIONS } from '@/lib/constants';
import type { Student, StudentEnrollment, SchoolClass, StudentParent, Parent } from '@/types';
import {
  Card, Button, Badge, Input, Select, LoadingSpinner, EmptyState, Modal, ConfirmDialog,
  Table, TableHeader, TableBody, TableRow, Th, Td, TableEmpty,
} from '@/components/ui';
import { formatZMW, formatPaymentMethod, CHARGE_STATUS_COLOR, PAYMENT_STATUS_COLOR } from '@/lib/finance';
import {
  ArrowLeft, Pencil, Archive, Camera, Link2, Unlink, BookOpen, DollarSign, ClipboardCheck, Users,
} from 'lucide-react';
import type { FeeStructure, StudentCharge, Payment, PaymentAllocation } from '@/types';
import { differenceInYears, format } from 'date-fns';
import toast from 'react-hot-toast';

const statusColor: Record<string, 'success' | 'default' | 'info' | 'warning' | 'danger'> = {
  active: 'success', inactive: 'default', graduated: 'info',
  transferred: 'warning', withdrawn: 'danger', archived: 'default',
};

type EnrollmentRow = StudentEnrollment & { class?: { name: string }; academic_year?: { name: string } };
type ParentLink = StudentParent & { parent: Parent };

function fullName(s: { first_name: string; middle_name?: string | null; last_name: string }) {
  return [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(' ');
}

function age(dob: string | null) {
  if (!dob) return '—';
  return `${differenceInYears(new Date(), new Date(dob))} yrs`;
}

function StudentAttendanceSummary({ studentId, schoolId }: { studentId: string; schoolId: string }) {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ total: 0, present: 0, absent: 0, late: 0, excused: 0 });
  const [recentRecords, setRecentRecords] = useState<{ id: string; date: string; status: string; class_name: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [totalRes, presentRes, absentRes, lateRes, excusedRes, recentRes] = await Promise.all([
        supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('student_id', studentId).eq('school_id', schoolId),
        supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('student_id', studentId).eq('school_id', schoolId).eq('status', 'present'),
        supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('student_id', studentId).eq('school_id', schoolId).eq('status', 'absent'),
        supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('student_id', studentId).eq('school_id', schoolId).eq('status', 'late'),
        supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('student_id', studentId).eq('school_id', schoolId).eq('status', 'excused'),
        supabase.from('attendance_records').select('id, date, status, class:classes(name)').eq('student_id', studentId).eq('school_id', schoolId).order('date', { ascending: false }).limit(10),
      ]);
      if (cancelled) return;
      setStats({
        total: totalRes.count ?? 0,
        present: presentRes.count ?? 0,
        absent: absentRes.count ?? 0,
        late: lateRes.count ?? 0,
        excused: excusedRes.count ?? 0,
      });
      setRecentRecords((recentRes.data ?? []).map((r: any) => ({ id: r.id, date: r.date, status: r.status, class_name: r.class?.name ?? '—' })));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [studentId, schoolId]);

  if (loading) return <Card title="Attendance"><LoadingSpinner className="py-8" /></Card>;

  const attendancePct = stats.total > 0 ? Math.round((stats.present / stats.total) * 100) : 0;
  const statusBadge: Record<string, string> = { present: 'bg-emerald-100 text-emerald-800', absent: 'bg-red-100 text-red-800', late: 'bg-amber-100 text-amber-800', excused: 'bg-sky-100 text-sky-800' };

  return (
    <Card title="Attendance">
      {stats.total === 0 ? (
        <EmptyState icon={ClipboardCheck} title="No Records" description="No attendance records yet for this student." className="py-8" />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg bg-slate-50 p-3 text-center">
              <p className="text-2xl font-bold text-slate-900">{attendancePct}%</p>
              <p className="text-xs text-slate-500">Attendance</p>
            </div>
            <div className="rounded-lg bg-emerald-50 p-3 text-center">
              <p className="text-2xl font-bold text-emerald-700">{stats.present}</p>
              <p className="text-xs text-emerald-600">Present</p>
            </div>
            <div className="rounded-lg bg-red-50 p-3 text-center">
              <p className="text-2xl font-bold text-red-700">{stats.absent}</p>
              <p className="text-xs text-red-600">Absent</p>
            </div>
            <div className="rounded-lg bg-amber-50 p-3 text-center">
              <p className="text-2xl font-bold text-amber-700">{stats.late}</p>
              <p className="text-xs text-amber-600">Late</p>
            </div>
            <div className="rounded-lg bg-sky-50 p-3 text-center">
              <p className="text-2xl font-bold text-sky-700">{stats.excused}</p>
              <p className="text-xs text-sky-600">Excused</p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Attendance % = Present days / Total recorded days. Excused absences are not counted as present.
          </p>
          {recentRecords.length > 0 && (
            <div>
              <h4 className="mb-2 text-sm font-medium text-slate-700">Recent Records</h4>
              <Table>
                <TableHeader><TableRow><Th>Date</Th><Th>Class</Th><Th>Status</Th></TableRow></TableHeader>
                <TableBody>
                  {recentRecords.map(r => (
                    <TableRow key={r.id}>
                      <Td>{format(new Date(r.date), 'dd MMM yyyy')}</Td>
                      <Td>{r.class_name}</Td>
                      <Td><span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${statusBadge[r.status] ?? ''}`}>{r.status}</span></Td>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function StudentFinanceSummary({ studentId, schoolId }: { studentId: string; schoolId: string }) {
  const [loading, setLoading] = useState(true);
  const [charges, setCharges] = useState<StudentCharge[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [c, p] = await Promise.all([
        supabase.from('student_charges').select('*, fee_structure:fee_structures(*, fee_type:fee_types(name))').eq('student_id', studentId).eq('school_id', schoolId),
        supabase.from('payments').select('*').eq('student_id', studentId).eq('school_id', schoolId).order('payment_date', { ascending: false }),
      ]);
      if (cancelled) return;
      setCharges((c.data ?? []) as StudentCharge[]);
      setPayments((p.data ?? []) as Payment[]);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [studentId, schoolId]);

  if (loading) return <Card title="Fees & Finance"><LoadingSpinner className="py-8" /></Card>;

  const totalCharges = charges.reduce((s, r) => s + Number(r.amount), 0);
  const totalPaid = charges.reduce((s, r) => s + (Number(r.amount) - Number(r.balance ?? 0)), 0);
  const outstanding = charges.reduce((s, r) => s + Number(r.balance ?? 0), 0);

  return (
    <Card title="Fees & Finance">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg bg-slate-50 p-3 text-center">
            <p className="text-xl font-bold text-slate-900">{formatZMW(totalCharges)}</p>
            <p className="text-xs text-slate-500">Total Charges</p>
          </div>
          <div className="rounded-lg bg-emerald-50 p-3 text-center">
            <p className="text-xl font-bold text-emerald-700">{formatZMW(totalPaid)}</p>
            <p className="text-xs text-emerald-600">Paid</p>
          </div>
          <div className="rounded-lg bg-red-50 p-3 text-center">
            <p className="text-xl font-bold text-red-700">{formatZMW(outstanding)}</p>
            <p className="text-xs text-red-600">Outstanding</p>
          </div>
        </div>

        {charges.length > 0 && (
          <div>
            <h4 className="mb-2 text-sm font-medium text-slate-700">Charges</h4>
            <Table>
              <TableHeader><TableRow><Th>Fee</Th><Th>Amount</Th><Th>Balance</Th><Th>Status</Th></TableRow></TableHeader>
              <TableBody>
                {charges.map((sc) => (
                  <TableRow key={sc.id}>
                    <Td>{sc.fee_structure?.fee_type?.name ?? '?'}</Td>
                    <Td>{formatZMW(sc.amount)}</Td>
                    <Td>{formatZMW(sc.balance)}</Td>
                    <Td><Badge color={CHARGE_STATUS_COLOR[sc.status]}>{sc.status}</Badge></Td>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {payments.length > 0 && (
          <div>
            <h4 className="mb-2 text-sm font-medium text-slate-700">Payments</h4>
            <Table>
              <TableHeader><TableRow><Th>Date</Th><Th>Amount</Th><Th>Method</Th><Th>Status</Th></TableRow></TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <Td>{p.payment_date}</Td>
                    <Td className="font-medium">{formatZMW(p.amount)}</Td>
                    <Td>{formatPaymentMethod(p.payment_method)}</Td>
                    <Td><Badge color={PAYMENT_STATUS_COLOR[p.status]}>{p.status}</Badge></Td>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {charges.length === 0 && payments.length === 0 && (
          <EmptyState icon={DollarSign} title="No Financial Data" description="Charges and payments will appear here once recorded." className="py-8" />
        )}
      </div>
    </Card>
  );
}

export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentSchool, currentRole } = useAuth();
  const isAdmin = currentRole === 'school_admin' || currentRole === 'super_admin';
  const schoolId = currentSchool?.id;

  const [student, setStudent] = useState<Student | null>(null);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [parents, setParents] = useState<ParentLink[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Link parent modal
  const [linkOpen, setLinkOpen] = useState(false);
  const [parentSearch, setParentSearch] = useState('');
  const [parentResults, setParentResults] = useState<Parent[]>([]);
  const [selectedParent, setSelectedParent] = useState<string>('');
  const [relationship, setRelationship] = useState('');
  const [linking, setLinking] = useState(false);

  // Archive
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  // Photo
  const fileRef = useRef<HTMLInputElement>(null);

  /* ─── Fetch ──────────────────────────────────────────── */
  const fetchStudent = useCallback(async () => {
    if (!id || !schoolId) return;
    setLoading(true);
    const { data, error } = await supabase.from('students').select('*').eq('id', id).eq('school_id', schoolId).maybeSingle();
    if (error || !data) { toast.error('Student not found'); navigate('/students'); return; }
    setStudent(data);

    const [{ data: enr }, { data: par }, { data: cls }] = await Promise.all([
      supabase.from('student_enrollments').select('*, class:classes(name), academic_year:academic_years(name)').eq('student_id', id).order('enrolled_date', { ascending: false }),
      supabase.from('student_parents').select('*, parent:parents(*)').eq('student_id', id),
      supabase.from('classes').select('*').eq('school_id', schoolId).eq('status', 'active').order('sort_order'),
    ]);
    setEnrollments((enr ?? []) as EnrollmentRow[]);
    setParents((par ?? []) as ParentLink[]);
    setClasses(cls ?? []);
    setLoading(false);
  }, [id, schoolId, navigate]);

  useEffect(() => { fetchStudent(); }, [fetchStudent]);

  /* ─── Edit ───────────────────────────────────────────── */
  const openEdit = () => {
    if (!student) return;
    setForm({
      admission_number: student.admission_number, first_name: student.first_name,
      middle_name: student.middle_name ?? '', last_name: student.last_name,
      date_of_birth: student.date_of_birth ?? '', gender: student.gender ?? '',
      address: student.address ?? '', emergency_contact_name: student.emergency_contact_name ?? '',
      emergency_contact_phone: student.emergency_contact_phone ?? '', medical_notes: student.medical_notes ?? '',
    });
    setEditOpen(true);
  };

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [field]: e.target.value }));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !schoolId) return;
    if (!form.first_name || !form.last_name || !form.admission_number) { toast.error('Fill required fields'); return; }
    if (form.date_of_birth && new Date(form.date_of_birth) >= new Date()) { toast.error('DOB must be in the past'); return; }
    setSaving(true);

    const payload = {
      admission_number: form.admission_number.trim(), first_name: form.first_name.trim(),
      middle_name: form.middle_name.trim() || null, last_name: form.last_name.trim(),
      date_of_birth: form.date_of_birth || null, gender: form.gender || null,
      address: form.address.trim() || null, emergency_contact_name: form.emergency_contact_name.trim() || null,
      emergency_contact_phone: form.emergency_contact_phone.trim() || null, medical_notes: form.medical_notes.trim() || null,
    };
    const { error } = await supabase.from('students').update(payload).eq('id', student.id);
    if (error) { toast.error(error.message); setSaving(false); return; }
    await createAuditLog({ schoolId, action: 'student.updated', entityType: 'student', entityId: student.id, metadata: { admission_number: payload.admission_number } });
    toast.success('Student updated');
    setSaving(false);
    setEditOpen(false);
    fetchStudent();
  };

  /* ─── Photo upload ───────────────────────────────────── */
  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !student) return;
    const url = await uploadAvatar(file, 'students', student.id);
    if (!url) { toast.error('Upload failed (max 2 MB, jpg/png/webp)'); return; }
    await supabase.from('students').update({ avatar_url: url }).eq('id', student.id);
    toast.success('Photo updated');
    fetchStudent();
  };

  /* ─── Archive ────────────────────────────────────────── */
  const handleArchive = async () => {
    if (!student || !schoolId) return;
    setArchiving(true);
    await supabase.from('students').update({ status: 'archived' }).eq('id', student.id);
    await createAuditLog({ schoolId, action: 'student.archived', entityType: 'student', entityId: student.id, metadata: { admission_number: student.admission_number } });
    toast.success('Student archived');
    setArchiving(false);
    setArchiveOpen(false);
    navigate('/students');
  };

  /* ─── Link parent ────────────────────────────────────── */
  const searchParents = async (q: string) => {
    setParentSearch(q);
    if (q.length < 2 || !schoolId) { setParentResults([]); return; }
    const { data } = await supabase.from('parents').select('*').eq('school_id', schoolId).or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,phone.ilike.%${q}%`).limit(10);
    setParentResults(data ?? []);
  };

  const handleLink = async () => {
    if (!selectedParent || !relationship || !student) { toast.error('Select a parent and relationship'); return; }
    setLinking(true);
    const { error } = await supabase.from('student_parents').insert({ student_id: student.id, parent_id: selectedParent, relationship, is_primary_contact: parents.length === 0 });
    if (error) { toast.error(error.message); setLinking(false); return; }
    toast.success('Parent linked');
    setLinking(false);
    setLinkOpen(false);
    setParentSearch('');
    setParentResults([]);
    setSelectedParent('');
    setRelationship('');
    fetchStudent();
  };

  const handleUnlink = async (spId: string) => {
    await supabase.from('student_parents').delete().eq('id', spId);
    toast.success('Parent unlinked');
    fetchStudent();
  };

  /* ─── Render ─────────────────────────────────────────── */
  if (loading) return <div className="py-24"><LoadingSpinner size="lg" /></div>;
  if (!student) return null;

  const currentEnrollment = enrollments.find(e => e.status === 'active');

  return (
    <div className="space-y-6">
      {/* Back */}
      <Button variant="ghost" size="sm" onClick={() => navigate('/students')}><ArrowLeft className="h-4 w-4" /> Back to Students</Button>

      {/* Header */}
      <Card padding="md">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative group cursor-pointer" onClick={() => isAdmin && fileRef.current?.click()}>
            {student.avatar_url ? (
              <img src={student.avatar_url} alt={fullName(student)} className="h-20 w-20 rounded-full object-cover" />
            ) : (
              <span className="h-20 w-20 inline-flex items-center justify-center rounded-full bg-teal-100 text-2xl font-bold text-teal-700">
                {student.first_name[0]}{student.last_name[0]}
              </span>
            )}
            {isAdmin && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="h-5 w-5 text-white" />
              </span>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <h1 className="text-2xl font-bold text-slate-900">{fullName(student)}</h1>
            <p className="text-sm text-slate-500">{student.admission_number}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge color={statusColor[student.status] ?? 'default'}>{student.status.charAt(0).toUpperCase() + student.status.slice(1)}</Badge>
            {isAdmin && (
              <>
                <Button variant="secondary" size="sm" onClick={openEdit}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                <Button variant="ghost" size="sm" onClick={() => setArchiveOpen(true)}><Archive className="h-3.5 w-3.5 text-red-500" /></Button>
              </>
            )}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Identity */}
        <Card title="Personal Information">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {[
              ['Date of Birth', student.date_of_birth ? format(new Date(student.date_of_birth), 'dd MMM yyyy') : '—'],
              ['Age', age(student.date_of_birth)],
              ['Gender', student.gender ?? '—'],
              ['Admission Date', student.admission_date ? format(new Date(student.admission_date), 'dd MMM yyyy') : '—'],
              ['Address', student.address ?? '—'],
              ['Emergency Contact', [student.emergency_contact_name, student.emergency_contact_phone].filter(Boolean).join(' · ') || '—'],
              ['Medical Notes', student.medical_notes ?? '—'],
            ].map(([label, val]) => (
              <div key={label as string} className={label === 'Address' || label === 'Medical Notes' || label === 'Emergency Contact' ? 'col-span-2' : ''}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="font-medium text-slate-900">{val}</dd>
              </div>
            ))}
          </dl>
        </Card>

        {/* Academic */}
        <Card title="Academic Information">
          <div className="text-sm mb-4 space-y-1">
            <p><span className="text-slate-500">Current Class:</span> <span className="font-medium text-slate-900">{currentEnrollment?.class?.name ?? '—'}</span></p>
            <p><span className="text-slate-500">Academic Year:</span> <span className="font-medium text-slate-900">{currentEnrollment?.academic_year?.name ?? '—'}</span></p>
          </div>
          {enrollments.length > 0 ? (
            <Table>
              <TableHeader><TableRow><Th>Class</Th><Th>Year</Th><Th>Status</Th><Th>Date</Th></TableRow></TableHeader>
              <TableBody>
                {enrollments.map(e => (
                  <TableRow key={e.id}>
                    <Td>{e.class?.name ?? '—'}</Td>
                    <Td>{e.academic_year?.name ?? '—'}</Td>
                    <Td><Badge color={e.status === 'active' ? 'success' : 'default'}>{e.status}</Badge></Td>
                    <Td>{e.enrolled_date ? format(new Date(e.enrolled_date), 'dd MMM yyyy') : '—'}</Td>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-slate-400">No enrollment records yet.</p>
          )}
        </Card>

        {/* Parents */}
        <Card title="Parents / Guardians">
          {parents.length > 0 ? (
            <div className="space-y-3">
              {parents.map(sp => (
                <div key={sp.id} className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0">
                  <div className="text-sm">
                    <p className="font-medium text-slate-900">{sp.parent.first_name} {sp.parent.last_name}</p>
                    <p className="text-slate-500">{sp.relationship} · {sp.parent.phone ?? '—'} · {sp.parent.email ?? '—'}</p>
                  </div>
                  {isAdmin && (
                    <Button variant="ghost" size="sm" onClick={() => handleUnlink(sp.id)}><Unlink className="h-3.5 w-3.5 text-red-500" /></Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400 mb-3">No parents linked.</p>
          )}
          {isAdmin && <Button variant="secondary" size="sm" className="mt-3" onClick={() => setLinkOpen(true)}><Link2 className="h-3.5 w-3.5" /> Link Parent</Button>}
        </Card>

        {/* Attendance Summary */}
        <StudentAttendanceSummary studentId={id!} schoolId={schoolId!} />

        {/* Fees and Assessments */}
        <StudentFinanceSummary studentId={id!} schoolId={schoolId!} />
        <Card title="Assessment Results">
          <EmptyState icon={BookOpen} title="Coming Soon" className="py-8" />
        </Card>
      </div>

      {/* Edit Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Student" className="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          <Input label="Admission Number *" value={form.admission_number ?? ''} onChange={set('admission_number')} required />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input label="First Name *" value={form.first_name ?? ''} onChange={set('first_name')} required />
            <Input label="Middle Name" value={form.middle_name ?? ''} onChange={set('middle_name')} />
            <Input label="Last Name *" value={form.last_name ?? ''} onChange={set('last_name')} required />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Date of Birth" type="date" value={form.date_of_birth ?? ''} onChange={set('date_of_birth')} max={new Date().toISOString().slice(0, 10)} />
            <Select label="Gender" options={[...GENDER_OPTIONS]} value={form.gender ?? ''} onChange={set('gender')} placeholder="Select gender" />
          </div>
          <Input label="Address" value={form.address ?? ''} onChange={set('address')} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Emergency Contact Name" value={form.emergency_contact_name ?? ''} onChange={set('emergency_contact_name')} />
            <Input label="Emergency Contact Phone" value={form.emergency_contact_phone ?? ''} onChange={set('emergency_contact_phone')} type="tel" />
          </div>
          <Input label="Medical Notes" value={form.medical_notes ?? ''} onChange={set('medical_notes')} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Link Parent Modal */}
      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title="Link Parent">
        <div className="space-y-4">
          <Input label="Search Parents" placeholder="Type name or phone…" value={parentSearch} onChange={e => searchParents(e.target.value)} />
          {parentResults.length > 0 && (
            <div className="max-h-40 overflow-y-auto border rounded-lg divide-y">
              {parentResults.map(p => (
                <button key={p.id} type="button" onClick={() => setSelectedParent(p.id)}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-slate-50 ${selectedParent === p.id ? 'bg-teal-50 text-teal-700' : ''}`}>
                  {p.first_name} {p.last_name} {p.phone && `· ${p.phone}`}
                </button>
              ))}
            </div>
          )}
          <Select label="Relationship" options={[
            { value: 'father', label: 'Father' }, { value: 'mother', label: 'Mother' },
            { value: 'guardian', label: 'Guardian' }, { value: 'other', label: 'Other' },
          ]} value={relationship} onChange={e => setRelationship(e.target.value)} placeholder="Select relationship" />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button onClick={handleLink} loading={linking} disabled={!selectedParent || !relationship}>Link</Button>
          </div>
        </div>
      </Modal>

      {/* Archive Confirm */}
      <ConfirmDialog open={archiveOpen} onClose={() => setArchiveOpen(false)} onConfirm={handleArchive}
        title="Archive Student" description={`Archive ${fullName(student)}? They will be moved to archived status.`}
        confirmLabel="Archive" danger loading={archiving} />
    </div>
  );
}
