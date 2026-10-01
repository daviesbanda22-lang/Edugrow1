import { useState, useEffect, useCallback, useRef } from 'react';
import { Search, Plus, GraduationCap, Pencil, Archive, ChevronLeft, ChevronRight, Camera } from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  Card, Button, Badge, Input, Select, Modal, LoadingSpinner, EmptyState,
  Table, TableHeader, TableBody, TableRow, Th, Td, ConfirmDialog,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import { uploadAvatar } from '@/lib/upload';
import type { Teacher, SchoolClass, ClassTeacher } from '@/types';

const PER_PAGE = 20;
const STATUS_OPTIONS = [
  { label: 'All Statuses', value: 'all' }, { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' }, { label: 'On Leave', value: 'on_leave' },
  { label: 'Archived', value: 'archived' },
];

interface TeacherRow extends Teacher {
  class_names: string[];
  class_teacher_ids: { class_id: string; ct_id: string }[];
}

const emptyForm = {
  first_name: '', middle_name: '', last_name: '', email: '', phone: '',
  employee_number: '', qualification: '', date_joined: '', notes: '',
};

const statusBadge = (status: string) => {
  const map: Record<string, { color: 'success' | 'warning' | 'default'; label: string }> = {
    active: { color: 'success', label: 'Active' }, on_leave: { color: 'warning', label: 'On Leave' },
    inactive: { color: 'default', label: 'Inactive' }, archived: { color: 'default', label: 'Archived' },
  };
  const m = map[status] ?? { color: 'default' as const, label: status };
  return <Badge color={m.color} className={status === 'archived' ? 'opacity-60' : ''}>{m.label}</Badge>;
};

const Avatar = ({ url, name }: { url: string | null; name: string }) => {
  const ini = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return url
    ? <img src={url} alt={name} className="h-9 w-9 rounded-full object-cover ring-2 ring-white" />
    : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-xs font-semibold text-teal-700 ring-2 ring-white">{ini}</span>;
};

export default function TeachersPage() {
  const { currentSchool, currentRole } = useAuth();
  const isAdmin = currentRole === 'school_admin' || currentRole === 'super_admin';

  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [schoolClasses, setSchoolClasses] = useState<SchoolClass[]>([]);
  const [assignedClassIds, setAssignedClassIds] = useState<Set<string>>(new Set());
  const [archiveTarget, setArchiveTarget] = useState<TeacherRow | null>(null);
  const [archiving, setArchiving] = useState(false);

  const fetchTeachers = useCallback(async () => {
    if (!currentSchool) return;
    setLoading(true);
    let query = supabase.from('teachers').select('*', { count: 'exact' }).eq('school_id', currentSchool.id).order('first_name');
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      query = query.or(`first_name.ilike.${q},last_name.ilike.${q},email.ilike.${q},employee_number.ilike.${q}`);
    }
    const from = page * PER_PAGE;
    query = query.range(from, from + PER_PAGE - 1);
    const { data, count, error } = await query;
    if (error) { toast.error('Failed to load teachers'); setLoading(false); return; }
    const list: Teacher[] = data || [];
    setTotal(count ?? 0);
    if (list.length === 0) { setTeachers([]); setLoading(false); return; }
    const ids = list.map(t => t.id);
    const { data: ctData } = await supabase
      .from('class_teachers')
      .select('id, class_id, teacher_id, class:classes(name)')
      .in('teacher_id', ids);
    const classMap: Record<string, { names: string[]; refs: { class_id: string; ct_id: string }[] }> = {};
    (ctData || []).forEach((ct: any) => {
      if (!classMap[ct.teacher_id]) classMap[ct.teacher_id] = { names: [], refs: [] };
      if (ct.class) classMap[ct.teacher_id].names.push(ct.class.name);
      classMap[ct.teacher_id].refs.push({ class_id: ct.class_id, ct_id: ct.id });
    });
    setTeachers(list.map(t => ({ ...t, class_names: classMap[t.id]?.names ?? [], class_teacher_ids: classMap[t.id]?.refs ?? [] })));
    setLoading(false);
  }, [currentSchool, search, statusFilter, page]);

  useEffect(() => { fetchTeachers(); }, [fetchTeachers]);
  useEffect(() => { setPage(0); }, [search, statusFilter]);

  const fetchSchoolClasses = useCallback(async () => {
    if (!currentSchool) return;
    const { data } = await supabase
      .from('classes')
      .select('*')
      .eq('school_id', currentSchool.id)
      .eq('status', 'active')
      .order('name');
    setSchoolClasses(data || []);
  }, [currentSchool]);

  const openAdd = () => {
    setForm(emptyForm); setEditingId(null);
    setAvatarFile(null); setAvatarPreview(null);
    setAssignedClassIds(new Set());
    fetchSchoolClasses();
    setModalOpen(true);
  };

  const openEdit = (t: TeacherRow) => {
    setForm({
      first_name: t.first_name, middle_name: t.middle_name || '', last_name: t.last_name,
      email: t.email || '', phone: t.phone || '', employee_number: t.employee_number || '',
      qualification: t.qualification || '', date_joined: t.date_joined || '', notes: t.notes || '',
    });
    setEditingId(t.id);
    setAvatarFile(null);
    setAvatarPreview(t.avatar_url);
    setAssignedClassIds(new Set(t.class_teacher_ids.map(ct => ct.class_id)));
    fetchSchoolClasses();
    setModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setAvatarFile(f);
    setAvatarPreview(URL.createObjectURL(f));
  };

  const toggleClass = (classId: string) => {
    setAssignedClassIds(prev => {
      const next = new Set(prev);
      next.has(classId) ? next.delete(classId) : next.add(classId);
      return next;
    });
  };

  const handleSave = async () => {
    if (!currentSchool || !form.first_name.trim() || !form.last_name.trim()) {
      toast.error('First name and last name are required'); return;
    }
    setSaving(true);
    const payload: Record<string, unknown> = {
      first_name: form.first_name.trim(), middle_name: form.middle_name.trim() || null,
      last_name: form.last_name.trim(), email: form.email || null, phone: form.phone || null,
      employee_number: form.employee_number || null, qualification: form.qualification || null,
      date_joined: form.date_joined || null, notes: form.notes || null, school_id: currentSchool.id,
    };

    let teacherId = editingId;
    if (editingId) {
      const { error } = await supabase.from('teachers').update(payload).eq('id', editingId);
      if (error) { toast.error('Failed to update teacher'); setSaving(false); return; }
    } else {
      const { data, error } = await supabase.from('teachers').insert(payload).select('id').single();
      if (error) { toast.error('Failed to add teacher'); setSaving(false); return; }
      teacherId = data.id;
    }

    if (avatarFile && teacherId) {
      const url = await uploadAvatar(avatarFile, 'teachers', teacherId);
      if (url) await supabase.from('teachers').update({ avatar_url: url }).eq('id', teacherId);
    }

    if (teacherId) {
      const existing = editingId ? teachers.find(t => t.id === editingId)?.class_teacher_ids ?? [] : [];
      const toRemove = existing.filter(ct => !assignedClassIds.has(ct.class_id));
      if (toRemove.length) await supabase.from('class_teachers').delete().in('id', toRemove.map(r => r.ct_id));
      const existingClassIds = new Set(existing.map(ct => ct.class_id));
      const toAdd = [...assignedClassIds].filter(cid => !existingClassIds.has(cid));
      if (toAdd.length) await supabase.from('class_teachers').insert(toAdd.map(cid => ({ class_id: cid, teacher_id: teacherId!, is_primary: false })));
    }
    await createAuditLog({
      schoolId: currentSchool.id, action: editingId ? 'update' : 'create',
      entityType: 'teacher', entityId: teacherId!,
    });
    toast.success(editingId ? 'Teacher updated' : 'Teacher added');
    setSaving(false); setModalOpen(false); fetchTeachers();
  };

  const handleArchive = async () => {
    if (!archiveTarget || !currentSchool) return;
    setArchiving(true);
    const { error } = await supabase.from('teachers').update({ status: 'archived' }).eq('id', archiveTarget.id);
    if (error) { toast.error('Failed to archive teacher'); setArchiving(false); return; }
    await createAuditLog({ schoolId: currentSchool.id, action: 'archive', entityType: 'teacher', entityId: archiveTarget.id });
    toast.success('Teacher archived');
    setArchiving(false); setArchiveTarget(null); fetchTeachers();
  };

  const totalPages = Math.ceil(total / PER_PAGE);
  const hasNext = page + 1 < totalPages;
  const hasPrev = page > 0;
  if (loading && teachers.length === 0) return <LoadingSpinner size="lg" className="py-32" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Teachers</h1>
          <p className="text-sm text-slate-500">{total} total teachers</p>
        </div>
        {isAdmin && <Button onClick={openAdd}><Plus className="h-4 w-4" /> Add Teacher</Button>}
      </div>

      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text" placeholder="Search by name, email, or employee #…"
              value={search} onChange={e => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2 pl-10 pr-4 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-200"
            />
          </div>
          <Select
            options={STATUS_OPTIONS} value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="sm:w-44"
          />
        </div>
      </Card>

      {!loading && teachers.length === 0 ? (
        <EmptyState
          icon={GraduationCap} title="No teachers found"
          description={search || statusFilter !== 'all' ? 'Try different filters.' : 'Add your first teacher to get started.'}
          actionLabel={isAdmin && !search ? 'Add Teacher' : undefined}
          onAction={isAdmin && !search ? openAdd : undefined}
        />
      ) : (
        <>
          <Card padding="none" className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <Th>Teacher</Th><Th>Email</Th><Th>Phone</Th>
                  <Th>Employee #</Th><Th>Classes</Th><Th>Status</Th>
                  {isAdmin && <Th className="text-right">Actions</Th>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {teachers.map(t => (
                  <TableRow key={t.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar url={t.avatar_url} name={`${t.first_name} ${t.last_name}`} />
                        <span className="font-medium text-slate-900">
                          {t.first_name} {t.middle_name ? `${t.middle_name} ` : ''}{t.last_name}
                        </span>
                      </div>
                    </Td>
                    <Td>{t.email || '—'}</Td>
                    <Td>{t.phone || '—'}</Td>
                    <Td>{t.employee_number || '—'}</Td>
                    <Td>
                      {t.class_names.length > 0
                        ? <span className="text-sm">{t.class_names.join(', ')}</span>
                        : <span className="text-slate-400 italic text-sm">None</span>}
                    </Td>
                    <Td>{statusBadge(t.status)}</Td>
                    {isAdmin && (
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openEdit(t)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-600" title="Edit">
                            <Pencil className="h-4 w-4" />
                          </button>
                          {t.status !== 'archived' && (
                            <button onClick={() => setArchiveTarget(t)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Archive">
                              <Archive className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </Td>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <div className="space-y-3 md:hidden">
            {teachers.map(t => (
              <Card key={t.id} padding="sm">
                <div className="flex items-start gap-3">
                  <Avatar url={t.avatar_url} name={`${t.first_name} ${t.last_name}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-slate-900 truncate">
                        {t.first_name} {t.middle_name ? `${t.middle_name} ` : ''}{t.last_name}
                      </p>
                      {statusBadge(t.status)}
                    </div>
                    {t.email && <p className="text-sm text-slate-500 truncate">{t.email}</p>}
                    {t.class_names.length > 0 && (
                      <p className="mt-1 text-xs text-slate-400">{t.class_names.join(', ')}</p>
                    )}
                  </div>
                  {isAdmin && (
                    <div className="flex flex-col gap-1">
                      <button onClick={() => openEdit(t)} className="rounded-lg p-1.5 text-slate-400 hover:text-teal-600">
                        <Pencil className="h-4 w-4" />
                      </button>
                      {t.status !== 'archived' && (
                        <button onClick={() => setArchiveTarget(t)} className="rounded-lg p-1.5 text-slate-400 hover:text-red-600">
                          <Archive className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">
                Showing {page * PER_PAGE + 1}–{Math.min((page + 1) * PER_PAGE, total)} of {total}
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={!hasPrev} onClick={() => setPage(p => p - 1)}>
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button variant="secondary" size="sm" disabled={!hasNext} onClick={() => setPage(p => p + 1)}>
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Teacher' : 'Add Teacher'} className="max-w-2xl">
        <div className="max-h-[70vh] overflow-y-auto space-y-5 pr-1">
          <div className="flex items-center gap-4">
            <div className="relative">
              {avatarPreview ? (
                <img src={avatarPreview} alt="" className="h-16 w-16 rounded-full object-cover" />
              ) : (
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <Camera className="h-6 w-6" />
                </span>
              )}
              <button
                type="button" onClick={() => fileRef.current?.click()}
                className="absolute -bottom-1 -right-1 rounded-full bg-teal-600 p-1 text-white hover:bg-teal-700"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
            </div>
            <p className="text-xs text-slate-500">JPG, PNG or WebP. Max 2 MB.</p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input label="First Name *" value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} />
            <Input label="Middle Name" value={form.middle_name} onChange={e => setForm({ ...form, middle_name: e.target.value })} />
            <Input label="Last Name *" value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Email" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            <Input label="Phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Employee Number" value={form.employee_number} onChange={e => setForm({ ...form, employee_number: e.target.value })} />
            <Input label="Qualification" value={form.qualification} onChange={e => setForm({ ...form, qualification: e.target.value })} />
          </div>
          <Input label="Date Joined" type="date" value={form.date_joined} onChange={e => setForm({ ...form, date_joined: e.target.value })} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Notes</label>
            <textarea
              rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-200"
            />
          </div>

          {schoolClasses.length > 0 && (
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">Class Assignments</label>
              <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-lg border border-slate-200 p-3">
                {schoolClasses.map(c => (
                  <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-slate-50 rounded px-1 py-0.5">
                    <input
                      type="checkbox" checked={assignedClassIds.has(c.id)}
                      onChange={() => toggleClass(c.id)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSave} loading={saving}>{editingId ? 'Update Teacher' : 'Add Teacher'}</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!archiveTarget} onClose={() => setArchiveTarget(null)} onConfirm={handleArchive}
        title="Archive Teacher"
        description={`Are you sure you want to archive ${archiveTarget?.first_name} ${archiveTarget?.last_name}? They will no longer appear in active lists.`}
        confirmLabel="Archive" danger loading={archiving}
      />
    </div>
  );
}
