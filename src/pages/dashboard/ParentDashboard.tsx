import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Card, Badge, LoadingSpinner } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { AnnouncementList } from './shared';

export function ParentDashboard({ schoolId }: { schoolId: string }) {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [children, setChildren] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [feesSummary, setFeesSummary] = useState({ total: 0, paid: 0, outstanding: 0 });
  const [announcements, setAnnouncements] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const { data: parent } = await supabase
          .from('parents')
          .select('id')
          .eq('school_id', schoolId)
          .eq('user_id', profile?.id)
          .eq('status', 'active')
          .maybeSingle();

        if (!parent || cancelled) { setLoading(false); return; }

        const { data: links } = await supabase
          .from('student_parents')
          .select('student:students(id, first_name, last_name, admission_number, status)')
          .eq('parent_id', parent.id);

        const kids = (links ?? []).map((l: any) => l.student).filter(Boolean);
        const kidIds = kids.map((k: any) => k.id);

        let recentAtt: any[] = [];
        let feesTotal = 0;
        let feesPaid = 0;

        if (kidIds.length > 0) {
          const { data: att } = await supabase
            .from('attendance_records')
            .select('id, date, status, student:students(first_name, last_name)')
            .in('student_id', kidIds)
            .order('date', { ascending: false })
            .limit(7);
          recentAtt = att ?? [];

          const { data: charges } = await supabase
            .from('student_charges')
            .select('amount, balance')
            .in('student_id', kidIds);

          for (const c of charges ?? []) {
            feesTotal += Number(c.amount);
            feesPaid += Number(c.amount) - Number(c.balance);
          }
        }

        const { data: ann } = await supabase
          .from('announcements')
          .select('id, title, priority, published_at, created_at')
          .eq('school_id', schoolId)
          .eq('is_published', true)
          .in('target_audience', ['all', 'parents'])
          .order('published_at', { ascending: false })
          .limit(3);

        if (cancelled) return;

        setChildren(kids);
        setAttendance(recentAtt);
        setFeesSummary({ total: feesTotal, paid: feesPaid, outstanding: feesTotal - feesPaid });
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
      <Card title="My Children">
        {children.length === 0 ? (
          <p className="text-sm text-slate-400">No children linked to your account.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {children.map((c: any) => (
              <li key={c.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium text-slate-800">{c.first_name} {c.last_name}</p>
                  <p className="text-xs text-slate-400">#{c.admission_number}</p>
                </div>
                <Badge color={c.status === 'active' ? 'success' : 'default'}>{c.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recent Attendance">
          {attendance.length === 0 ? (
            <p className="text-sm text-slate-400">No attendance records.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {attendance.map((a: any) => (
                <li key={a.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {a.student?.first_name} {a.student?.last_name}
                    </p>
                    <p className="text-xs text-slate-400">{format(new Date(a.date), 'dd MMM yyyy')}</p>
                  </div>
                  <Badge color={a.status === 'present' ? 'success' : a.status === 'absent' ? 'danger' : 'warning'}>
                    {a.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Fees Summary">
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Total Fees</span>
              <span className="font-semibold text-slate-800">${feesSummary.total.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Paid</span>
              <span className="font-semibold text-green-600">${feesSummary.paid.toLocaleString()}</span>
            </div>
            <div className="h-px bg-slate-100" />
            <div className="flex justify-between text-sm">
              <span className="font-medium text-slate-700">Outstanding</span>
              <span className="font-bold text-red-600">${feesSummary.outstanding.toLocaleString()}</span>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Announcements">
        <AnnouncementList items={announcements} />
      </Card>
    </div>
  );
}
