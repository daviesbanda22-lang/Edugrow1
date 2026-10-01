import { AlertCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { SchoolAdminDashboard } from './SchoolAdminDashboard';
import { TeacherDashboard } from './TeacherDashboard';
import { ParentDashboard } from './ParentDashboard';
import { SuperAdminDashboard } from './SuperAdminDashboard';

const ROLE_LABELS: Record<string, string> = {
  school_admin: 'School Admin',
  teacher: 'Teacher',
  parent: 'Parent',
};

export default function DashboardPage() {
  const { currentRole, currentSchool, profile } = useAuth();

  const greeting = profile?.first_name
    ? `Welcome back, ${profile.first_name}`
    : 'Welcome back';

  /* ---- Super admin: no school required ---- */
  if (currentRole === 'super_admin') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{greeting} 👋</h1>
          <p className="mt-1 text-sm text-slate-500">Platform overview</p>
        </div>
        <SuperAdminDashboard />
      </div>
    );
  }

  /* ---- All other roles need a school ---- */
  if (!currentSchool) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <AlertCircle className="mb-3 h-10 w-10 text-slate-300" />
        <h2 className="text-lg font-semibold text-slate-700">No school selected</h2>
        <p className="mt-1 text-sm text-slate-400">
          Please select a school from the switcher to view your dashboard.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{greeting} 👋</h1>
        <p className="mt-1 text-sm text-slate-500">
          {currentSchool.name} ·{' '}
          <span className="font-medium text-teal-600">
            {ROLE_LABELS[currentRole ?? ''] ?? currentRole}
          </span>
        </p>
      </div>

      {currentRole === 'school_admin' && (
        <SchoolAdminDashboard schoolId={currentSchool.id} />
      )}
      {currentRole === 'teacher' && (
        <TeacherDashboard schoolId={currentSchool.id} />
      )}
      {currentRole === 'parent' && (
        <ParentDashboard schoolId={currentSchool.id} />
      )}
    </div>
  );
}
