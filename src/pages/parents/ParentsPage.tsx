import { useState, useEffect, useCallback } from 'react';
import {
  Search, Plus, Users, Pencil, Archive, ChevronDown, ChevronUp,
  Link2, Unlink, UserPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  Card, Button, Badge, Input, Select, Modal, LoadingSpinner, EmptyState,
  Table, TableHeader, TableBody, TableRow, Th, Td, TableEmpty, ConfirmDialog,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import type { Parent, Student, StudentParent } from '@/types';

const PAGE_SIZE = 20;
const emptyForm = { first_name: '', last_name: '', email: '', phone: '', address: '', occupation: '' };
const RELATIONSHIPS = ['mother', 'father', 'guardian', 'other'].map((v) => ({ label: v.charAt(0).toUpperCase() + v.slice(1), value: v }));
const STATUS_OPTIONS = [{ label: 'All Statuses', value: '' }, { label: 'Active', value: 'active' }, { label: 'Archived', value: 'archived' }];

type ParentWithCount = Parent & { child_count: number };
type LinkedChild = StudentParent & {
  student: Student & { class_name?: string };
};

export default function ParentsPage() {
  const { currentSchool, currentRole } = useAuth();
  const isAdmin = currentRole === 'school_admin' || currentRole === 'super_admin';

  const [parents, setParents] = useState<ParentWithCount[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ParentWithCount | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [linkedChildren, setLinkedChildren] = useState<LinkedChild[]>([]);
  const [loadingChildren, setLoadingChildren] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentResults, setStudentResults] = useState<Student[]>([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [linkRelationship, setLinkRelationship] = useState('mother');
  const [linking, setLinking] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState<LinkedChild | null>(null);
  const [unlinking, setUnlinking] = useState(false);

  /* ── Fetch parents with child count ── */
  const fetchParents = useCallback(async () => {
    if (!currentSchool) return;
    setLoading(true);

    let query = supabase
      .from('parents')
      .select('*, student_parents(id)', { count: 'exact' })
      .eq('school_id', currentSchool.id)
      .order('first_name');

    if (statusFilter) query = query.eq('status', statusFilter);
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      query = query.or(`first_name.ilike.${q},last_name.ilike.${q},email.ilike.${q},phone.ilike.${q}`);
    }

    query = query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    const { data, error, count } = await query;
    if (error) { toast.error('Failed to load parents'); setLoading(false); return; }

    const mapped: ParentWithCount[] = (data ?? []).map((p: any) => ({
      ...p,
      child_count: Array.isArray(p.student_parents) ? p.student_parents.length : 0,
      student_parents: undefined,
    }));
    setParents(mapped);
    setTotalCount(count ?? 0);
    setLoading(false);
  }, [currentSchool, search, statusFilter, page]);

  useEffect(() => { fetchParents(); }, [fetchParents]);
  useEffect(() => { setPage(0); }, [search, statusFilter]);

  /* ── Fetch linked children for expanded parent ── */
  const fetchLinkedChildren = useCallback(async (parentId: string) => {
    if (!currentSchool) return;
    setLoadingChildren(true);
    const { data } = await supabase
      .from('student_parents')
      .select('*, student:students(*, enrollments:student_enrollments(class:classes(name)))')
      .eq('parent_id', parentId);

    const children: LinkedChild[] = (data ?? []).map((sp: any) => {
      const enrollments = sp.student?.enrollments ?? [];
      const activeEnrollment = enrollments.find((e: any) => e.status === 'active') ?? enrollments[0];
      return {
        ...sp,
        student: { ...sp.student, class_name: activeEnrollment?.class?.name ?? '—' },
      };
    });
    setLinkedChildren(children);
    setLoadingChildren(false);
  }, [currentSchool]);

  const toggleExpand = (parentId: string) => {
    if (expandedId === parentId) { setExpandedId(null); return; }
    setExpandedId(parentId);
    fetchLinkedChildren(parentId);
  };

  /* ── Add / Edit ── */
  const openAdd = () => { setForm(emptyForm); setEditingId(null); setModalOpen(true); };
  const openEdit = (p: ParentWithCount) => {
    setForm({
      first_name: p.first_name, last_name: p.last_name,
      email: p.email || '', phone: p.phone || '',
      address: p.address || '', occupation: p.occupation || '',
    });
    setEditingId(p.id);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!currentSchool || !form.first_name.trim() || !form.last_name.trim()) {
      toast.error('First name and last name are required'); return;
    }
    setSaving(true);
    const payload = { ...form, school_id: currentSchool.id };

    if (editingId) {
      const { error } = await supabase.from('parents').update(payload).eq('id', editingId);
      if (error) { toast.error('Failed to update parent'); setSaving(false); return; }
      await createAuditLog({ schoolId: currentSchool.id, action: 'update', entityType: 'parent', entityId: editingId });
      toast.success('Parent updated');
    } else {
      const { data, error } = await supabase.from('parents').insert(payload).select().single();
      if (error) { toast.error('Failed to add parent'); setSaving(false); return; }
      await createAuditLog({ schoolId: currentSchool.id, action: 'create', entityType: 'parent', entityId: data.id });
      toast.success('Parent added');
    }
    setSaving(false);
    setModalOpen(false);
    fetchParents();
  };

  /* ── Archive ── */
  const handleArchive = async () => {
    if (!archiveTarget || !currentSchool) return;
    setArchiving(true);
    const { error } = await supabase.from('parents').update({ status: 'archived' }).eq('id', archiveTarget.id);
    if (error) { toast.error('Failed to archive parent'); setArchiving(false); return; }
    await createAuditLog({ schoolId: currentSchool.id, action: 'archive', entityType: 'parent', entityId: archiveTarget.id });
    toast.success('Parent archived');
    setArchiving(false);
    setArchiveTarget(null);
    fetchParents();
  };

  /* ── Link child ── */
  const searchStudents = async () => {
    if (!currentSchool || !studentSearch.trim()) return;
    setSearchingStudents(true);
    const q = `%${studentSearch.trim()}%`;
    const { data } = await supabase
      .from('students')
      .select('*')
      .eq('school_id', currentSchool.id)
      .eq('status', 'active')
      .or(`first_name.ilike.${q},last_name.ilike.${q},admission_number.ilike.${q}`)
      .limit(10);
    setStudentResults(data ?? []);
    setSearchingStudents(false);
  };

  const handleLink = async () => {
    if (!selectedStudent || !expandedId || !currentSchool) return;
    setLinking(true);
    const { error } = await supabase.from('student_parents').insert({
      student_id: selectedStudent.id,
      parent_id: expandedId,
      relationship: linkRelationship,
      is_primary_contact: false,
    });
    if (error) {
      toast.error(error.message.includes('unique') ? 'This child is already linked' : 'Failed to link child');
      setLinking(false); return;
    }
    await createAuditLog({
      schoolId: currentSchool.id, action: 'link_child', entityType: 'student_parent',
      metadata: { parent_id: expandedId, student_id: selectedStudent.id, relationship: linkRelationship },
    });
    toast.success('Child linked');
    setLinking(false);
    closeLinkModal();
    fetchLinkedChildren(expandedId);
    fetchParents();
  };

  const closeLinkModal = () => {
    setLinkModalOpen(false);
    setStudentSearch('');
    setStudentResults([]);
    setSelectedStudent(null);
    setLinkRelationship('mother');
  };

  /* ── Unlink child ── */
  const handleUnlink = async () => {
    if (!unlinkTarget || !currentSchool || !expandedId) return;
    setUnlinking(true);
    const { error } = await supabase.from('student_parents').delete().eq('id', unlinkTarget.id);
    if (error) { toast.error('Failed to unlink child'); setUnlinking(false); return; }
    await createAuditLog({
      schoolId: currentSchool.id, action: 'unlink_child', entityType: 'student_parent',
      entityId: unlinkTarget.id,
      metadata: { parent_id: expandedId, student_id: unlinkTarget.student_id },
    });
    toast.success('Child unlinked');
    setUnlinking(false);
    setUnlinkTarget(null);
    fetchLinkedChildren(expandedId);
    fetchParents();
  };

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const statusBadge = (s: string) => <Badge color={s === 'active' ? 'success' : 'default'}>{s}</Badge>;

  const ExpandedDetail = ({ parent }: { parent: ParentWithCount }) => (
    <div className="border-t border-slate-100 bg-slate-50 p-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 text-sm">
        {(['email', 'phone', 'address', 'occupation'] as const).map((k) => (
          <div key={k}><span className="text-slate-500 capitalize">{k}:</span>{' '}<span className="font-medium">{parent[k] || '—'}</span></div>
        ))}
      </div>
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-semibold text-slate-700">Linked Children</h4>
          {isAdmin && <Button size="sm" variant="secondary" onClick={() => setLinkModalOpen(true)}><Link2 className="h-3.5 w-3.5" /> Link Child</Button>}
        </div>
        {loadingChildren ? <LoadingSpinner size="sm" /> : linkedChildren.length === 0 ? (
          <p className="text-sm text-slate-400">No linked children.</p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {linkedChildren.map((lc) => (
              <li key={lc.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <div>
                  <span className="font-medium text-slate-800">{lc.student.first_name} {lc.student.last_name}</span>
                  <span className="ml-2 text-slate-400">{lc.student.class_name} · {lc.relationship}</span>
                </div>
                {isAdmin && (
                  <button onClick={() => setUnlinkTarget(lc)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Unlink child">
                    <Unlink className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  if (loading && parents.length === 0) return <LoadingSpinner size="lg" className="py-32" />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Parents</h1>
          <p className="text-sm text-slate-500">{totalCount} total parent{totalCount !== 1 && 's'}</p>
        </div>
        {isAdmin && <Button onClick={openAdd}><Plus className="h-4 w-4" /> Add Parent</Button>}
      </div>

      {/* Filters */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search name, email, or phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2 pl-10 pr-4 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-200"
            />
          </div>
          <Select
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            placeholder="Status"
          />
        </div>
      </Card>

      {/* Content */}
      {parents.length === 0 && !loading ? (
        <EmptyState
          icon={Users}
          title="No parents found"
          description={search || statusFilter ? 'Try adjusting your filters.' : 'Add your first parent to get started.'}
          actionLabel={isAdmin && !search ? 'Add Parent' : undefined}
          onAction={isAdmin && !search ? openAdd : undefined}
        />
      ) : (
        <>
          {/* Desktop Table */}
          <Card padding="none" className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <Th>Name</Th><Th>Email</Th><Th>Phone</Th><Th>Occupation</Th>
                  <Th>Children</Th><Th>Status</Th>
                  {isAdmin && <Th className="text-right">Actions</Th>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {parents.map((p) => (
                  <TableRow
                    key={p.id}
                    className={clsx('cursor-pointer', expandedId === p.id && 'bg-slate-50')}
                  >
                    <Td className="font-medium" onClick={() => toggleExpand(p.id)}>
                      <span className="flex items-center gap-1.5">
                        {expandedId === p.id ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                        {p.first_name} {p.last_name}
                      </span>
                    </Td>
                    <Td onClick={() => toggleExpand(p.id)}>{p.email || '—'}</Td>
                    <Td onClick={() => toggleExpand(p.id)}>{p.phone || '—'}</Td>
                    <Td onClick={() => toggleExpand(p.id)}>{p.occupation || '—'}</Td>
                    <Td onClick={() => toggleExpand(p.id)}>
                      <Badge color="info">{p.child_count}</Badge>
                    </Td>
                    <Td onClick={() => toggleExpand(p.id)}>{statusBadge(p.status)}</Td>
                    {isAdmin && (
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openEdit(p)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-teal-600" title="Edit">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button onClick={() => setArchiveTarget(p)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Archive">
                            <Archive className="h-4 w-4" />
                          </button>
                        </div>
                      </Td>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {expandedId && parents.find((p) => p.id === expandedId) && (
              <ExpandedDetail parent={parents.find((p) => p.id === expandedId)!} />
            )}
          </Card>

          {/* Mobile Cards */}
          <div className="space-y-3 sm:hidden">
            {parents.map((p) => (
              <Card key={p.id} padding="none">
                <div
                  className="flex items-start justify-between p-4 cursor-pointer"
                  onClick={() => toggleExpand(p.id)}
                >
                  <div>
                    <p className="font-semibold text-slate-900">{p.first_name} {p.last_name}</p>
                    {p.phone && <p className="text-sm text-slate-500">{p.phone}</p>}
                    <div className="mt-1 flex items-center gap-2">
                      <Badge color="info">{p.child_count} child{p.child_count !== 1 && 'ren'}</Badge>
                      {statusBadge(p.status)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <>
                        <button onClick={(e) => { e.stopPropagation(); openEdit(p); }} className="rounded-lg p-1.5 text-slate-400 hover:text-teal-600">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); setArchiveTarget(p); }} className="rounded-lg p-1.5 text-slate-400 hover:text-red-600">
                          <Archive className="h-4 w-4" />
                        </button>
                      </>
                    )}
                    {expandedId === p.id ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                  </div>
                </div>
                {expandedId === p.id && <ExpandedDetail parent={p} />}
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">
                Page {page + 1} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  Prev
                </Button>
                <Button size="sm" variant="secondary" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Parent' : 'Add Parent'}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="First Name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required />
            <Input label="Last Name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} required />
          </div>
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <Input label="Occupation" value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSave} loading={saving}>{editingId ? 'Update' : 'Add Parent'}</Button>
          </div>
        </div>
      </Modal>

      {/* Link Child Modal */}
      <Modal open={linkModalOpen} onClose={closeLinkModal} title="Link Child to Parent">
        <div className="space-y-4">
          <div className="flex gap-2">
            <Input label="Search student by name or admission #" value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && searchStudents()} />
            <Button size="sm" className="mt-6" onClick={searchStudents} loading={searchingStudents}>Search</Button>
          </div>
          {studentResults.length > 0 && (
            <ul className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
              {studentResults.map((s) => (
                <li key={s.id} onClick={() => setSelectedStudent(s)} className={clsx('cursor-pointer px-3 py-2 text-sm hover:bg-teal-50', selectedStudent?.id === s.id && 'bg-teal-50 font-medium')}>
                  {s.first_name} {s.last_name} <span className="text-slate-400">{s.admission_number}</span>
                </li>
              ))}
            </ul>
          )}
          {selectedStudent && (
            <>
              <p className="text-sm text-slate-600">Selected: <strong>{selectedStudent.first_name} {selectedStudent.last_name}</strong></p>
              <Select label="Relationship" options={RELATIONSHIPS} value={linkRelationship} onChange={(e) => setLinkRelationship(e.target.value)} />
            </>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" size="sm" onClick={closeLinkModal}>Cancel</Button>
            <Button size="sm" onClick={handleLink} loading={linking} disabled={!selectedStudent}><UserPlus className="h-4 w-4" /> Link</Button>
          </div>
        </div>
      </Modal>

      {/* Archive Confirm */}
      <ConfirmDialog
        open={!!archiveTarget}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        title="Archive Parent"
        description={`Are you sure you want to archive ${archiveTarget?.first_name} ${archiveTarget?.last_name}? They will be hidden from the default list.`}
        confirmLabel="Archive"
        danger
        loading={archiving}
      />

      {/* Unlink Confirm */}
      <ConfirmDialog
        open={!!unlinkTarget}
        onClose={() => setUnlinkTarget(null)}
        onConfirm={handleUnlink}
        title="Unlink Child"
        description={`Remove the link between this parent and ${unlinkTarget?.student?.first_name} ${unlinkTarget?.student?.last_name}?`}
        confirmLabel="Unlink"
        danger
        loading={unlinking}
      />
    </div>
  );
}
