import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format, parseISO, isValid } from 'date-fns';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Loader2,
  MessageSquare,
  Save,
  Users,
  X,
} from 'lucide-react';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { createAuditLog } from '@/lib/audit';
import {
  Button,
  Card,
  Badge,
  LoadingSpinner,
  Select,
  EmptyState,
} from '@/components/ui';
import { ATTENDANCE_STATUSES } from '@/lib/constants';
import type {
  AttendanceRecord,
  SchoolClass,
  Student,
  Term,
} from '@/types';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

interface EnrolledStudent extends Student {
  enrollment_id: string;
}

interface StudentAttendanceState {
  student: EnrolledStudent;
  status: AttendanceStatus | null;
  originalStatus: AttendanceStatus | null;
  notes: string;
  originalNotes: string;
  existingRecordId: string | null;
}

/* ------------------------------------------------------------------ */
/*  Status color helpers                                               */
/* ------------------------------------------------------------------ */

const STATUS_STYLES: Record<
  AttendanceStatus,
  { filled: string; outline: string; dot: string; letter: string }
> = {
  present: {
    filled: 'bg-emerald-500 text-white border-emerald-500',
    outline:
      'bg-white text-emerald-600 border-emerald-300 hover:bg-emerald-50',
    dot: 'bg-emerald-500',
    letter: 'P',
  },
  absent: {
    filled: 'bg-red-500 text-white border-red-500',
    outline: 'bg-white text-red-600 border-red-300 hover:bg-red-50',
    dot: 'bg-red-500',
    letter: 'A',
  },
  late: {
    filled: 'bg-amber-500 text-white border-amber-500',
    outline: 'bg-white text-amber-600 border-amber-300 hover:bg-amber-50',
    dot: 'bg-amber-500',
    letter: 'L',
  },
  excused: {
    filled: 'bg-sky-500 text-white border-sky-500',
    outline: 'bg-white text-sky-600 border-sky-300 hover:bg-sky-50',
    dot: 'bg-sky-500',
    letter: 'E',
  },
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function AttendanceMarkingPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { currentSchool, currentRole, profile } = useAuth();
  const schoolId = currentSchool?.id;

  /* ---------- URL params ---------- */
  const urlClassId = searchParams.get('classId') ?? '';
  const urlDateStr = searchParams.get('date') ?? '';
  const urlDate =
    urlDateStr && isValid(parseISO(urlDateStr))
      ? urlDateStr
      : format(new Date(), 'yyyy-MM-dd');

  /* ---------- Top-level state ---------- */
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState(urlClassId);
  const [selectedDate, setSelectedDate] = useState(urlDate);
  const [currentTerm, setCurrentTerm] = useState<Term | null>(null);
  const [noTermFound, setNoTermFound] = useState(false);

  const [rows, setRows] = useState<StudentAttendanceState[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Track which student row has the notes field open */
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  /* Ref to avoid stale closure in beforeunload */
  const hasUnsavedRef = useRef(false);

  /* ---------- Derived ---------- */
  const hasUnsaved = useMemo(
    () =>
      rows.some(
        (r) =>
          r.status !== r.originalStatus || r.notes !== r.originalNotes,
      ),
    [rows],
  );

  useEffect(() => {
    hasUnsavedRef.current = hasUnsaved;
  }, [hasUnsaved]);

  const summary = useMemo(() => {
    const counts: Record<AttendanceStatus | 'unmarked', number> = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      unmarked: 0,
    };
    for (const r of rows) {
      if (r.status) counts[r.status]++;
      else counts.unmarked++;
    }
    return counts;
  }, [rows]);

  const totalStudents = rows.length;
  const markedCount = totalStudents - summary.unmarked;
  const completionPct =
    totalStudents > 0 ? Math.round((markedCount / totalStudents) * 100) : 0;

  /* ---------- Warn on leave ---------- */
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsavedRef.current) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  /* ---------- Load current term ---------- */
  useEffect(() => {
    if (!schoolId) return;

    let cancelled = false;
    (async () => {
      const { data, error: err } = await supabase
        .from('terms')
        .select('*')
        .eq('school_id', schoolId)
        .eq('is_current', true)
        .maybeSingle();

      if (cancelled) return;
      if (err) {
        setError('Failed to load current term.');
        return;
      }
      if (!data) {
        setNoTermFound(true);
        setLoadingClasses(false);
        return;
      }
      setCurrentTerm(data as Term);
    })();

    return () => {
      cancelled = true;
    };
  }, [schoolId]);

  /* ---------- Load classes ---------- */
  useEffect(() => {
    if (!schoolId || !currentTerm) return;

    let cancelled = false;
    (async () => {
      setLoadingClasses(true);
      setError(null);

      try {
        let classData: SchoolClass[] = [];

        if (currentRole === 'admin' || currentRole === 'school_admin') {
          // Admin: all active classes for the school
          const { data, error: err } = await supabase
            .from('classes')
            .select('*')
            .eq('school_id', schoolId)
            .eq('academic_year_id', currentTerm.academic_year_id)
            .eq('status', 'active')
            .order('name');

          if (err) throw err;
          classData = (data ?? []) as SchoolClass[];
        } else {
          // Teacher: only assigned classes
          // 1. Find teacher record via user_id
          const { data: teacherData, error: tErr } = await supabase
            .from('teachers')
            .select('id')
            .eq('school_id', schoolId)
            .eq('user_id', profile?.id)
            .eq('status', 'active')
            .maybeSingle();

          if (tErr) throw tErr;
          if (!teacherData) {
            if (!cancelled) setClasses([]);
            return;
          }

          // 2. Get class IDs from class_teachers
          const { data: ctData, error: ctErr } = await supabase
            .from('class_teachers')
            .select('class_id')
            .eq('teacher_id', teacherData.id);

          if (ctErr) throw ctErr;
          const classIds = (ctData ?? []).map(
            (ct: { class_id: string }) => ct.class_id,
          );

          if (classIds.length === 0) {
            if (!cancelled) setClasses([]);
            return;
          }

          // 3. Fetch those classes
          const { data: cData, error: cErr } = await supabase
            .from('classes')
            .select('*')
            .in('id', classIds)
            .eq('school_id', schoolId)
            .eq('academic_year_id', currentTerm.academic_year_id)
            .eq('status', 'active')
            .order('name');

          if (cErr) throw cErr;
          classData = (cData ?? []) as SchoolClass[];
        }

        if (!cancelled) {
          setClasses(classData);

          // If URL has a valid classId that exists in the list, keep it
          if (
            urlClassId &&
            classData.some((c) => c.id === urlClassId)
          ) {
            setSelectedClassId(urlClassId);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError('Failed to load classes. Please try again.');
          console.error('Error loading classes:', err);
        }
      } finally {
        if (!cancelled) setLoadingClasses(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [schoolId, currentTerm, currentRole, profile?.id, urlClassId]);

  /* ---------- Load students & attendance ---------- */
  const loadStudentsAndAttendance = useCallback(
    async (classId: string, date: string, termId: string) => {
      if (!schoolId) return;

      setLoadingStudents(true);
      setError(null);
      setRows([]);

      try {
        // 1. Enrolled students for the class in the current term
        const { data: enrollments, error: enErr } = await supabase
          .from('student_enrollments')
          .select(
            `
            id,
            student_id,
            students!inner (
              id,
              school_id,
              admission_number,
              first_name,
              last_name,
              avatar_url,
              status
            )
          `,
          )
          .eq('school_id', schoolId)
          .eq('class_id', classId)
          .eq('term_id', termId)
          .eq('status', 'active');

        if (enErr) throw enErr;

        if (!enrollments || enrollments.length === 0) {
          setRows([]);
          setLoadingStudents(false);
          return;
        }

        // Flatten and sort
        const students: (EnrolledStudent & { enrollment_id: string })[] =
          (enrollments as any[])
            .map((e) => ({
              ...(e.students as Student),
              enrollment_id: e.id as string,
            }))
            .filter((s) => s.status === 'active')
            .sort((a, b) => {
              const lastCmp = a.last_name.localeCompare(b.last_name);
              return lastCmp !== 0
                ? lastCmp
                : a.first_name.localeCompare(b.first_name);
            });

        const studentIds = students.map((s) => s.id);

        // 2. Existing attendance records for these students on this date
        const { data: existingRecords, error: arErr } = await supabase
          .from('attendance_records')
          .select('*')
          .eq('school_id', schoolId)
          .eq('class_id', classId)
          .eq('date', date)
          .in('student_id', studentIds);

        if (arErr) throw arErr;

        const recordMap = new Map<string, AttendanceRecord>();
        for (const rec of (existingRecords ?? []) as AttendanceRecord[]) {
          recordMap.set(rec.student_id, rec);
        }

        // 3. Build row state
        const newRows: StudentAttendanceState[] = students.map((student) => {
          const existing = recordMap.get(student.id);
          const status = (existing?.status as AttendanceStatus) ?? null;
          const notes = existing?.notes ?? '';
          return {
            student,
            status,
            originalStatus: status,
            notes,
            originalNotes: notes,
            existingRecordId: existing?.id ?? null,
          };
        });

        setRows(newRows);
      } catch (err) {
        setError('Failed to load student data. Please try again.');
        console.error('Error loading students:', err);
      } finally {
        setLoadingStudents(false);
      }
    },
    [schoolId],
  );

  useEffect(() => {
    if (selectedClassId && selectedDate && currentTerm) {
      loadStudentsAndAttendance(
        selectedClassId,
        selectedDate,
        currentTerm.id,
      );
    }
  }, [selectedClassId, selectedDate, currentTerm, loadStudentsAndAttendance]);

  /* ---------- Update URL params ---------- */
  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedClassId) params.set('classId', selectedClassId);
    if (selectedDate) params.set('date', selectedDate);
    setSearchParams(params, { replace: true });
  }, [selectedClassId, selectedDate, setSearchParams]);

  /* ---------- Handlers ---------- */
  const setStudentStatus = (
    studentId: string,
    status: AttendanceStatus,
  ) => {
    setRows((prev) =>
      prev.map((r) =>
        r.student.id === studentId ? { ...r, status } : r,
      ),
    );
  };

  const setStudentNotes = (studentId: string, notes: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.student.id === studentId ? { ...r, notes } : r,
      ),
    );
  };

  const markAllPresent = () => {
    setRows((prev) =>
      prev.map((r) => ({ ...r, status: 'present' as AttendanceStatus })),
    );
  };

  const handleSave = async () => {
    if (!schoolId || !currentTerm || !selectedClassId || !profile) return;

    // Must have at least one marked student
    const markedRows = rows.filter((r) => r.status !== null);
    if (markedRows.length === 0) {
      toast.error('Please mark attendance for at least one student.');
      return;
    }

    setSaving(true);

    try {
      // Build upsert payload
      const records = markedRows.map((r) => ({
        ...(r.existingRecordId ? { id: r.existingRecordId } : {}),
        school_id: schoolId,
        student_id: r.student.id,
        class_id: selectedClassId,
        term_id: currentTerm.id,
        date: selectedDate,
        status: r.status,
        notes: r.notes || null,
        recorded_by: profile.id,
        updated_at: new Date().toISOString(),
      }));

      const { error: upsertErr } = await supabase
        .from('attendance_records')
        .upsert(records, { onConflict: 'student_id,date' });

      if (upsertErr) throw upsertErr;

      // Audit log for changes
      const changes = rows.filter(
        (r) =>
          r.status !== null &&
          (r.status !== r.originalStatus || r.notes !== r.originalNotes),
      );

      for (const change of changes) {
        await createAuditLog({
          action: change.originalStatus
            ? 'attendance.updated'
            : 'attendance.created',
          schoolId: schoolId,
          entityType: 'attendance_record',
          entityId: change.existingRecordId ?? change.student.id,
          metadata: {
            student_id: change.student.id,
            student_name: `${change.student.first_name} ${change.student.last_name}`,
            class_id: selectedClassId,
            date: selectedDate,
            previous_status: change.originalStatus,
            new_status: change.status,
            ...(change.notes !== change.originalNotes
              ? {
                  previous_notes: change.originalNotes,
                  new_notes: change.notes,
                }
              : {}),
          },
        });
      }

      // Reset original states to current (no longer "unsaved")
      setRows((prev) =>
        prev.map((r) => ({
          ...r,
          originalStatus: r.status,
          originalNotes: r.notes,
        })),
      );

      toast.success(
        `Attendance saved for ${markedRows.length} student${markedRows.length === 1 ? '' : 's'}.`,
      );
    } catch (err: any) {
      console.error('Error saving attendance:', err);

      if (
        err?.code === '23505' ||
        err?.message?.includes('duplicate') ||
        err?.message?.includes('unique')
      ) {
        toast.error(
          'Duplicate attendance record detected. Please refresh and try again.',
        );
      } else {
        toast.error('Failed to save attendance. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  /* ---------- Render helpers ---------- */
  const selectedClassName =
    classes.find((c) => c.id === selectedClassId)?.name ?? '';

  /* ------------------------------------------------------------------ */
  /*  No-term state                                                     */
  /* ------------------------------------------------------------------ */
  if (noTermFound) {
    return (
      <div className="p-4">
        <Card className="mx-auto max-w-lg p-6 text-center">
          <CalendarDays className="mx-auto mb-3 h-12 w-12 text-gray-400" />
          <h2 className="text-lg font-semibold text-gray-800">
            No Active Term
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            There is no current academic term configured for this school.
            Please contact your administrator to set up the current term
            before marking attendance.
          </p>
        </Card>
      </div>
    );
  }

  /* ------------------------------------------------------------------ */
  /*  Loading classes                                                    */
  /* ------------------------------------------------------------------ */
  if (loadingClasses) {
    return (
      <div className="flex items-center justify-center py-24">
        <LoadingSpinner />
      </div>
    );
  }

  /* ------------------------------------------------------------------ */
  /*  No classes available                                               */
  /* ------------------------------------------------------------------ */
  if (classes.length === 0 && !loadingClasses) {
    return (
      <div className="p-4">
        <EmptyState
          icon={<Users className="h-12 w-12" />}
          title="No Classes Available"
          description={
            currentRole === 'admin' || currentRole === 'school_admin'
              ? 'No active classes found for this academic year.'
              : 'You are not assigned to any classes. Please contact your administrator.'
          }
        />
      </div>
    );
  }

  /* ------------------------------------------------------------------ */
  /*  Main render                                                       */
  /* ------------------------------------------------------------------ */
  return (
    <div className="pb-32 md:pb-24">
      {/* ---- Header ---- */}
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
            aria-label="Go back"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex-1">
            <h1 className="text-lg font-semibold text-gray-900">
              Mark Attendance
            </h1>
            {selectedClassName && (
              <p className="text-xs text-gray-500">
                {selectedClassName} &middot;{' '}
                {format(parseISO(selectedDate), 'EEE, MMM d, yyyy')}
              </p>
            )}
          </div>

          {hasUnsaved && (
            <Badge className="bg-amber-100 text-amber-700">Unsaved</Badge>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-4">
        {/* ---- Class & Date selectors ---- */}
        <Card className="mb-4 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Class selector */}
            <div>
              <label
                htmlFor="class-select"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Class
              </label>
              <Select
                id="class-select"
                options={[
                  { value: '', label: 'Select a class…' },
                  ...classes.map((c) => ({ value: c.id, label: c.name })),
                ]}
                value={selectedClassId}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setSelectedClassId(e.target.value)
                }
              />
            </div>

            {/* Date picker */}
            <div>
              <label
                htmlFor="date-input"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Date
              </label>
              <input
                id="date-input"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                max={format(new Date(), 'yyyy-MM-dd')}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>
        </Card>

        {/* ---- Error ---- */}
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* ---- Loading students ---- */}
        {loadingStudents && (
          <div className="flex items-center justify-center py-16">
            <LoadingSpinner />
          </div>
        )}

        {/* ---- No class selected ---- */}
        {!selectedClassId && !loadingStudents && (
          <div className="py-16 text-center text-sm text-gray-500">
            <ClipboardList className="mx-auto mb-2 h-10 w-10 text-gray-300" />
            Select a class to begin marking attendance.
          </div>
        )}

        {/* ---- Empty student list ---- */}
        {selectedClassId &&
          !loadingStudents &&
          rows.length === 0 &&
          !error && (
            <EmptyState
              icon={<Users className="h-12 w-12" />}
              title="No Students Enrolled"
              description="There are no active students enrolled in this class for the current term."
            />
          )}

        {/* ---- Student list ---- */}
        {rows.length > 0 && !loadingStudents && (
          <>
            {/* Bulk actions & progress */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={markAllPresent}
                className="border-teal-300 text-teal-700 hover:bg-teal-50"
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Mark All Present
              </Button>

              <span className="text-xs text-gray-500">
                {markedCount}/{totalStudents} marked ({completionPct}%)
              </span>
            </div>

            {/* Student rows */}
            <div className="space-y-3">
              {rows.map((row) => {
                const isChanged =
                  row.status !== row.originalStatus ||
                  row.notes !== row.originalNotes;

                return (
                  <Card
                    key={row.student.id}
                    className={clsx(
                      'p-3 transition-shadow',
                      isChanged && 'ring-2 ring-teal-200',
                    )}
                  >
                    {/* Name row */}
                    <div className="mb-2 flex items-center gap-3">
                      {/* Avatar / initials */}
                      {row.student.avatar_url ? (
                        <img
                          src={row.student.avatar_url}
                          alt=""
                          className="h-9 w-9 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-sm font-medium text-teal-700">
                          {row.student.first_name[0]}
                          {row.student.last_name[0]}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {row.student.last_name}, {row.student.first_name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {row.student.admission_number}
                        </p>
                      </div>

                      {/* Note toggle */}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenNoteId(
                            openNoteId === row.student.id
                              ? null
                              : row.student.id,
                          )
                        }
                        className={clsx(
                          'rounded-lg p-2 transition-colors',
                          row.notes
                            ? 'text-teal-600 hover:bg-teal-50'
                            : 'text-gray-400 hover:bg-gray-100',
                        )}
                        aria-label="Toggle note"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Status buttons */}
                    <div className="grid grid-cols-4 gap-2">
                      {(
                        ATTENDANCE_STATUSES as {
                          value: AttendanceStatus;
                          label: string;
                          color: string;
                        }[]
                      ).map((s) => {
                        const isActive = row.status === s.value;
                        const style = STATUS_STYLES[s.value];

                        return (
                          <button
                            key={s.value}
                            type="button"
                            onClick={() =>
                              setStudentStatus(row.student.id, s.value)
                            }
                            className={clsx(
                              'flex min-h-[44px] items-center justify-center rounded-lg border-2 text-sm font-semibold transition-all',
                              isActive ? style.filled : style.outline,
                            )}
                            aria-pressed={isActive}
                            aria-label={s.label}
                          >
                            {style.letter}
                          </button>
                        );
                      })}
                    </div>

                    {/* Notes field (collapsible) */}
                    {openNoteId === row.student.id && (
                      <div className="mt-2">
                        <div className="relative">
                          <input
                            type="text"
                            placeholder="Add a note…"
                            value={row.notes}
                            onChange={(e) =>
                              setStudentNotes(
                                row.student.id,
                                e.target.value,
                              )
                            }
                            className="w-full rounded-lg border border-gray-300 py-2 pl-3 pr-8 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                          {row.notes && (
                            <button
                              type="button"
                              onClick={() =>
                                setStudentNotes(row.student.id, '')
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 hover:text-gray-600"
                              aria-label="Clear note"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </main>

      {/* ---- Sticky summary bar ---- */}
      {rows.length > 0 && !loadingStudents && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-gray-200 bg-white shadow-[0_-2px_8px_rgba(0,0,0,0.08)]">
          <div className="mx-auto max-w-3xl px-4 py-3">
            {/* Summary counts */}
            <div className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-medium">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Present {summary.present}
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
                Absent {summary.absent}
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
                Late {summary.late}
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-500" />
                Excused {summary.excused}
              </span>
              {summary.unmarked > 0 && (
                <span className="flex items-center gap-1 text-gray-400">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-gray-300" />
                  Unmarked {summary.unmarked}
                </span>
              )}
            </div>

            {/* Save button */}
            <Button
              onClick={handleSave}
              disabled={saving || !hasUnsaved}
              className="w-full bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Save Attendance
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
