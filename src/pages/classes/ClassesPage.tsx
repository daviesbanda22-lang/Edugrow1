import { useState, useEffect, useCallback } from 'react';
import {
  Plus, BookOpen, Users, UserCheck, Search, Pencil, Archive,
  ChevronDown, ChevronUp, Eye, UserPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  Card, Button, Badge, Input, Select, Modal, LoadingSpinner, EmptyState, ConfirmDialog,
  Table, TableHeader, TableBody, TableRow, Th, Td,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import type { SchoolClass, Teacher, AcademicYear, Student } from '@/types';

/* ── Types ── */
interface ClassTeacherInfo { id: string; teacher_id: string; first_name: string; last_name: string; is_primary: boolean }
interface EnrolledStudent { id: string; enrollment_id: string; first_name: string; middle_name: string | null; last_name: string; admission_number: string; gender: string | null; status: string }
interface ClassRow extends SchoolClass { enrolled: number; teachers: ClassTeacherInfo[] }

const STATUS_OPTS = [
  { label: 'All Statuses', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' },
  { label: 'Archived', value: 'archived' },
];

const emptyForm = { name: '', description: '', capacity: '30', status: 'active' };

/* ── Helpers ── */
const pct = (n: number, cap: number) => (cap === 0 ? 0 : Math.min(Math.round((n / cap) * 100), 100));
const capColor = (p: number) => (p > 90 ? 'bg-red-500' : p >= 75 ? 'bg-amber-500' : 'bg-teal-500');
const capTextColor = (p: number) => (p > 90 ? 'text-red-600' : p >= 75 ? 'text-amber-600' : 'text-teal-600');

export default function ClassesPage() {
  const { currentSchool, currentRole } = useAuth();
  const isAdmin = currentRole === 'school_admin' || currentRole === 'super_admin';

  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [selectedAyId, setSelectedAyId] = useState<string>('');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignClassId, setAssignClassId] = useState<string | null>(null);
  const [allTeachers, setAllTeachers] = useState<Teacher[]>([]);
  const [assignMap, setAssignMap] = useState<Map<string, boolean>>(new Map()); // teacher_id → is_primary
  const [assignSaving, setAssignSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<ClassRow | null>(null);
  const [archiving, setArchiving] = useState(false);

  // Roster (inline expand)
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rosterStudents, setRosterStudents] = useState<EnrolledStudent[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);

  /* ── Fetch academic years on mount ── */
  useEffect(() => {
    if (!currentSchool) return;
    (async () => {
      const { data } = await supabase
        .from('academic_years')
        .select('*')
        .eq('school_id', currentSchool.id)
        .in('status', ['active', 'planning'])
        .order('start_date', { ascending: false });
      const list = data || [];
      setAcademicYears(list);
      const current = list.find(a => a.is_current) || list[0];
      if (current) setSelectedAyId(current.id);
    })();
  }, [currentSchool]);

  /* ── Fetch classes ── */
  const fetchClasses = useCallback(async () => {
    if (!currentSchool || !selectedAyId) { setClasses([]); setLoading(false); return; }
    setLoading(true);

    let query = supabase
      .from('classes')
      .select('*')
      .eq('school_id', currentSchool.id)
      .eq('academic_year_id', selectedAyId)
      .order('sort_order');

    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    if (search.trim()) query = query.ilike('name', `%${search.trim()}%`);

    const { data: classData, error } = await query;
    if (error) { toast.error('Failed to load classes'); setLoading(false); return; }
    const list: SchoolClass[] = classData || [];

    if (list.length === 0) { setClasses([]); setLoading(false); return; }
    const ids = list.map(c => c.id);

    // Enrollment counts
    const { data: enrollData } = await supabase
      .from('student_enrollments')
      .select('class_id')
      .in('class_id', ids)
      .eq('status', 'active');
    const countMap: Record<string, number> = {};
    (enrollData || []).forEach(e => { countMap[e.class_id] = (countMap[e.class_id] || 0) + 1; });

    // Teachers
    const { data: ctData } = await supabase
      .from('class_teachers')
      .select('id, class_id, teacher_id, is_primary, teacher:teachers(first_name, last_name)')
      .in('class_id', ids);
    const tMap: Record<string, ClassTeacherInfo[]> = {};
    (ctData || []).forEach((ct: any) => {
      if (!tMap[ct.class_id]) tMap[ct.class_id] = [];
      if (ct.teacher) tMap[ct.class_id].push({ id: ct.id, teacher_id: ct.teacher_id, first_name: ct.teacher.first_name, last_name: ct.teacher.last_name, is_primary: ct.is_primary });
    });

    setClasses(list.map(c => ({ ...c, enrolled: countMap[c.id] || 0, teachers: tMap[c.id] || [] })));
    setLoading(false);
  }, [currentSchool, selectedAyId, statusFilter, search]);

  useEffect(() => { fetchClasses(); }, [fetchClasses]);

  /* ── Roster ── */
  const toggleRoster = async (classId: string) => {
    if (expandedId === classId) { setExpandedId(null); return; }
    setExpandedId(classId);
    setRosterLoading(true);
    const { data } = await supabase
      .from('student_enrollments')
      .select('id, status, student:students(id, first_name, middle_name, last_name, admission_number, gender)')
      .eq('class_id', classId)
      .eq('status', 'active');
    setRosterStudents(
      (data || []).map((e: any) => ({
        id: e.student?.id, enrollment_id: e.id,
        first_name: e.student?.first_name ?? '', middle_name: e.student?.middle_name ?? null,
        last_name: e.student?.last_name ?? '', admission_number: e.student?.admission_number ?? '',
        gender: e.student?.gender ?? null, status: e.status,
      })),
    );
    setRosterLoading(false);
  };

  /* ── Add / Edit class ── */
  const openAdd = () => { setForm(emptyForm); setEditingId(null); setFormOpen(true); };
  const openEdit = (c: ClassRow) => {
    setForm({ name: c.name, description: c.description || '', capacity: String(c.capacity), status: c.status });
    setEditingId(c.id); setFormOpen(true);
  };

  const handleSave = async () => {
    if (!currentSchool || !selectedAyId || !form.name.trim()) { toast.error('Class name is required'); return; }
    setSaving(true);

    if (editingId) {
      const { error } = await supabase.from('classes').update({
        name: form.name.trim(), description: form.description || null,
        capacity: parseInt(form.capacity) || 30, status: form.status,
      }).eq('id', editingId);
      if (error) { toast.error('Failed to update class'); setSaving(false); return; }
      await createAuditLog({ schoolId: currentSchool.id, action: 'update', entityType: 'class', entityId: editingId });
      toast.success('Class updated');
    } else {
      const maxSort = classes.length > 0 ? Math.max(...classes.map(c => c.sort_order)) : 0;
      const { data, error } = await supabase.from('classes').insert({
        school_id: currentSchool.id, academic_year_id: selectedAyId,
        name: form.name.trim(), description: form.description || null,
        capacity: parseInt(form.capacity) || 30, sort_order: maxSort + 1,
      }).select('id').single();
      if (error) { toast.error('Failed to create class'); setSaving(false); return; }
      await createAuditLog({ schoolId: currentSchool.id, action: 'create', entityType: 'class', entityId: data.id });
      toast.success('Class created');
    }
    setSaving(false); setFormOpen(false); fetchClasses();
  };

  /* ── Archive ── */
  const handleArchive = async () => {
    if (!archiveTarget || !currentSchool) return;
    setArchiving(true);
    const { error } = await supabase.from('classes').update({ status: 'archived' }).eq('id', archiveTarget.id);
    if (error) { toast.error('Failed to archive class'); setArchiving(false); return; }
    await createAuditLog({ schoolId: currentSchool.id, action: 'archive', entityType: 'class', entityId: archiveTarget.id });
    toast.success('Class archived');
    setArchiving(false); setArchiveTarget(null); fetchClasses();
  };

  /* ── Assign Teachers ── */
  const openAssign = async (c: ClassRow) => {
    setAssignClassId(c.id);
    // Load all teachers
    const { data } = await supabase
      .from('teachers')
      .select('*')
      .eq('school_id', currentSchool!.id)
      .eq('status', 'active')
      .order('first_name');
    setAllTeachers(data || []);
    // Current assignments
    const map = new Map<string, boolean>();
    c.teachers.forEach(t => map.set(t.teacher_id, t.is_primary));
    setAssignMap(map);
    setAssignOpen(true);
  };

  const toggleTeacherAssign = (tid: string) => {
    setAssignMap(prev => {
      const next = new Map(prev);
      next.has(tid) ? next.delete(tid) : next.set(tid, false);
      return next;
    });
  };

  const setPrimaryTeacher = (tid: string) => {
    setAssignMap(prev => {
      const next = new Map<string, boolean>();
      prev.forEach((_, key) => next.set(key, key === tid));
      return next;
    });
  };

  const handleAssignSave = async () => {
    if (!assignClassId || !currentSchool) return;
    setAssignSaving(true);
    // Delete all existing
    await supabase.from('class_teachers').delete().eq('class_id', assignClassId);
    // Insert new
    const rows = [...assignMap.entries()].map(([teacher_id, is_primary]) => ({
      class_id: assignClassId, teacher_id, is_primary,
    }));
    if (rows.length) {
      const { error } = await supabase.from('class_teachers').insert(rows);
      if (error) { toast.error('Failed to save assignments'); setAssignSaving(false); return; }
    }
    await createAuditLog({ schoolId: currentSchool.id, action: 'assign_teachers', entityType: 'class', entityId: assignClassId, metadata: { teacher_ids: rows.map(r => r.teacher_id) } });
    toast.success('Teacher assignments updated');
    setAssignSaving(false); setAssignOpen(false); fetchClasses();
  };

  /* ── Render ── */
  if (loading && classes.length === 0) return <LoadingSpinner size="lg" className="py-32" />;

  if (academicYears.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Classes</h1>
        <EmptyState icon={BookOpen} title="No academic year" description="Set up an academic year before creating classes." />
      </div>
    );
  }

  const filtered = classes; // already filtered via query

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Classes</h1>
          <p className="text-sm text-slate-500">{filtered.length} classes</p>
        </div>
        {isAdmin && <Button onClick={openAdd}><Plus className="h-4 w-4" /> Add Class</Button>}
      </div>

      {/* Filters */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text" placeholder="Search classes…" value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2 pl-10 pr-4 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-200"
            />
          </div>
          <Select options={STATUS_OPTS} value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="sm:w-40" />
          {academicYears.length > 1 && (
            <Select
              options={academicYears.map(a => ({ label: a.name, value: a.id }))}
              value={selectedAyId} onChange={e => setSelectedAyId(e.target.value)}
              className="sm:w-48"
            />
          )}
        </div>
      </Card>

      {/* Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen} title="No classes found"
          description={search || statusFilter !== 'all' ? 'Try different filters.' : 'Create your first class.'}
          actionLabel={isAdmin && !search ? 'Add Class' : undefined}
          onAction={isAdmin && !search ? openAdd : undefined}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(c => {
            const p = pct(c.enrolled, c.capacity);
            const isExpanded = expandedId === c.id;
            return (
              <div key={c.id} className="flex flex-col">
                <Card padding="none" className="overflow-hidden flex flex-col flex-1">
                  <div className={clsx('h-1.5', capColor(p))} />
                  <div className="p-5 flex-1 flex flex-col">
                    {/* Title & status */}
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">{c.name}</h3>
                      <Badge color={c.status === 'active' ? 'success' : c.status === 'archived' ? 'default' : 'warning'}>
                        {c.status}
                      </Badge>
                    </div>
                    {c.description && <p className="mt-1 text-sm text-slate-500 line-clamp-2">{c.description}</p>}

                    {/* Teachers */}
                    <div className="mt-4 flex items-start gap-2 text-sm text-slate-600">
                      <UserCheck className="h-4 w-4 mt-0.5 shrink-0 text-slate-400" />
                      <div>
                        {c.teachers.length > 0
                          ? c.teachers.map(t => (
                              <span key={t.teacher_id}>
                                {t.first_name} {t.last_name}
                                {t.is_primary && <span className="ml-1 text-xs text-teal-600 font-medium">(Primary)</span>}
                                {', '}
                              </span>
                            )).slice(0, -1).concat(
                              c.teachers.length > 0 ? [<span key="last">{c.teachers[c.teachers.length - 1].first_name} {c.teachers[c.teachers.length - 1].last_name}{c.teachers[c.teachers.length - 1].is_primary && <span className="ml-1 text-xs text-teal-600 font-medium">(Primary)</span>}</span>] : []
                            )
                          : <span className="text-slate-400 italic">No teacher assigned</span>}
                      </div>
                    </div>

                    {/* Capacity */}
                    <div className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                      <Users className="h-4 w-4 text-slate-400" />
                      <span>{c.enrolled} / {c.capacity} students</span>
                      <span className={clsx('ml-auto text-xs font-medium', capTextColor(p))}>{p}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className={clsx('h-full rounded-full transition-all', capColor(p))} style={{ width: `${p}%` }} />
                    </div>

                    {/* Actions */}
                    <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                      <Button variant="ghost" size="sm" onClick={() => toggleRoster(c.id)}>
                        <Eye className="h-3.5 w-3.5" /> Roster {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </Button>
                      {isAdmin && (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(c)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                          <Button variant="ghost" size="sm" onClick={() => openAssign(c)}><UserPlus className="h-3.5 w-3.5" /> Assign</Button>
                          {c.status !== 'archived' && (
                            <button onClick={() => setArchiveTarget(c)} className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Archive">
                              <Archive className="h-4 w-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Expanded Roster */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50 p-4">
                      {rosterLoading ? (
                        <LoadingSpinner className="py-4" />
                      ) : rosterStudents.length === 0 ? (
                        <p className="text-sm text-slate-400 text-center py-3">No students enrolled</p>
                      ) : (
                        <div className="max-h-60 overflow-y-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                                <th className="pb-2 font-medium">Name</th>
                                <th className="pb-2 font-medium">Admission #</th>
                                <th className="pb-2 font-medium">Gender</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rosterStudents.map(s => (
                                <tr key={s.id} className="border-b border-slate-100 last:border-0">
                                  <td className="py-1.5 font-medium text-slate-800">
                                    {s.first_name} {s.middle_name ? `${s.middle_name} ` : ''}{s.last_name}
                                  </td>
                                  <td className="py-1.5 text-slate-600">{s.admission_number}</td>
                                  <td className="py-1.5 text-slate-600 capitalize">{s.gender || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <p className="mt-2 text-xs text-slate-400">{rosterStudents.length} enrolled of {c.capacity} capacity</p>
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editingId ? 'Edit Class' : 'Add Class'}>
        <div className="space-y-4">
          <Input label="Class Name *" placeholder="e.g. Grade 1A" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          <Input label="Description" placeholder="Optional description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
          <Input label="Capacity" type="number" min="1" value={form.capacity} onChange={e => setForm({ ...form, capacity: e.target.value })} />
          {editingId && (
            <Select label="Status" options={[{ label: 'Active', value: 'active' }, { label: 'Inactive', value: 'inactive' }]} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} />
          )}
          {!editingId && academicYears.length > 1 && (
            <Select label="Academic Year" options={academicYears.map(a => ({ label: a.name, value: a.id }))} value={selectedAyId} onChange={e => setSelectedAyId(e.target.value)} />
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSave} loading={saving}>{editingId ? 'Update Class' : 'Create Class'}</Button>
          </div>
        </div>
      </Modal>

      {/* Assign Teacher Modal */}
      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="Assign Teachers" className="max-w-md">
        <div className="space-y-4">
          {allTeachers.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">No active teachers found.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-1">
              {allTeachers.map(t => {
                const assigned = assignMap.has(t.id);
                const isPrimary = assignMap.get(t.id) === true;
                return (
                  <div key={t.id} className={clsx('flex items-center gap-3 rounded-lg px-3 py-2', assigned ? 'bg-teal-50' : 'hover:bg-slate-50')}>
                    <input
                      type="checkbox" checked={assigned} onChange={() => toggleTeacherAssign(t.id)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="flex-1 text-sm font-medium text-slate-800">{t.first_name} {t.last_name}</span>
                    {assigned && (
                      <button
                        type="button" onClick={() => setPrimaryTeacher(t.id)}
                        className={clsx('rounded-full px-2 py-0.5 text-xs font-medium transition-colors',
                          isPrimary ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                        )}
                      >
                        {isPrimary ? 'Primary' : 'Set Primary'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <Button variant="ghost" size="sm" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleAssignSave} loading={assignSaving}>Save Assignments</Button>
          </div>
        </div>
      </Modal>

      {/* Archive Confirm */}
      <ConfirmDialog
        open={!!archiveTarget} onClose={() => setArchiveTarget(null)} onConfirm={handleArchive}
        title="Archive Class"
        description={`Are you sure you want to archive "${archiveTarget?.name}"? It will no longer appear in active lists.`}
        confirmLabel="Archive" danger loading={archiving}
      />
    </div>
  );
}
