import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/hooks/useAuth';
import AuthLayout from '@/layouts/AuthLayout';
import AppLayout from '@/layouts/AppLayout';
import ProtectedRoute from '@/components/ProtectedRoute';
import LoginPage from '@/pages/auth/LoginPage';
import SignUpPage from '@/pages/auth/SignUpPage';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import DashboardPage from '@/pages/dashboard/DashboardPage';
import StudentsPage from '@/pages/students/StudentsPage';
import StudentProfilePage from '@/pages/students/StudentProfilePage';
import ParentsPage from '@/pages/parents/ParentsPage';
import TeachersPage from '@/pages/teachers/TeachersPage';
import ClassesPage from '@/pages/classes/ClassesPage';
import SettingsPage from '@/pages/settings/SettingsPage';
import AdminSchoolsPage from '@/pages/admin/AdminSchoolsPage';
import AdminSubscriptionsPage from '@/pages/admin/AdminSubscriptionsPage';
import OnboardingPage from '@/pages/onboarding/OnboardingPage';
import AttendancePage from '@/pages/attendance/AttendancePage';
import { FeesDashboard } from '@/pages/finance/FeesDashboard';
import { ParentFeesPage } from '@/pages/finance/ParentFeesPage';
import { FeeTypesPage } from '@/pages/finance/FeeTypesPage';
import { FeeStructuresPage } from '@/pages/finance/FeeStructuresPage';
import { StudentChargesPage } from '@/pages/finance/StudentChargesPage';
import { PaymentsPage } from '@/pages/finance/PaymentsPage';
import { ReceiptsPage } from '@/pages/finance/ReceiptsPage';
import PlaceholderPage from '@/pages/PlaceholderPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
        <Routes>
          {/* Auth routes */}
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/auth/signup" element={<SignUpPage />} />
            <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Onboarding */}
          <Route path="/onboarding" element={
            <ProtectedRoute>
              <OnboardingPage />
            </ProtectedRoute>
          } />

          {/* App routes */}
          <Route element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/students" element={<StudentsPage />} />
            <Route path="/students/:id" element={<StudentProfilePage />} />
            <Route path="/parents" element={<ParentsPage />} />
            <Route path="/teachers" element={<TeachersPage />} />
            <Route path="/classes" element={<ClassesPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/fees" element={<FeesDashboard />} />
            <Route path="/fees/types" element={<FeeTypesPage />} />
            <Route path="/fees/structures" element={<FeeStructuresPage />} />
            <Route path="/fees/charges" element={<StudentChargesPage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/receipts" element={<ReceiptsPage />} />
            <Route path="/assessments" element={<PlaceholderPage title="Assessments" />} />
            <Route path="/report-cards" element={<PlaceholderPage title="Report Cards" />} />
            <Route path="/announcements" element={<PlaceholderPage title="Announcements" />} />
            <Route path="/calendar" element={<PlaceholderPage title="Calendar" />} />
            <Route path="/reports" element={<PlaceholderPage title="Reports" />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Admin routes */}
            <Route path="/admin/schools" element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AdminSchoolsPage />
              </ProtectedRoute>
            } />
            <Route path="/admin/subscriptions" element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AdminSubscriptionsPage />
              </ProtectedRoute>
            } />
            <Route path="/admin/users" element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <PlaceholderPage title="User Management" />
              </ProtectedRoute>
            } />
            <Route path="/admin/activity" element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <PlaceholderPage title="System Activity" />
              </ProtectedRoute>
            } />
            <Route path="/admin/settings" element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <PlaceholderPage title="Platform Settings" />
              </ProtectedRoute>
            } />
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
