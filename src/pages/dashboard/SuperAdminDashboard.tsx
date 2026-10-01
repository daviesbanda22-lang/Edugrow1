import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { GraduationCap, Building2, School2, CreditCard, Users, Megaphone } from 'lucide-react';
import { StatsCard, Card, Badge, LoadingSpinner } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { QuickAction } from './shared';

export function SuperAdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalSchools: 0, activeSchools: 0, totalStudents: 0, activeSubs: 0 });
  const [recentSchools, setRecentSchools] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [schoolsAll, schoolsActive, studentsAll, subsActive, recent] = await Promise.all([
          supabase.from('schools').select('id', { count: 'exact', head: true }),
          supabase.from('schools').select('id', { count: 'exact', head: true }).eq('status', 'active'),
          supabase.from('students').select('id', { count: 'exact', head: true }),
          supabase.from('school_subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active'),
          supabase.from('schools').select('id, name, status, created_at').order('created_at', { ascending: false }).limit(5),
        ]);

        if (cancelled) return;

        setStats({
          totalSchools: schoolsAll.count ?? 0,
          activeSchools: schoolsActive.count ?? 0,
          totalStudents: studentsAll.count ?? 0,
          activeSubs: subsActive.count ?? 0,
        });
        setRecentSchools(recent.data ?? []);
      } catch {
        /* silent */
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  if (loading) return <LoadingSpinner size="lg" className="py-24" />;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard icon={Building2} label="Total Schools" value={stats.totalSchools} />
        <StatsCard icon={School2} label="Active Schools" value={stats.activeSchools} />
        <StatsCard icon={GraduationCap} label="Total Students" value={stats.totalStudents} />
        <StatsCard icon={CreditCard} label="Active Subscriptions" value={stats.activeSubs} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recent Schools">
          {recentSchools.length === 0 ? (
            <p className="text-sm text-slate-400">No schools registered yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentSchools.map((s: any) => (
                <li key={s.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{s.name}</p>
                    <p className="text-xs text-slate-400">Joined {format(new Date(s.created_at), 'dd MMM yyyy')}</p>
                  </div>
                  <Badge color={s.status === 'active' ? 'success' : 'warning'}>{s.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Quick Actions">
          <div className="grid grid-cols-2 gap-3">
            <QuickAction icon={Building2} label="Add School" />
            <QuickAction icon={Users} label="Manage Users" />
            <QuickAction icon={CreditCard} label="Subscriptions" />
            <QuickAction icon={Megaphone} label="Platform Alerts" />
          </div>
        </Card>
      </div>
    </div>
  );
}
