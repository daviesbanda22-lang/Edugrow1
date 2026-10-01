import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Link } from 'react-router-dom';
import { BookOpen, GraduationCap, ClipboardCheck, ArrowRight } from 'lucide-react';
import { StatsCard, Card, Badge, LoadingSpinner } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { AnnouncementList } from './shared';

interface ClassInfo {
  id: string;
  name: string;
  enrolled: number;
  marked: number;
  present: number;
}

export function TeacherDashboard({ schoolId }: { schoolId: string }) {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ classes: 0, students: 0, attendanceRate: 0 });
  const [classesData, setClassesData] = useState<ClassInfo[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const today = format(new Date(), 'yyyy-MM-dd');

        const { data: teacher } = await supabase
          .from('teachers')
          .select('id')
          .eq('school_id', schoolId)
          .eq('user_id', profile?.id)
          .eq('status', 'active')
          .maybeSingle();

        if (!teacher || cancelled) { setLoading(false); return; }

        const { data: classLinks } = await supabase
          .from('class_teachers')
          .select('class_id, class:classes(id, name)')
          .eq('teacher_id', teacher.id);

        const classIds = (classLinks ?? []).map((c: any) => c.class_id);
        const classList = (classLinks ?? []).map((c: any) => c.class);

        let studentCount = 0;
        let attRate = 0;
        const classInfos: ClassInfo[] = [];

        if (classIds.length > 0) {
          // Total students across all classes
          const { data: enrollData } = await supabase
            .from('student_enrollments')
            .select('class_id')
            .in('class_id', classIds)
            .eq('status', 'active');

          const enrollByClass: Record<string, number> = {};
          (enrollData ?? []).forEach((e: any) => {
            enrollByClass[e.class_id] = (enrollByClass[e.class_id] ?? 0) + 1;
          });
          studentCount = Object.values(enrollByClass).reduce((a, b) => a + b, 0);

          // Today's attendance per class
          const { data: attData } = await supabase
            .from('attendance_records')
            .select('class_id, status')
            .in('class_id', classIds)
            .eq('date', today);

          const attByClass: Record<string, { marked: number; present: number }> = {};
          (attData ?? []).forEach((r: any) => {
            if (!attByClass[r.class_id]) attByClass[r.class_id] = { marked: 0, present: 0 };
            attByClass[r.class_id].marked++;
            if (r.status === 'present') attByClass[r.class_id].present++;
          });

          const totalMarked = attData?.length ?? 0;
          const totalPresent = (attData ?? []).filter((r: any) => r.status === 'present').length;
          attRate = totalMarked > 0 ? Math.round((totalPresent / totalMarked) * 100) : 0;

          for (const cls of classList) {
            if (!cls) continue;
            classInfos.push({
              id: cls.id,
              name: cls.name,
              enrolled: enrollByClass[cls.id] ?? 0,
              marked: attByClass[cls.id]?.marked ?? 0,
              present: attByClass[cls.id]?.present ?? 0,
            });
          }
        }

        const { data: ann } = await supabase
          .from('announcements')
          .select('id, title, priority, published_at, created_at')
          .eq('school_id', schoolId)
          .eq('is_published', true)
          .in('target_audience', ['all', 'teachers'])
          .order('published_at', { ascending: false })
          .limit(3);

        if (cancelled) return;

        setStats({ classes: classIds.length, students: studentCount, attendanceRate: attRate });
        setClassesData(classInfos);
        setAnnouncements(ann ?? []);
      } catch {
        /* silent */
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [schoolId, profile?.id]);

  if (loading) return <LoadingSpinner size="lg" className="py-24" />;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatsCard icon={BookOpen} label="My Classes" value={stats.classes} />
        <StatsCard icon={GraduationCap} label="Students" value={stats.students} />
        <StatsCard icon={ClipboardCheck} label="Today's Attendance" value={`${stats.attendanceRate}%`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="My Classes">
          {classesData.length === 0 ? (
            <p className="text-sm text-slate-400">No classes assigned.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {classesData.map((c) => (
                <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/attendance?classId=${c.id}&date=${format(new Date(), 'yyyy-MM-dd')}`}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 group-hover:text-teal-600">{c.name}</p>
                      <p className="text-xs text-slate-400">
                        {c.enrolled} enrolled
                        {c.marked > 0 && ` · ${c.marked}/${c.enrolled} marked today`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {c.marked === 0 && c.enrolled > 0 && (
                        <Badge color="warning">Not started</Badge>
                      )}
                      {c.marked > 0 && c.marked < c.enrolled && (
                        <Badge color="info">{c.marked}/{c.enrolled}</Badge>
                      )}
                      {c.marked > 0 && c.marked >= c.enrolled && (
                        <Badge color="success">Complete</Badge>
                      )}
                      <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-teal-500" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent Announcements">
          <AnnouncementList items={announcements} />
        </Card>
      </div>
    </div>
  );
}
