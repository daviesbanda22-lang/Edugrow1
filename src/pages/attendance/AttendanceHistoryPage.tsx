import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { ATTENDANCE_STATUSES } from '@/lib/constants';
import type { AttendanceRecord, SchoolClass, Term } from '@/types';
import {
  Card,
  Button,
  Badge,
  Input,
  Select,
  LoadingSpinner,
  EmptyState,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  Th,
  Td,
  TableEmpty,
} from '@/components/ui';
import {
  CalendarDays,
  Filter,
  ChevronLeft,
  ChevronRight,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  ClipboardList,
} from 'lucide-react';
import { format } from 'date-fns';
import clsx from 'clsx';

/* ── Constants ───────────────────────────────────── */

const PAGE_SIZE = 25;

const STATUS_BADGE_COLOR: Record<string, 'success' | 'danger' | 'warning' | 'info' | 'default'> = {
  present: 'success',
  absent: 'danger',
  late: 'warning',
  excused: 'info',
};

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Statuses' },
  ...ATTENDANCE_STATUSES.map((s) => ({ value: s.value, label: s.label })),
];

/* ── Types ───────────────────────────────────────── */

interface AttendanceRow extends AttendanceRecord {
  student?: { first_name: string; last_name: string; admission_number: string };
  class?: { name: string };
}

interface SummaryCounts {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
}

/* ── Component ───────────────────────────────────── */

