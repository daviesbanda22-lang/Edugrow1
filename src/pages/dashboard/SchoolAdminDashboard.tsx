import { useEffect, useState } from 'react';
import { format, startOfMonth } from 'date-fns';
import { Link, useNavigate } from 'react-router-dom';
import {
  GraduationCap, Users, BookOpen, Calendar, TrendingUp,
  DollarSign, UserPlus, ClipboardCheck, Megaphone, ArrowRight,
} from 'lucide-react';
import { StatsCard, Card, Badge, LoadingSpinner } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { AnnouncementList, QuickAction } from './shared';

interface RecentStudent {
  id: string;
  first_name: string;
  last_name: string;
  admission_number: string;
  created_at: string;
  class_name?: string;
}

interface UpcomingEvent {
  id: string;
  title: string;
  start_date: string;
  location: string | null;
  event_type: string;
}

interface ClassAttStatus {
  id: string;
  name: string;
  enrolled: number;
  marked: number;
}

export function SchoolAdminDashboard({ schoolId }: { schoolId: string }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);

  // Stats
  const [students, setStudents] = useState(0);
  const [teachers, setTeachers] = useState(0);
  const [classes, setClasses] = useState(0);
  const [currentTerm, setCurrentTerm] = useState<string | null>(null);
  const [studentsThisMonth, setStudentsThisMonth] = useState(0);
  const [capacityUtil, setCapacityUtil] = useState<number | null>(null);
  const [outstandingFees, setOutstandingFees] = useState(0);

  // Attendance
  const [attPresent, setAttPresent] = useState(0);
  const [attAbsent, setAttAbsent] = useState(0);
  const [attLate, setAttLate] = useState(0);
  const [attExcused, setAttExcused] = useState(0);
  const [attTotal, setAttTotal] = useState(0);
  const [incompleteClasses, setIncompleteClasses] = useState<ClassAttStatus[]>([]);

  // Lists
  const [recentStudents, setRecentStudents] = useState<RecentStudent[]>([]);
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const today = format(new Date(), 'yyyy-MM-dd');
      const monthStart = format(startOfMonth(new Date()), 'yyyy-MM-dd\'T\'00:00:00');

      try {
        const [
          studentsRes, teachersRes, classesRes, termRes,
          monthStudentsRes, classCapRes, enrollCountRes, feesRes,
          recentRes, eventsRes, annRes,
        ] = await Promise.all([
          // Row 1 stats
          supabase.from('students').select('id', { count: 'exact', head: true })
            .eq('school_id', schoolId).eq('status', 'active'),
          supabase.from('teachers').select('id', { count: 'exact', head: true })
            .eq('school_id', schoolId).eq('status', 'active'),
          supabase.from('classes').select('id', { count: 'exact', head: true })
            .eq('school_id', schoolId).eq('status', 'active'),
          supabase.from('terms').select('name')
            .eq('school_id', schoolId).eq('is_current', true).limit(1).maybeSingle(),

          // Row 2 stats
          supabase.from('students').select('id', { count: 'exact', head: true })
            .eq('school_id', schoolId).gte('created_at', monthStart),
          supabase.from('classes').select('id, capacity')
            .eq('school_id', schoolId).eq('status', 'active'),
          supabase.from('student_enrollments').select('class_id')
            .eq('school_id', schoolId).eq('status', 'active'),
          supabase.from('student_charges').select('balance')
            .eq('school_id', schoolId).neq('status', 'paid'),

          // Lists
          supabase.from('students')
            .select('id, first_name, last_name, admission_number, created_at, enrollments:student_enrollments(class:classes(name))')
            .eq('school_id', schoolId).eq('status', 'active')
            .order('created_at', { ascending: false }).limit(5),
          supabase.from('events')
            .select('id, title, start_date, location, event_type')
            .eq('school_id', schoolId).gte('start_date', today)
            .order('start_date').limit(5),
          supabase.from('announcements')
            .select('id, title, priority, published_at, created_at')
            .eq('school_id', schoolId).eq('is_published', true)
            .order('published_at', { ascending: false }).limit(3),
        ]);

        if (cancelled) return;

        // Row 1
        setStudents(studentsRes.count ?? 0);
        setTeachers(teachersRes.count ?? 0);
        setClasses(classesRes.count ?? 0);
        setCurrentTerm(termRes.data?.name ?? null);

        // Row 2 — students this month
        setStudentsThisMonth(monthStudentsRes.count ?? 0);

        // Row 2 — capacity utilization
        const activeClasses = classCapRes.data ?? [];
        if (activeClasses.length > 0) {
          const enrollments = enrollCountRes.data ?? [];
          const enrollByClass: Record<string, number> = {};
          enrollments.forEach((e: any) => {
            enrollByClass[e.class_id] = (enrollByClass[e.class_id] ?? 0) + 1;
          });
          let totalCap = 0;
          let totalEnrolled = 0;
          activeClasses.forEach((c: any) => {
            if (c.capacity > 0) {
              totalCap += c.capacity;
              totalEnrolled += enrollByClass[c.id] ?? 0;
            }
          });
          setCapacityUtil(totalCap > 0 ? Math.round((totalEnrolled / totalCap) * 100) : null);
        }

        // Row 2 — outstanding fees
        const charges = feesRes.data ?? [];
        const totalBalance = charges.reduce((sum: number, c: any) => sum + (c.balance ?? 0), 0);
        setOutstandingFees(totalBalance);

        // Recent students with class name
        const mapped: RecentStudent[] = (recentRes.data ?? []).map((s: any) => {
          const enrollments = s.enrollments ?? [];
          const active = enrollments.find((e: any) => e.status === 'active') ?? enrollments[0];
          return {
            id: s.id,
            first_name: s.first_name,
            last_name: s.last_name,
            admission_number: s.admission_number,
            created_at: s.created_at,
            class_name: active?.class?.name,
          };
        });
        setRecentStudents(mapped);
        setEvents(eventsRes.data ?? []);
        setAnnouncements(annRes.data ?? []);

        // Attendance stats for today
        const [attTotalRes, attPresentRes, attAbsentRes, attLateRes, attExcusedRes] = await Promise.all([
          supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('school_id', schoolId).eq('date', today),
          supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('school_id', schoolId).eq('date', today).eq('status', 'present'),
          supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('school_id', schoolId).eq('date', today).eq('status', 'absent'),
          supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('school_id', schoolId).eq('date', today).eq('status', 'late'),
          supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('school_id', schoolId).eq('date', today).eq('status', 'excused'),
        ]);
        if (cancelled) return;
        const todayTotal = attTotalRes.count ?? 0;
        setAttTotal(todayTotal);
        setAttPresent(attPresentRes.count ?? 0);
        setAttAbsent(attAbsentRes.count ?? 0);
        setAttLate(attLateRes.count ?? 0);
        setAttExcused(attExcusedRes.count ?? 0);

        // Find classes with incomplete attendance
        const activeClassList = classCapRes.data ?? [];
        const enrollData = enrollCountRes.data ?? [];
        const enrollByClass: Record<string, number> = {};
        enrollData.forEach((e: any) => { enrollByClass[e.class_id] = (enrollByClass[e.class_id] ?? 0) + 1; });

        if (activeClassList.length > 0) {
          const classIds = activeClassList.map((c: any) => c.id);
          const { data: attByClass } = await supabase
            .from('attendance_records')
            .select('class_id')
            .eq('school_id', schoolId)
            .eq('date', today)
            .in('class_id', classIds);
          const attCountByClass: Record<string, number> = {};
          (attByClass ?? []).forEach((r: any) => { attCountByClass[r.class_id] = (attCountByClass[r.class_id] ?? 0) + 1; });
          const incomplete = activeClassList
            .map((c: any) => ({ id: c.id, name: c.name ?? c.id, enrolled: enrollByClass[c.id] ?? 0, marked: attCountByClass[c.id] ?? 0 }))
            .filter((c: ClassAttStatus) => c.enrolled > 0 && c.marked < c.enrolled);
          if (!cancelled) setIncompleteClasses(incomplete);
        }
      } catch {
        /* stats stay at defaults */
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [schoolId]);

  const fmtCurrency = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(0)}K` : String(n);

  if (loading) return <LoadingSpinner size="lg" className="py-24" />;

  return (
    <div className="space-y-6">
      {/* Stats Row 1 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard icon={GraduationCap} label="Active Students" value={students} />
        <StatsCard icon={Users} label="Active Teachers" value={teachers} />
        <StatsCard icon={BookOpen} label="Active Classes" value={classes} />
        <StatsCard icon={Calendar} label="Current Term" value={currentTerm ?? 'Not set'} />
      </div>

      {/* Stats Row 2 */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatsCard icon={UserPlus} label="Students This Month" value={studentsThisMonth} />
        <StatsCard
          icon={TrendingUp}
          label="Capacity Utilization"
          value={capacityUtil !== null ? `${capacityUtil}%` : '—'}
        />
        <StatsCard icon={DollarSign} label="Outstanding Fees" value={fmtCurrency(outstandingFees)} />
      </div>

      {/* Today's Attendance */}
      <Card title="Today's Attendance">
        {attTotal === 0 ? (
          <p className="text-sm text-slate-400">No attendance recorded today. <Link to="/attendance" className="text-teal-600 hover:underline">Mark attendance now</Link></p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-lg bg-slate-50 p-3 text-center">
                <p className="text-xl font-bold text-slate-900">{attTotal}</p>
                <p className="text-xs text-slate-500">Total Marked</p>
              </div>
              <div className="rounded-lg bg-emerald-50 p-3 text-center">
                <p className="text-xl font-bold text-emerald-700">{attPresent}</p>
                <p className="text-xs text-emerald-600">Present</p>
              </div>
              <div className="rounded-lg bg-red-50 p-3 text-center">
                <p className="text-xl font-bold text-red-700">{attAbsent}</p>
                <p className="text-xs text-red-600">Absent</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-3 text-center">
                <p className="text-xl font-bold text-amber-700">{attLate}</p>
                <p className="text-xs text-amber-600">Late</p>
              </div>
              <div className="rounded-lg bg-sky-50 p-3 text-center">
                <p className="text-xl font-bold text-sky-700">{attExcused}</p>
                <p className="text-xs text-sky-600">Excused</p>
              </div>
            </div>
            {incompleteClasses.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-medium text-slate-700">Incomplete Classes</h4>
                <ul className="divide-y divide-slate-100">
                  {incompleteClasses.map(c => (
                    <li key={c.id} className="flex items-center justify-between py-2">
                      <span className="text-sm text-slate-800">{c.name}</span>
                      <span className="text-xs text-slate-500">{c.marked}/{c.enrolled} marked</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Main content grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Registrations */}
        <Card title="Recent Registrations">
          {recentStudents.length === 0 ? (
            <p className="text-sm text-slate-400">No students yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentStudents.map((s) => (
                <li key={s.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/students/${s.id}`}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 group-hover:text-teal-600">
                        {s.first_name} {s.last_name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {s.admission_number}
                        {s.class_name ? ` · ${s.class_name}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">
                      {format(new Date(s.created_at), 'dd MMM')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Upcoming Events */}
        <Card title="Upcoming Events">
          {events.length === 0 ? (
            <p className="text-sm text-slate-400">No upcoming events.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {events.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{e.title}</p>
                    <p className="text-xs text-slate-400">
                      {format(new Date(e.start_date), 'dd MMM yyyy')}
                      {e.location ? ` · ${e.location}` : ''}
                    </p>
                  </div>
                  <Badge color="info">{e.event_type}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent Announcements */}
      <Card title="Recent Announcements">
        <AnnouncementList items={announcements} />
      </Card>

      {/* Quick Actions */}
      <Card title="Quick Actions">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <QuickAction icon={UserPlus} label="Add Student" onClick={() => navigate('/students')} />
          <QuickAction icon={Users} label="Add Teacher" onClick={() => navigate('/teachers')} />
          <QuickAction icon={ClipboardCheck} label="Record Attendance" onClick={() => navigate('/attendance')} />
          <QuickAction icon={Megaphone} label="New Announcement" onClick={() => navigate('/announcements')} />
        </div>
      </Card>
    </div>
  );
}
