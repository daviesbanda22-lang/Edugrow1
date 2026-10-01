import { useEffect, useState } from 'react';
import { Plus, Search, ToggleLeft, ToggleRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { Table, TableHeader, TableBody, TableRow, Th, Td, TableEmpty } from '@/components/ui/Table';
import type { FeeType } from '@/types';

interface TypeUsage extends FeeType { usage: number }

export function FeeTypesPage() {
  const { currentSchool } = useAuth();
  const schoolId = currentSchool?.id;
  const [items, setItems] = useState<TypeUsage[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeeType | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!schoolId) return;
    load();
  }, [schoolId]);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('fee_types').select('*').eq('school_id', schoolId!).order('name');
    if (data) {
      const usageMap = new Map<string, number>();
      const { data: fsData } = await supabase.from('fee_structures').select('fee_type_id').in('fee_type_id', data.map(d=>d.id));
      (fsData ?? []).forEach((r) => usageMap.set(r.fee_type_id, (usageMap.get(r.fee_type_id) ?? 0) + 1));
      setItems(data.map((r) => ({ ...r, usage: usageMap.get(r.id) ?? 0 })) as TypeUsage[]);
    }
    setLoading(false);
  }

  function openModal(existing?: FeeType) {
    setEditing(existing ?? null);
    setName(existing?.name ?? '');
    setDescription(existing?.description ?? '');
    setModalOpen(true);
  }

  async function save() {
    if (!name.trim()) { toast.error('Name is required'); return; }
    setSaving(true);

    const { data: existing } = await supabase
      .from('fee_types')
      .select('id')
      .eq('school_id', schoolId!)
      .eq('name', name.trim())
      .eq('status', 'active')
      .neq('id', editing?.id ?? '');
    if (existing && existing.length > 0) {
      toast.error('A fee type with that name already exists');
      setSaving(false);
      return;
    }

    const payload = { name: name.trim(), description: description.trim() || null, status: 'active' as const };
    const now = new Date().toISOString();

    if (editing) {
      await supabase.from('fee_types').update(payload).eq('id', editing.id);
      await createAuditLog({ schoolId, action: 'fee_type.updated', entityType: 'fee_type', entityId: editing.id, metadata: payload });
      toast.success('Fee type updated');
    } else {
      const { data } = await supabase.from('fee_types').insert({ ...payload, school_id: schoolId!, created_at: now, updated_at: now }).select('id').single();
      await createAuditLog({ schoolId, action: 'fee_type.created', entityType: 'fee_type', entityId: data?.id, metadata: payload });
      toast.success('Fee type created');
    }
    setSaving(false);
    setModalOpen(false);
    load();
  }

  async function toggle(item: TypeUsage) {
    const next = item.status === 'active' ? 'inactive' : 'active';
    await supabase.from('fee_types').update({ status: next }).eq('id', item.id);
    toast.success(`Fee type ${next === 'active' ? 'activated' : 'deactivated'}`);
    load();
  }

  const filtered = items.filter((it) => it.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Fee Types</h1>
        <Button size="sm" onClick={() => openModal()}>
          <Plus className="h-4 w-4" /> Add Fee Type
        </Button>
      </div>
      <div className="mb-4 max-w-sm">
        <Input placeholder="Search fee types..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <Card>
        {loading ? (
          <EmptyState icon={Search} title="Loading..." />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title="No fee types yet" description="Create your first fee type to get started." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <Th>Name</Th>
                <Th>Description</Th>
                <Th>Usage</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((ft) => (
                <TableRow key={ft.id}>
                  <Td className="font-medium">{ft.name}</Td>
                  <Td className="max-w-xs truncate">{ft.description ?? '--'}</Td>
                  <Td>{ft.usage} structure(s)</Td>
                  <Td><Badge color={ft.status === 'active' ? 'success' : 'default'}>{ft.status}</Badge></Td>
                  <Td>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => openModal(ft)}>Edit</Button>
                      <Button variant="ghost" size="sm" onClick={() => toggle(ft)}>
                        {ft.status === 'active' ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                      </Button>
                    </div>
                  </Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Fee Type' : 'Add Fee Type'}>
        <div className="space-y-4">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={save} loading={saving}>Save</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