export default function AttendanceHistoryPage() {
  const { currentSchool, currentRole, profile } = useAuth();
  const schoolId = currentSchool?.id;
  const isAdmin = currentRole === 'school_admin' || currentRole === 'super_admin';
  const isTeacher = currentRole === 'teacher';
  const isParent = currentRole === 'parent';

  const [searchParams, setSearchParams] = useSearchParams();

  /* ── Filter state ──────────────────────────────── */
  const [startDate, setStartDate] = useState(searchParams.get('start') || '');
  const [endDate, setEndDate] = useState(searchParams.get('end') || '');
  const [classFilter, setClassFilter] = useState(searchParams.get('class') || '');
  const [studentSearch, setStudentSearch] = useState(searchParams.get('student') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [termFilter, setTermFilter] = useState(searchParams.get('term') || '');

  /* ── Data state ────────────────────────────────── */
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [summary, setSummary] = useState<SummaryCounts>({ total: 0, present: 0, absent: 0, late: 0, excused: 0 });
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [initializing, setInitializing] = useState(true);

  /* ── Scoped IDs for teacher / parent ───────────── */
  const [scopedClassIds, setScopedClassIds] = useState<string[] | null>(null);
  const [scopedStudentIds, setScopedStudentIds] = useState<string[] | null>(null);
  const [scopeEmpty, setScopeEmpty] = useState<'no_classes' | 'no_children' | null>(null);

  /* ── Load dropdown data & scope ────────────────── */
  useEffect(() => {
    if (!schoolId || !profile) return;

    async function init() {
      setInitializing(true);
      setScopeEmpty(null);

      // Load terms
      const { data: termsData } = await supabase
        .from('terms')
        .select('*')
        .eq('school_id', schoolId)
        .order('start_date', { ascending: false });

      setTerms(termsData || []);

      // Resolve role-based scope
      if (isTeacher) {
        // Find teacher record by user_id, then get assigned class_ids
        const { data: teacher } = await supabase
          .from('teachers')
          .select('id')
          .eq('school_id', schoolId)
          .eq('user_id', profile!.id)
          .maybeSingle();

        if (!teacher) {
          setScopeEmpty('no_classes');
          setScopedClassIds([]);
          setClasses([]);
          setInitializing(false);
          return;
        }

        const { data: ct } = await supabase
          .from('class_teachers')
          .select('class_id')
          .eq('teacher_id', teacher.id);

        const classIds = (ct || []).map((r) => r.class_id);

        if (classIds.length === 0) {
          setScopeEmpty('no_classes');
          setScopedClassIds([]);
          setClasses([]);
          setInitializing(false);
          return;
        }

        setScopedClassIds(classIds);

        const { data: classesData } = await supabase
          .from('classes')
          .select('*')
          .in('id', classIds)
          .order('name');

        setClasses(classesData || []);
      } else if (isParent) {
        // Find parent record, then get linked student_ids
        const { data: parent } = await supabase
          .from('parents')
          .select('id')
          .eq('school_id', schoolId)
          .eq('user_id', profile!.id)
          .maybeSingle();

        if (!parent) {
          setScopeEmpty('no_children');
          setScopedStudentIds([]);
          setInitializing(false);
          return;
        }

        const { data: sp } = await supabase
          .from('student_parents')
          .select('student_id')
          .eq('parent_id', parent.id);

        const studentIds = (sp || []).map((r) => r.student_id);

        if (studentIds.length === 0) {
          setScopeEmpty('no_children');
          setScopedStudentIds([]);
          setInitializing(false);
          return;
        }

        setScopedStudentIds(studentIds);
        // Parents don't see classes dropdown
        setClasses([]);
      } else {
        // Admin: load all classes
        const { data: classesData } = await supabase
          .from('classes')
          .select('*')
          .eq('school_id', schoolId)
          .order('name');

        setClasses(classesData || []);
        setScopedClassIds(null);
        setScopedStudentIds(null);
      }

      setInitializing(false);
    }

    init();
  }, [schoolId, profile, isTeacher, isParent, isAdmin]);

  /* ── Build a shared filter builder ─────────────── */
  const applyFilters = useCallback(
    (query: any) => {
      query = query.eq('school_id', schoolId);

      // Role scoping
      if (scopedClassIds !== null && scopedClassIds.length > 0) {
        query = query.in('class_id', scopedClassIds);
      }
      if (scopedStudentIds !== null && scopedStudentIds.length > 0) {
        query = query.in('student_id', scopedStudentIds);
      }

      // User filters
      if (startDate) query = query.gte('date', startDate);
      if (endDate) query = query.lte('date', endDate);
      if (classFilter) query = query.eq('class_id', classFilter);
      if (statusFilter) query = query.eq('status', statusFilter);
      if (termFilter) query = query.eq('term_id', termFilter);

      return query;
    },
    [schoolId, scopedClassIds, scopedStudentIds, startDate, endDate, classFilter, statusFilter, termFilter],
  );

  /* ── Fetch records + summary ───────────────────── */
  const fetchRecords = useCallback(async () => {
    if (!schoolId || initializing) return;

    // If scope resolved to empty, don't query
    if (scopeEmpty) {
      setRecords([]);
      setTotalCount(0);
      setSummary({ total: 0, present: 0, absent: 0, late: 0, excused: 0 });
      setLoading(false);
      return;
    }

    setLoading(true);

    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    // Main query
    let query = supabase
      .from('attendance_records')
      .select('*, student:students(first_name, last_name, admission_number), class:classes(name)', {
        count: 'exact',
      });

    query = applyFilters(query);

    // Student name search — filter on the joined student fields
    if (studentSearch.trim()) {
      const term = `%${studentSearch.trim()}%`;
      query = query.or(`first_name.ilike.${term},last_name.ilike.${term}`, {
        referencedTable: 'students',
      });
    }

    query = query
      .order('date', { ascending: false })
      .order('last_name', { referencedTable: 'students', ascending: true })
      .range(from, to);

    const { data, count, error } = await query;

    if (!error) {
      setRecords((data as AttendanceRow[]) || []);
      setTotalCount(count || 0);
    } else {
      setRecords([]);
      setTotalCount(0);
    }

    // Summary counts query (separate to avoid loading all records)
    const statusCounts: SummaryCounts = { total: 0, present: 0, absent: 0, late: 0, excused: 0 };

    for (const s of ['present', 'absent', 'late', 'excused'] as const) {
      let cq = supabase
        .from('attendance_records')
        .select('id', { count: 'exact', head: true });

      cq = applyFilters(cq);
      cq = cq.eq('status', s);

      if (studentSearch.trim()) {
        // For summary we can't easily filter by joined name, so we skip student search in summary
        // unless we have scoped student IDs already — acceptable tradeoff
      }

      const { count: c } = await cq;
      statusCounts[s] = c || 0;
    }

    statusCounts.total = statusCounts.present + statusCounts.absent + statusCounts.late + statusCounts.excused;
    setSummary(statusCounts);
    setLoading(false);
  }, [schoolId, initializing, scopeEmpty, page, applyFilters, studentSearch]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  /* ── Sync filters to URL params ────────────────── */
  useEffect(() => {
    const params: Record<string, string> = {};
    if (startDate) params.start = startDate;
    if (endDate) params.end = endDate;
    if (classFilter) params.class = classFilter;
    if (studentSearch) params.student = studentSearch;
    if (statusFilter) params.status = statusFilter;
    if (termFilter) params.term = termFilter;
    setSearchParams(params, { replace: true });
  }, [startDate, endDate, classFilter, studentSearch, statusFilter, termFilter, setSearchParams]);

  /* ── Reset page when filters change ────────────── */
  useEffect(() => {
    setPage(1);
  }, [startDate, endDate, classFilter, studentSearch, statusFilter, termFilter]);

  /* ── Helpers ───────────────────────────────────── */
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const showFrom = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const showTo = Math.min(page * PAGE_SIZE, totalCount);

  function pct(n: number) {
    if (summary.total === 0) return '0';
    return ((n / summary.total) * 100).toFixed(1);
  }

  function formatDate(d: string) {
    try {
      return format(new Date(d), 'dd MMM yyyy');
    } catch {
      return d;
    }
  }

  const classOptions = [
    { value: '', label: 'All Classes' },
    ...classes.map((c) => ({ value: c.id, label: c.name })),
  ];

  const termOptions = [
    { value: '', label: 'All Terms' },
    ...terms.map((t) => ({ value: t.id, label: t.name })),
  ];

  /* ── Scope-level empty states ──────────────────── */
  if (initializing) {
    return <LoadingSpinner size="lg" className="py-32" />;
  }

  if (scopeEmpty === 'no_classes') {
    return (
      <EmptyState
        icon={ClipboardList}
        title="No Classes Assigned"
        description="You haven't been assigned to any classes yet. Please contact your school administrator."
      />
    );
  }

  if (scopeEmpty === 'no_children') {
    return (
      <EmptyState
        icon={Users}
        title="No Children Linked"
        description="Your account isn't linked to any students yet. Please contact your school administrator."
      />
    );
  }

  /* ── Render ────────────────────────────────────── */
  return (
    <div className="space-y-6">
      {/* ── Page header ────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Attendance History</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isParent
            ? "View your children's attendance records"
            : 'Browse and filter attendance records'}
        </p>
      </div>

      {/* ── Summary stats bar ──────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <SummaryCard
          icon={CalendarDays}
          label="Total Records"
          value={summary.total}
          accent="bg-slate-100 text-slate-600"
        />
        <SummaryCard
          icon={CheckCircle2}
          label="Present"
          value={summary.present}
          sub={`${pct(summary.present)}%`}
          accent="bg-emerald-100 text-emerald-600"
        />
        <SummaryCard
          icon={XCircle}
          label="Absent"
          value={summary.absent}
          sub={`${pct(summary.absent)}%`}
          accent="bg-red-100 text-red-600"
        />
        <SummaryCard
          icon={Clock}
          label="Late"
          value={summary.late}
          sub={`${pct(summary.late)}%`}
          accent="bg-amber-100 text-amber-600"
        />
        <SummaryCard
          icon={ShieldCheck}
          label="Excused"
          value={summary.excused}
          sub={`${pct(summary.excused)}%`}
          accent="bg-sky-100 text-sky-600"
        />
      </div>

      {/* ── Filters ────────────────────────────────── */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-700">
          <Filter className="h-4 w-4" />
          Filters
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Input
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />

          {/* Class dropdown — hidden for parents */}
          {!isParent && (
            <Select
              label="Class"
              options={classOptions}
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
            />
          )}

          {/* Student search — hidden for parents */}
          {!isParent && (
            <Input
              label="Student Name"
              placeholder="Search by name…"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
            />
          )}

          <Select
            label="Status"
            options={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          />

          <Select
            label="Term"
            options={termOptions}
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
          />
        </div>
      </Card>

      {/* ── Data area ──────────────────────────────── */}
      {loading ? (
        <LoadingSpinner size="lg" className="py-20" />
      ) : records.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No Records Found"
          description="No attendance records match your current filters. Try adjusting the date range or other filters."
        />
      ) : (
        <>
          {/* ── Desktop table ────────────────────────── */}
          <Card padding="none" className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <Th>Date</Th>
                  <Th>Student</Th>
                  <Th>Admission #</Th>
                  <Th>Class</Th>
                  <Th>Status</Th>
                  <Th>Notes</Th>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((r) => (
                  <TableRow key={r.id}>
                    <Td className="whitespace-nowrap">{formatDate(r.date)}</Td>
                    <Td className="font-medium">
                      {r.student
                        ? `${r.student.first_name} ${r.student.last_name}`
                        : '—'}
                    </Td>
                    <Td className="text-slate-500">
                      {r.student?.admission_number || '—'}
                    </Td>
                    <Td>{r.class?.name || '—'}</Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td className="max-w-[200px] truncate text-slate-500">
                      {r.notes || '—'}
                    </Td>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* ── Mobile card list ─────────────────────── */}
          <div className="space-y-3 md:hidden">
            {records.map((r) => (
              <Card key={r.id} padding="sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">
                      {r.student
                        ? `${r.student.first_name} ${r.student.last_name}`
                        : '—'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {r.student?.admission_number || '—'}
                      {r.class?.name ? ` · ${r.class.name}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>

                <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {formatDate(r.date)}
                  </span>
                </div>

                {r.notes && (
                  <p className="mt-2 text-xs text-slate-500 line-clamp-2">
                    {r.notes}
                  </p>
                )}
              </Card>
            ))}
          </div>

          {/* ── Pagination ───────────────────────────── */}
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-slate-500">
              Showing{' '}
              <span className="font-medium text-slate-700">
                {showFrom}–{showTo}
              </span>{' '}
              of{' '}
              <span className="font-medium text-slate-700">{totalCount}</span>
            </p>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="min-w-[4rem] text-center text-sm text-slate-600">
                {page} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ── Sub-components ──────────────────────────────── */

function StatusBadge({ status }: { status: string }) {
  const info = ATTENDANCE_STATUSES.find((s) => s.value === status);
  return (
    <Badge color={STATUS_BADGE_COLOR[status] || 'default'}>
      {info?.label || status}
    </Badge>
  );
}

interface SummaryCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  sub?: string;
  accent: string;
}

function SummaryCard({ icon: Icon, label, value, sub, accent }: SummaryCardProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', accent)}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-lg font-bold text-slate-900 leading-tight">
          {value.toLocaleString()}
          {sub && (
            <span className="ml-1 text-xs font-normal text-slate-400">{sub}</span>
          )}
        </p>
      </div>
    </div>
  );
}
