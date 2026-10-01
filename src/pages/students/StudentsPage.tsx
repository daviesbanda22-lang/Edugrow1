import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { createAuditLog } from '@/lib/audit';
import { uploadAvatar } from '@/lib/upload';
import { GENDER_OPTIONS } from '@/lib/constants';
import type { Student, SchoolClass } from '@/types';
import {
  Card, Button, Badge, Input, Select, LoadingSpinner, EmptyState, Modal, ConfirmDialog,
  Table, TableHeader, TableBody, TableRow, Th, Td,
} from '@/components/ui';
import { Plus, Search, Archive, GraduationCap, Camera } from 'lucide-react';
import { differenceInYears } from 'date-fns';
import toast from 'react-hot-toast';

type StudentWithClass = Student & { current_class?: string };

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'graduated', label: 'Graduated' },
  { value: 'transferred', label: 'Transferred' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'archived', label: 'Archived' },
];

const statusColor: Record<string, 'success' | 'default' | 'info' | 'warning' | 'danger'> = {
  active: 'success', inactive: 'default', graduated: 'info',
  transferred: 'warning', withdrawn: 'danger', archived: 'default',
};

const emptyForm = {
  admission_number: '', first_name: '', middle_name: '', last_name: '',
  date_of_birth: '', gender: '', address: '',
  emergency_contact_name: '', emergency_contact_phone: '', medical_notes: '', class_id: '',
};

function age(dob: string | null) {
  if (!dob) return '—';
  return differenceInYears(new Date(), new Date(dob));
}

