import { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import {
  GraduationCap, LayoutDashboard, Users, UserCheck, BookOpen,
  ClipboardList, DollarSign, CreditCard, FileText, Bell, Calendar,
  BarChart3, Settings, School, Package, Shield, Activity,
  Menu, X, LogOut, ChevronDown, User,
} from 'lucide-react';
import clsx from 'clsx';

interface NavItem {
  label: string;
  path: string;
  icon: React.ElementType;
}

function getNavItems(role: string | null): NavItem[] {
  if (role === 'super_admin') {
    return [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Schools', path: '/admin/schools', icon: School },
      { label: 'Subscriptions', path: '/admin/subscriptions', icon: Package },
      { label: 'Users', path: '/admin/users', icon: Users },
      { label: 'System Activity', path: '/admin/activity', icon: Activity },
      { label: 'Settings', path: '/admin/settings', icon: Settings },
    ];
  }
  if (role === 'school_admin') {
    return [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Students', path: '/students', icon: Users },
      { label: 'Parents', path: '/parents', icon: UserCheck },
      { label: 'Teachers', path: '/teachers', icon: GraduationCap },
      { label: 'Classes', path: '/classes', icon: BookOpen },
      { label: 'Attendance', path: '/attendance', icon: ClipboardList },
      { label: 'Fees Dashboard', path: '/fees', icon: DollarSign },
      { label: 'Fee Types', path: '/fees/types', icon: FileText },
      { label: 'Fee Structures', path: '/fees/structures', icon: BookOpen },
      { label: 'Student Charges', path: '/fees/charges', icon: CreditCard },
      { label: 'Payments', path: '/payments', icon: CreditCard },
      { label: 'Receipts', path: '/receipts', icon: FileText },
      { label: 'Assessments', path: '/assessments', icon: FileText },
      { label: 'Report Cards', path: '/report-cards', icon: FileText },
      { label: 'Announcements', path: '/announcements', icon: Bell },
      { label: 'Calendar', path: '/calendar', icon: Calendar },
      { label: 'Reports', path: '/reports', icon: BarChart3 },
      { label: 'Settings', path: '/settings', icon: Settings },
    ];
  }
  if (role === 'teacher') {
    return [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { label: 'My Classes', path: '/classes', icon: BookOpen },
      { label: 'Students', path: '/students', icon: Users },
      { label: 'Attendance', path: '/attendance', icon: ClipboardList },
      { label: 'Assessments', path: '/assessments', icon: FileText },
      { label: 'Announcements', path: '/announcements', icon: Bell },
      { label: 'Calendar', path: '/calendar', icon: Calendar },
    ];
  }
  if (role === 'parent') {
    return [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { label: 'My Children', path: '/students', icon: Users },
      { label: 'Attendance', path: '/attendance', icon: ClipboardList },
      { label: 'Fees', path: '/fees', icon: DollarSign },
      { label: 'Payments', path: '/payments', icon: CreditCard },
      { label: 'Receipts', path: '/receipts', icon: FileText },
      { label: 'Report Cards', path: '/report-cards', icon: FileText },
      { label: 'Announcements', path: '/announcements', icon: Bell },
      { label: 'Calendar', path: '/calendar', icon: Calendar },
    ];
  }
  return [];
}

export default function AppLayout() {
  const { profile, currentSchool, currentRole, memberships, signOut, setCurrentSchool } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [schoolDropdownOpen, setSchoolDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const navItems = getNavItems(currentRole);
  const displayName = profile ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || profile.email : '';

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const handleSchoolSwitch = (membership: typeof memberships[0]) => {
    if (membership.school) {
      setCurrentSchool(membership.school, membership.role);
      setSchoolDropdownOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white border-b border-slate-200 px-4 h-14 flex items-center justify-between">
        <button onClick={() => setSidebarOpen(true)} className="p-2 -ml-2 text-slate-600 hover:text-slate-900">
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-teal-600" />
          <span className="font-semibold text-slate-900 text-sm">EduGrow</span>
        </div>
        <button onClick={() => setUserMenuOpen(!userMenuOpen)} className="p-2 -mr-2 text-slate-600 hover:text-slate-900">
          <User className="w-5 h-5" />
        </button>
      </header>

      {/* Mobile user menu */}
      {userMenuOpen && (
        <div className="lg:hidden fixed top-14 right-2 z-50 bg-white border border-slate-200 rounded-lg shadow-lg py-2 w-56">
          <div className="px-4 py-2 border-b border-slate-100">
            <p className="text-sm font-medium text-slate-900 truncate">{displayName}</p>
            <p className="text-xs text-slate-500 truncate">{profile?.email}</p>
          </div>
          <button
            onClick={() => { navigate('/settings'); setUserMenuOpen(false); }}
            className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
          >
            <Settings className="w-4 h-4" /> Settings
          </button>
          <button
            onClick={handleSignOut}
            className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      )}

      {/* Sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/30" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={clsx(
        'fixed top-0 left-0 z-50 h-full w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200',
        'lg:translate-x-0',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full',
      )}>
        {/* Logo area */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-teal-600" />
            <span className="font-bold text-slate-900">EduGrow</span>
          </div>
          <button className="lg:hidden p-1 text-slate-400 hover:text-slate-600" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* School selector */}
        {currentSchool && currentRole !== 'super_admin' && (
          <div className="px-3 py-3 border-b border-slate-100">
            <button
              onClick={() => setSchoolDropdownOpen(!schoolDropdownOpen)}
              className="w-full flex items-center justify-between px-3 py-2 bg-teal-50 rounded-lg text-sm"
            >
              <div className="text-left truncate">
                <p className="font-medium text-teal-900 truncate">{currentSchool.name}</p>
                <p className="text-xs text-teal-600 capitalize">{currentRole?.replace('_', ' ')}</p>
              </div>
              <ChevronDown className={clsx('w-4 h-4 text-teal-600 shrink-0 transition-transform', schoolDropdownOpen && 'rotate-180')} />
            </button>
            {schoolDropdownOpen && memberships.length > 1 && (
              <div className="mt-1 bg-white border border-slate-200 rounded-lg shadow-sm py-1">
                {memberships.map(m => (
                  <button
                    key={m.id}
                    onClick={() => handleSchoolSwitch(m)}
                    className={clsx(
                      'w-full text-left px-3 py-2 text-sm hover:bg-slate-50',
                      m.school_id === currentSchool.id && 'bg-teal-50'
                    )}
                  >
                    <p className="font-medium text-slate-900 truncate">{(m.school as any)?.name}</p>
                    <p className="text-xs text-slate-500 capitalize">{m.role.replace('_', ' ')}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {currentRole === 'super_admin' && (
          <div className="px-3 py-3 border-b border-slate-100">
            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 rounded-lg">
              <Shield className="w-4 h-4 text-amber-600" />
              <span className="text-sm font-medium text-amber-900">Platform Admin</span>
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-3">
          <ul className="space-y-0.5">
            {navItems.map(item => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-teal-50 text-teal-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  )}
                >
                  <item.icon className="w-4.5 h-4.5 shrink-0" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* User area */}
        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
              <span className="text-sm font-medium text-teal-700">
                {(profile?.first_name?.[0] || profile?.email?.[0] || '?').toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">{displayName}</p>
              <p className="text-xs text-slate-500 truncate">{profile?.email}</p>
            </div>
            <button onClick={handleSignOut} className="p-1.5 text-slate-400 hover:text-red-600 transition-colors" title="Sign out">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="lg:pl-64 pt-14 lg:pt-0">
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
