import { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, ChevronDown, ChevronRight, CalendarRange, Star } from 'lucide-react';
import { format, parseISO, isAfter, isBefore, isWithinInterval } from 'date-fns';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  Card, Button, Badge, Input, Select, Modal, EmptyState, LoadingSpinner,
} from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import type { AcademicYear, Term } from '@/types';

interface Props { schoolId: string }

type YearStatus = 'active' | 'completed' | 'upcoming';
type TermStatus = 'active' | 'completed' | 'upcoming';

const STATUS_OPTS = [
  { value: 'active', label: 'Active' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
];

const STATUS_BADGE: Record<string, { color: 'success' | 'default' | 'info'; label: string }> = {
  active: { color: 'success', label: 'Active' },
  completed: { color: 'default', label: 'Completed' },
  upcoming: { color: 'info', label: 'Upcoming' },
};
const statusBadge = (s: string) => {
  const m = STATUS_BADGE[s] || STATUS_BADGE.upcoming;
  return <Badge color={m.color}>{m.label}</Badge>;
};

interface YearWithTerms extends AcademicYear { terms: Term[] }

const emptyYear = { name: '', start_date: '', end_date: '', status: 'upcoming' as YearStatus };
const emptyTerm = { name: '', start_date: '', end_date: '', status: 'upcoming' as TermStatus };

export default function AcademicYearManager({ schoolId }: Props) {
  const [years, setYears] = useState<YearWithTerms[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [yearModal, setYearModal] = useState(false);
  const [yearEdit, setYearEdit] = useState<AcademicYear | null>(null);
  const [yearForm, setYearForm] = useState(emptyYear);
  const [savingYear, setSavingYear] = useState(false);
  const [termModal, setTermModal] = useState(false);
  const [termEdit, setTermEdit] = useState<Term | null>(null);
  const [termParent, setTermParent] = useState<AcademicYear | null>(null);
  const [termForm, setTermForm] = useState(emptyTerm);
  const [savingTerm, setSavingTerm] = useState(false);

  const fetchData = useCallback(async () => {
    setError(null);
    const { data: yData, error: yErr } = await supabase
      .from('academic_years')
      .select('*')
      .eq('school_id', schoolId)
      .order('start_date', { ascending: false });

    if (yErr) { setError('Failed to load academic years'); setLoading(false); return; }

    const { data: tData } = await supabase
      .from('terms')
      .select('*')
      .eq('school_id', schoolId)
      .order('start_date', { ascending: true });

    const terms = tData || [];
    const mapped: YearWithTerms[] = (yData || []).map((y) => ({
      ...y,
      terms: terms.filter((t) => t.academic_year_id === y.id),
    }));
    setYears(mapped);
    setLoading(false);
  }, [schoolId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openAddYear = () => {
    setYearEdit(null);
    setYearForm(emptyYear);
    setYearModal(true);
  };

  const openEditYear = (y: AcademicYear) => {
    setYearEdit(y);
    setYearForm({
      name: y.name,
      start_date: y.start_date,
      end_date: y.end_date,
      status: y.status as YearStatus,
    });
    setYearModal(true);
  };

  const saveYear = async () => {
    const { name, start_date, end_date, status } = yearForm;
    if (!name.trim()) { toast.error('Name is required'); return; }
    if (!start_date || !end_date) { toast.error('Both dates are required'); return; }
    if (!isAfter(parseISO(end_date), parseISO(start_date))) {
      toast.error('End date must be after start date'); return;
    }

    setSavingYear(true);
    const isCurrent = status === 'active';

    // If activating, deactivate others
    if (isCurrent) {
      await supabase
        .from('academic_years')
        .update({ is_current: false, status: 'completed' })
        .eq('school_id', schoolId)
        .eq('is_current', true);
    }

    if (yearEdit) {
      const { error: e } = await supabase
        .from('academic_years')
        .update({ name, start_date, end_date, status, is_current: isCurrent })
        .eq('id', yearEdit.id);
      if (e) { toast.error('Failed to update academic year'); setSavingYear(false); return; }
      await createAuditLog({ schoolId, action: 'update', entityType: 'academic_year', entityId: yearEdit.id, metadata: { name } });
      toast.success('Academic year updated');
    } else {
      const { data: created, error: e } = await supabase
        .from('academic_years')
        .insert({ school_id: schoolId, name, start_date, end_date, status, is_current: isCurrent })
        .select()
        .single();
      if (e || !created) { toast.error('Failed to create academic year'); setSavingYear(false); return; }
      await createAuditLog({ schoolId, action: 'create', entityType: 'academic_year', entityId: created.id, metadata: { name } });
      setExpanded((p) => ({ ...p, [created.id]: true }));
      toast.success('Academic year created');
    }

    setSavingYear(false);
    setYearModal(false);
    fetchData();
  };

  const openAddTerm = (parent: AcademicYear) => {
    setTermParent(parent);
    setTermEdit(null);
    setTermForm(emptyTerm);
    setTermModal(true);
  };

  const openEditTerm = (t: Term, parent: AcademicYear) => {
    setTermParent(parent);
    setTermEdit(t);
    setTermForm({
      name: t.name,
      start_date: t.start_date,
      end_date: t.end_date,
      status: t.status as TermStatus,
    });
    setTermModal(true);
  };

  const saveTerm = async () => {
    if (!termParent) return;
    const { name, start_date, end_date, status } = termForm;
    if (!name.trim()) { toast.error('Term name is required'); return; }
    if (!start_date || !end_date) { toast.error('Both dates are required'); return; }
    if (!isAfter(parseISO(end_date), parseISO(start_date))) {
      toast.error('End date must be after start date'); return;
    }

    const parentStart = parseISO(termParent.start_date);
    const parentEnd = parseISO(termParent.end_date);
    if (!isWithinInterval(parseISO(start_date), { start: parentStart, end: parentEnd }) ||
        !isWithinInterval(parseISO(end_date), { start: parentStart, end: parentEnd })) {
      toast.error('Term dates must fall within the academic year'); return;
    }

    const siblings = years.find((y) => y.id === termParent.id)?.terms || [];
    const overlaps = siblings.some((t) => {
      if (termEdit && t.id === termEdit.id) return false;
      const tStart = parseISO(t.start_date);
      const tEnd = parseISO(t.end_date);
      return !(isAfter(parseISO(start_date), tEnd) || isBefore(parseISO(end_date), tStart));
    });
    if (overlaps) { toast.error('Term dates overlap with another term'); return; }

    setSavingTerm(true);
    const isCurrent = status === 'active';

    if (isCurrent) {
      await supabase
        .from('terms')
        .update({ is_current: false, status: 'completed' })
        .eq('academic_year_id', termParent.id)
        .eq('is_current', true);
    }

    if (termEdit) {
      const { error: e } = await supabase
        .from('terms')
        .update({ name, start_date, end_date, status, is_current: isCurrent })
        .eq('id', termEdit.id);
      if (e) { toast.error('Failed to update term'); setSavingTerm(false); return; }
      await createAuditLog({ schoolId, action: 'update', entityType: 'term', entityId: termEdit.id, metadata: { name } });
      toast.success('Term updated');
    } else {
      const { data: created, error: e } = await supabase
        .from('terms')
        .insert({ school_id: schoolId, academic_year_id: termParent.id, name, start_date, end_date, status, is_current: isCurrent })
        .select()
        .single();
      if (e || !created) { toast.error('Failed to create term'); setSavingTerm(false); return; }
      await createAuditLog({ schoolId, action: 'create', entityType: 'term', entityId: created.id, metadata: { name } });
      toast.success('Term created');
    }

    setSavingTerm(false);
    setTermModal(false);
    fetchData();
  };

  const toggle = (id: string) => setExpanded((p) => ({ ...p, [id]: !p[id] }));

  if (loading) return <LoadingSpinner size="lg" className="py-24" />;
  if (error) return (
    <Card className="text-center">
      <p className="text-sm text-red-600">{error}</p>
      <Button variant="ghost" size="sm" className="mt-3" onClick={() => { setLoading(true); fetchData(); }}>
        Retry
      </Button>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Academic Years</h2>
          <p className="text-sm text-slate-500">Manage academic years and their terms</p>
        </div>
        <Button size="sm" onClick={openAddYear}><Plus className="h-4 w-4" /> Add Year</Button>
      </div>

      {years.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="No academic years"
          description="Create your first academic year to start managing terms and enrollments."
          actionLabel="Add Academic Year"
          onAction={openAddYear}
        />
      ) : (
        <div className="space-y-3">
          {years.map((y) => (
            <Card key={y.id} padding="none" className="overflow-hidden">
              {/* Year header */}
              <button
                className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50 transition-colors"
                onClick={() => toggle(y.id)}
              >
                {expanded[y.id]
                  ? <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  : <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900">{y.name}</span>
                    {statusBadge(y.status)}
                    {y.is_current && (
                      <Badge color="success">
                        <Star className="mr-0.5 h-3 w-3" /> Current
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {format(parseISO(y.start_date), 'dd MMM yyyy')} – {format(parseISO(y.end_date), 'dd MMM yyyy')}
                    <span className="ml-2 text-slate-400">·</span>
                    <span className="ml-2">{y.terms.length} term{y.terms.length !== 1 ? 's' : ''}</span>
                  </p>
                </div>
                <Button
                  variant="ghost" size="sm"
                  onClick={(e) => { e.stopPropagation(); openEditYear(y); }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              </button>

              {/* Expanded terms */}
              {expanded[y.id] && (
                <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-sm font-medium text-slate-700">Terms</h4>
                    <Button variant="secondary" size="sm" onClick={() => openAddTerm(y)}>
                      <Plus className="h-3.5 w-3.5" /> Add Term
                    </Button>
                  </div>
                  {y.terms.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-400">No terms yet — add one above.</p>
                  ) : (
                    <div className="space-y-2">
                      {y.terms.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium text-slate-800">{t.name}</span>
                              {statusBadge(t.status)}
                              {t.is_current && (
                                <Badge color="success">
                                  <Star className="mr-0.5 h-3 w-3" /> Current
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {format(parseISO(t.start_date), 'dd MMM yyyy')} – {format(parseISO(t.end_date), 'dd MMM yyyy')}
                            </p>
                          </div>
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => openEditTerm(t, y)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Year Modal */}
      <Modal open={yearModal} onClose={() => setYearModal(false)} title={yearEdit ? 'Edit Academic Year' : 'New Academic Year'}>
        <div className="space-y-4">
          <Input label="Name" placeholder="e.g. 2025" value={yearForm.name} onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start Date" type="date" value={yearForm.start_date} onChange={(e) => setYearForm({ ...yearForm, start_date: e.target.value })} required />
            <Input label="End Date" type="date" value={yearForm.end_date} onChange={(e) => setYearForm({ ...yearForm, end_date: e.target.value })} required />
          </div>
          <Select label="Status" value={yearForm.status} onChange={(e) => setYearForm({ ...yearForm, status: e.target.value as YearStatus })} options={STATUS_OPTS} />
          {yearForm.status === 'active' && <p className="text-xs text-amber-600">Setting to Active will mark this as the current year and deactivate others.</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setYearModal(false)}>Cancel</Button>
            <Button size="sm" onClick={saveYear} loading={savingYear}>{yearEdit ? 'Update' : 'Create'}</Button>
          </div>
        </div>
      </Modal>

      {/* Term Modal */}
      <Modal open={termModal} onClose={() => setTermModal(false)} title={termEdit ? 'Edit Term' : 'New Term'}>
        {termParent && (
          <p className="mb-4 text-xs text-slate-500">
            Year: <span className="font-medium text-slate-700">{termParent.name}</span>{' '}({format(parseISO(termParent.start_date), 'dd MMM yyyy')} – {format(parseISO(termParent.end_date), 'dd MMM yyyy')})
          </p>
        )}
        <div className="space-y-4">
          <Input label="Term Name" placeholder="e.g. Term 1" value={termForm.name} onChange={(e) => setTermForm({ ...termForm, name: e.target.value })} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start Date" type="date" value={termForm.start_date} onChange={(e) => setTermForm({ ...termForm, start_date: e.target.value })} required />
            <Input label="End Date" type="date" value={termForm.end_date} onChange={(e) => setTermForm({ ...termForm, end_date: e.target.value })} required />
          </div>
          <Select label="Status" value={termForm.status} onChange={(e) => setTermForm({ ...termForm, status: e.target.value as TermStatus })} options={STATUS_OPTS} />
          {termForm.status === 'active' && <p className="text-xs text-amber-600">Setting to Active will mark this as the current term and deactivate others in this year.</p>}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setTermModal(false)}>Cancel</Button>
            <Button size="sm" onClick={saveTerm} loading={savingTerm}>{termEdit ? 'Update' : 'Create'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
