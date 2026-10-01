import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ClipboardCheck, History } from 'lucide-react';
import AttendanceMarkingPage from './AttendanceMarkingPage';
import AttendanceHistoryPage from './AttendanceHistoryPage';

const TABS = [
  { key: 'mark', label: 'Mark Attendance', icon: ClipboardCheck },
  { key: 'history', label: 'History', icon: History },
] as const;

type TabKey = (typeof TABS)[number]['key'];

export default function AttendancePage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'mark';
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Attendance</h1>
        <p className="mt-1 text-sm text-slate-500">
          Record and review student attendance
        </p>
      </div>

      <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={clsx(
              'flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'bg-white text-teal-700 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            )}
          >
            <tab.icon className="h-4 w-4" />
            <span className="hidden sm:inline">{tab.label}</span>
            <span className="sm:hidden">{tab.key === 'mark' ? 'Mark' : 'History'}</span>
          </button>
        ))}
      </div>

      {activeTab === 'mark' && <AttendanceMarkingPage />}
      {activeTab === 'history' && <AttendanceHistoryPage />}
    </div>
  );
}
