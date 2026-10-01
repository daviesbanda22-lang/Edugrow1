import { ParentFeesPage } from './ParentFeesPage';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { formatZMW } from '@/lib/finance';
import { StatsCard } from '@/components/ui/StatsCard';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { AcademicYear, Term } from '@/types';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DollarSign, TrendingUp, Users, Receipt, Calendar } from 'lucide-react';

interface ChargeAgg { sum: number; count: number }
interface PaymentAgg { total: number; count: number }

export function FeesDashboard() {
  const { currentRole } = useAuth();
  if (currentRole === 'parent') return <ParentFeesPage />;
  return <SchoolFeesDashboard />;
}

function SchoolFeesDashboard() {
  const { currentSchool } = useAuth();
  const schoolId = currentSchool?.id;
  const [loading, setLoading] = useState(true);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [metrics, setMetrics] = useState({
    totalCharges: 0,
    totalPaid: 0,
    totalOutstanding: 0,
    studentsWithBalances: 0,
    paymentsToday: 0,
    charges: 0,
  });

  useEffect(() => {
    if (!schoolId) return;
    async function loadFilters() {
      const [y, t] = await Promise.all([
        supabase.from('academic_years').select('*').eq('school_id', schoolId).order('start_date', { ascending: false }),
        supabase.from('terms').select('*').eq('school_id', schoolId).order('start_date', { ascending: false }),
      ]);
      const yrs = (y.data ?? []) as AcademicYear[];
      const trms = (t.data ?? []) as Term[];
      setYears(yrs);
      setTerms(trms);

      const currentYear = yrs.find((x) => x.is_current) ?? yrs[0];
      const currentTerm = trms.find((x) => x.is_current && x.academic_year_id === currentYear?.id) ?? trms.find((x) => x.academic_year_id === currentYear?.id);
      if (currentYear) setSelectedYearId(currentYear.id);
      if (currentTerm) setSelectedTermId(currentTerm.id);
    }
    loadFilters();
  }, [schoolId]);

  useEffect(() => {
    if (!schoolId || !selectedYearId || !selectedTermId) return;
    async function loadMetrics() {
      setLoading(true);
      const today = new Date().toISOString().slice(0, 10);

      const [chargesResp, paidResp, outstandingResp, studentsResp, todayResp] = await Promise.all([
        supabase.from('student_charges').select('amount'),
        supabase.from('payment_allocations').select('amount').in('payment_id', 
          (await supabase.from('payments').select('id').eq('status', 'confirmed').eq('school_id', schoolId!))?.data?.map(p=>p.id) ?? []
        ),
        supabase.from('student_charges').select('balance'),
        supabase.from('student_charges').select('student_id').gt('balance', 0),
        supabase.from('payments').select('amount').eq('status', 'confirmed').eq('payment_date', today),
      ]);

      const chargeTotal = ((chargesResp.data ?? []) as { amount: number }[]).reduce((s, r) => s + Number(r.amount), 0);
      const paidTotal = ((paidResp.data ?? []) as { amount: number }[]).reduce((s, r) => s + Number(r.amount), 0);
      const outstandingTotal = ((outstandingResp.data ?? []) as { balance: number }[]).reduce((s, r) => s + Number(r.balance ?? 0), 0);
      const uniqueStudents = new Set(((studentsResp.data ?? []) as { student_id: string }[]).map(r => r.student_id)).size;
      const todayTotal = ((todayResp.data ?? []) as { amount: number }[]).reduce((s, r) => s + Number(r.amount), 0);

      // Filter charges by year+term through fee_structures
      let { data: fsData } = await supabase.from('fee_structures').select('id').eq('academic_year_id', selectedYearId!).eq('term_id', selectedTermId!);
      let chargeCount = 0;
      if (fsData && fsData.length > 0) {
        const { count } = await supabase.from('student_charges').select('id', { count: 'exact', head: true }).in('fee_structure_id', fsData.map(f=>f.id));
        chargeCount = count ?? 0;
      }

      setMetrics({
        totalCharges: chargeTotal,
        totalPaid: paidTotal,
        totalOutstanding: outstandingTotal,
        studentsWithBalances: uniqueStudents,
        paymentsToday: todayTotal,
        charges: chargeCount,
      });
      setLoading(false);
    }
    loadMetrics();
  }, [schoolId, selectedYearId, selectedTermId]);

  if (!selectedYearId || !selectedTermId) {
    return (
      <Card title="Fees Dashboard">
        <EmptyState icon={DollarSign} title="No term selected" description="Select an academic year and term to view financial metrics." />
      </Card>
    );
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Fees Dashboard</h1>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Select
            label="Academic Year"
            value={selectedYearId}
            onChange={(e) => {
              setSelectedYearId(e.target.value);
              const fy = terms.filter((t) => t.academic_year_id === e.target.value);
              setSelectedTermId(fy.find((t) => t.is_current)?.id ?? fy[0]?.id ?? '');
            }}
            options={years.map((y) => ({ value: y.id, label: y.name }))}
          />
          <Select
            label="Term"
            value={selectedTermId}
            onChange={(e) => setSelectedTermId(e.target.value)}
            options={terms.filter((t) => t.academic_year_id === selectedYearId).map((t) => ({ value: t.id, label: t.name }))}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><LoadingSpinner /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatsCard icon={DollarSign} label="Total Charges" value={formatZMW(metrics.totalCharges)} />
          <StatsCard icon={TrendingUp} label="Total Paid" value={formatZMW(metrics.totalPaid)} />
          <StatsCard icon={Receipt} label="Total Outstanding" value={formatZMW(metrics.totalOutstanding)} />
          <StatsCard icon={Users} label="Students with Balance" value={metrics.studentsWithBalances.toString()} />
          <StatsCard icon={Calendar} label="Payments Today" value={formatZMW(metrics.paymentsToday)} />
          <StatsCard icon={DollarSign} label={`Charges (${metrics.charges})`} value={formatZMW(metrics.totalCharges)} />
        </div>
      )}
    </div>
  );
}