function fullName(s: { first_name: string; middle_name?: string | null; last_name: string }) {
  return [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(' ');
}

function Avatar({ src, name, size = 'sm' }: { src?: string | null; name: string; size?: 'sm' | 'md' }) {
  const dim = size === 'md' ? 'h-10 w-10 text-sm' : 'h-8 w-8 text-xs';
  if (src) return <img src={src} alt={name} className={`${dim} rounded-full object-cover`} />;
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return <span className={`${dim} inline-flex items-center justify-center rounded-full bg-teal-100 font-semibold text-teal-700`}>{initials}</span>;
}

export default function StudentsPage() {
  const { currentSchool, currentRole } = useAuth();
  const navigate = useNavigate();
  const isAdmin = currentRole === 'school_admin' || currentRole === 'super_admin';
  const schoolId = currentSchool?.id;

  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Student | null>(null);
  const [archiving, setArchiving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /* ─── Fetch ──────────────────────────────────────────── */
  const fetchStudents = useCallback(async () => {
    if (!schoolId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('students')
      .select('*, student_enrollments!inner(status, class:classes(name))')
      .eq('school_id', schoolId)
      .eq('student_enrollments.status', 'active')
      .order('first_name');

    if (error) {
      // Fallback: fetch without enrollment join
      const { data: fallback } = await supabase.from('students').select('*').eq('school_id', schoolId).order('first_name');
      setStudents((fallback ?? []).map((s: any) => ({ ...s, current_class: '—' })));
      setLoading(false);
      return;
    }
    setStudents((data ?? []).map((s: any) => {
      const cls = s.student_enrollments?.[0]?.class?.name ?? '—';
      const { student_enrollments: _, ...rest } = s;
      return { ...rest, current_class: cls };
    }));
    setLoading(false);
  }, [schoolId]);

  const fetchClasses = useCallback(async () => {
    if (!schoolId) return;
    const { data } = await supabase.from('classes').select('*').eq('school_id', schoolId).eq('status', 'active').order('sort_order');
    setClasses(data ?? []);
  }, [schoolId]);

  useEffect(() => { fetchStudents(); fetchClasses(); }, [fetchStudents, fetchClasses]);

  /* ─── Filters + pagination ───────────────────────────── */
  const filtered = useMemo(() => {
    let list = students;
    if (statusFilter) list = list.filter(s => s.status === statusFilter);
    if (genderFilter) list = list.filter(s => s.gender === genderFilter);
    if (classFilter) list = list.filter(s => (s as StudentWithClass).current_class === classFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(s => fullName(s).toLowerCase().includes(q) || s.admission_number.toLowerCase().includes(q));
    }
    return list;
  }, [students, search, statusFilter, classFilter, genderFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, statusFilter, classFilter, genderFilter]);

  /* ─── Add modal helpers ──────────────────────────────── */
  const openAdd = async () => {
    setForm(emptyForm);
    setPhotoFile(null);
    // Auto-suggest next admission number
    if (schoolId) {
      const { data } = await supabase.from('students').select('admission_number').eq('school_id', schoolId).order('admission_number', { ascending: false }).limit(1);
      if (data?.[0]) {
        const match = data[0].admission_number.match(/(\d+)$/);
        if (match) {
          const prefix = data[0].admission_number.slice(0, -match[1].length);
          setForm(f => ({ ...f, admission_number: prefix + String(Number(match[1]) + 1).padStart(match[1].length, '0') }));
        }
      }
    }
    setModalOpen(true);
  };

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [field]: e.target.value }));

  /* ─── Submit (create) ────────────────────────────────── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId) return;
    if (!form.admission_number || !form.first_name || !form.last_name) { toast.error('Fill in all required fields'); return; }
    if (form.date_of_birth && new Date(form.date_of_birth) >= new Date()) { toast.error('Date of birth must be in the past'); return; }

    setSaving(true);
    // Check uniqueness
    const { data: dup } = await supabase.from('students').select('id').eq('school_id', schoolId).eq('admission_number', form.admission_number.trim()).maybeSingle();
    if (dup) { toast.error('Admission number already exists'); setSaving(false); return; }

    const payload = {
      school_id: schoolId, status: 'active', metadata: {},
      admission_number: form.admission_number.trim(),
      first_name: form.first_name.trim(), middle_name: form.middle_name.trim() || null,
      last_name: form.last_name.trim(), date_of_birth: form.date_of_birth || null,
      gender: form.gender || null, address: form.address.trim() || null,
      emergency_contact_name: form.emergency_contact_name.trim() || null,
      emergency_contact_phone: form.emergency_contact_phone.trim() || null,
      medical_notes: form.medical_notes.trim() || null,
    };

    const { data: created, error: err } = await supabase.from('students').insert(payload).select().single();
    if (err || !created) { toast.error(err?.message ?? 'Failed to create student'); setSaving(false); return; }

    // Upload photo
    if (photoFile) {
      const url = await uploadAvatar(photoFile, 'students', created.id);
      if (url) await supabase.from('students').update({ avatar_url: url }).eq('id', created.id);
    }

    // Create enrollment
    if (form.class_id) {
      const { data: yr } = await supabase.from('academic_years').select('id').eq('school_id', schoolId).eq('is_current', true).maybeSingle();
      const { data: tm } = await supabase.from('terms').select('id').eq('school_id', schoolId).eq('is_current', true).maybeSingle();
      if (yr) {
        await supabase.from('student_enrollments').insert({
          school_id: schoolId, student_id: created.id, class_id: form.class_id,
          academic_year_id: yr.id, term_id: tm?.id ?? yr.id,
          status: 'active', enrolled_date: new Date().toISOString().slice(0, 10),
        });
      }
    }

    await createAuditLog({ schoolId, action: 'student.created', entityType: 'student', entityId: created.id, metadata: { admission_number: payload.admission_number } });
    toast.success('Student added');
    setSaving(false);
    setModalOpen(false);
    fetchStudents();
  };

  /* ─── Archive ────────────────────────────────────────── */
  const handleArchive = async () => {
    if (!archiveTarget || !schoolId) return;
    setArchiving(true);
    const { error } = await supabase.from('students').update({ status: 'archived' }).eq('id', archiveTarget.id);
    if (error) { toast.error(error.message); setArchiving(false); return; }
    await createAuditLog({ schoolId, action: 'student.archived', entityType: 'student', entityId: archiveTarget.id, metadata: { admission_number: archiveTarget.admission_number } });
    toast.success('Student archived');
    setArchiving(false);
    setArchiveTarget(null);
    fetchStudents();
  };

  const renderBadge = (status: string) => <Badge color={statusColor[status] ?? 'default'}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;

  const classOptions = [{ value: '', label: 'All Classes' }, ...classes.map(c => ({ value: c.name, label: c.name }))];
  const genderOpts = [{ value: '', label: 'All Genders' }, ...GENDER_OPTIONS.map(g => ({ ...g }))];

  /* ─── Render ─────────────────────────────────────────── */
  if (loading) return <div className="py-24"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Students</h1>
          <p className="text-sm text-slate-500 mt-1">{filtered.length} student{filtered.length !== 1 && 's'}</p>
        </div>
        {isAdmin && <Button onClick={openAdd}><Plus className="h-4 w-4" /> Add Student</Button>}
      </div>

      {/* Filters */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="text" placeholder="Search by name or admission #…" value={search} onChange={e => setSearch(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-200" />
          </div>
          <Select options={classOptions} value={classFilter} onChange={e => setClassFilter(e.target.value)} className="sm:w-44" />
          <Select options={STATUS_OPTIONS} value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="sm:w-40" />
          <Select options={genderOpts} value={genderFilter} onChange={e => setGenderFilter(e.target.value)} className="sm:w-36" />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={GraduationCap} title={search || statusFilter || classFilter || genderFilter ? 'No students match your filters' : 'No students yet'}
          description={search || statusFilter || classFilter || genderFilter ? 'Try adjusting your filters.' : 'Get started by adding your first student.'}
          actionLabel={!search && !statusFilter && isAdmin ? 'Add Student' : undefined} onAction={!search && !statusFilter && isAdmin ? openAdd : undefined} />
      ) : (
        <>
          {/* Desktop table */}
          <Card padding="none" className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <Th></Th><Th>Admission #</Th><Th>Full Name</Th><Th>Class</Th>
                  <Th>Gender</Th><Th>Age</Th><Th>Status</Th>{isAdmin && <Th className="text-right">Actions</Th>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map(s => (
                  <TableRow key={s.id} className="cursor-pointer" onClick={() => navigate(`/students/${s.id}`)}>
                    <Td><Avatar src={s.avatar_url} name={fullName(s)} /></Td>
                    <Td className="font-medium text-slate-900">{s.admission_number}</Td>
                    <Td>{fullName(s)}</Td>
                    <Td>{(s as StudentWithClass).current_class}</Td>
                    <Td>{s.gender ?? '—'}</Td>
                    <Td>{age(s.date_of_birth)}</Td>
                    <Td>{renderBadge(s.status)}</Td>
                    {isAdmin && (
                      <Td className="text-right">
                        <Button variant="ghost" size="sm" onClick={e => { e.stopPropagation(); setArchiveTarget(s); }}>
                          <Archive className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </Td>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {paginated.map(s => (
              <Card key={s.id} padding="sm" className="cursor-pointer" onClick={() => navigate(`/students/${s.id}`)}>
                <div className="flex items-center gap-3">
                  <Avatar src={s.avatar_url} name={fullName(s)} size="md" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{fullName(s)}</p>
                    <p className="text-xs text-slate-500">{s.admission_number} · {(s as StudentWithClass).current_class}</p>
                  </div>
                  {renderBadge(s.status)}
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <Button variant="secondary" size="sm" disabled={safePage <= 1} onClick={() => setPage(p => p - 1)}>Prev</Button>
              <span className="text-sm text-slate-600">Page {safePage} of {totalPages}</span>
              <Button variant="secondary" size="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          )}
        </>
      )}

      {/* Add Student Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Student" className="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          <Input label="Admission Number *" value={form.admission_number} onChange={set('admission_number')} required />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input label="First Name *" value={form.first_name} onChange={set('first_name')} required />
            <Input label="Middle Name" value={form.middle_name} onChange={set('middle_name')} />
            <Input label="Last Name *" value={form.last_name} onChange={set('last_name')} required />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Date of Birth *" type="date" value={form.date_of_birth} onChange={set('date_of_birth')} max={new Date().toISOString().slice(0, 10)} />
            <Select label="Gender" options={[...GENDER_OPTIONS]} value={form.gender} onChange={set('gender')} placeholder="Select gender" />
          </div>
          <Select label="Enroll in Class" options={classes.map(c => ({ value: c.id, label: c.name }))} value={form.class_id} onChange={set('class_id')} placeholder="Select class (optional)" />
          <Input label="Address" value={form.address} onChange={set('address')} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Emergency Contact Name" value={form.emergency_contact_name} onChange={set('emergency_contact_name')} />
            <Input label="Emergency Contact Phone" value={form.emergency_contact_phone} onChange={set('emergency_contact_phone')} type="tel" />
          </div>
          <Input label="Medical Notes" value={form.medical_notes} onChange={set('medical_notes')} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Photo</label>
            <input ref={fileRef} type="file" accept="image/*" onChange={e => setPhotoFile(e.target.files?.[0] ?? null)} className="text-sm text-slate-600" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Add Student</Button>
          </div>
        </form>
      </Modal>

      {/* Archive Confirm */}
      <ConfirmDialog open={!!archiveTarget} onClose={() => setArchiveTarget(null)} onConfirm={handleArchive}
        title="Archive Student" description={`Are you sure you want to archive ${archiveTarget ? fullName(archiveTarget) : ''}? They will be hidden from active lists.`}
        confirmLabel="Archive" danger loading={archiving} />
    </div>
  );
}
