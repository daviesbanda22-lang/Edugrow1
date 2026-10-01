import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { School, UserCheck, CalendarDays, CheckCircle, ChevronRight, ChevronLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Card, Button, Input, Select } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { SCHOOL_TYPES, ZAMBIA_PROVINCES } from '@/lib/constants';

const steps = [
  { id: 1, label: 'School Details', icon: School },
  { id: 2, label: 'Admin Account', icon: UserCheck },
  { id: 3, label: 'Academic Setup', icon: CalendarDays },
  { id: 4, label: 'Confirmation', icon: CheckCircle },
];

const provinceOptions = ZAMBIA_PROVINCES.map((p) => ({ value: p, label: p }));
const schoolTypeOptions = SCHOOL_TYPES.map((t) => ({ value: t.value, label: t.label }));

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { user, profile, refreshProfile } = useAuth();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  const [schoolForm, setSchoolForm] = useState({
    name: '', school_type: '', address: '', province: '', district: '', phone: '', email: '',
  });

  const [academicForm, setAcademicForm] = useState({
    year_name: '', start_date: '', end_date: '',
    term1: 'Term 1', term2: 'Term 2', term3: 'Term 3',
  });

  const canNext = () => {
    if (step === 1) return schoolForm.name.trim() && schoolForm.school_type;
    if (step === 2) return true;
    if (step === 3) return academicForm.year_name.trim() && academicForm.start_date && academicForm.end_date;
    return true;
  };

  const handleSubmit = async () => {
    if (!user) return;
    setSaving(true);

    try {
      // 1. Create school
      const slug = schoolForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const { data: school, error: schoolErr } = await supabase
        .from('schools')
        .insert({
          name: schoolForm.name,
          slug: `${slug}-${Date.now()}`,
          school_type: schoolForm.school_type,
          address: schoolForm.address || null,
          province: schoolForm.province || null,
          district: schoolForm.district || null,
          phone: schoolForm.phone || null,
          email: schoolForm.email || null,
        })
        .select()
        .single();

      if (schoolErr || !school) throw new Error(schoolErr?.message || 'Failed to create school');

      // 2. Create membership
      const { error: memberErr } = await supabase.from('school_memberships').insert({
        school_id: school.id,
        user_id: user.id,
        role: 'school_admin',
        status: 'active',
      });
      if (memberErr) throw new Error(memberErr.message);

      // 3. Create academic year
      const { data: ay, error: ayErr } = await supabase
        .from('academic_years')
        .insert({
          school_id: school.id,
          name: academicForm.year_name,
          start_date: academicForm.start_date,
          end_date: academicForm.end_date,
          is_current: true,
        })
        .select()
        .single();

      if (ayErr || !ay) throw new Error(ayErr?.message || 'Failed to create academic year');

      // 4. Create terms
      const termNames = [academicForm.term1, academicForm.term2, academicForm.term3].filter(Boolean);
      if (termNames.length > 0) {
        const terms = termNames.map((name, i) => ({
          school_id: school.id,
          academic_year_id: ay.id,
          name,
          start_date: academicForm.start_date,
          end_date: academicForm.end_date,
          is_current: i === 0,
        }));
        const { error: termErr } = await supabase.from('terms').insert(terms);
        if (termErr) throw new Error(termErr.message);
      }

      toast.success('School created successfully! Welcome aboard 🎉');
      await refreshProfile();
      navigate('/dashboard');
    } catch (err: any) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-2xl">
        {/* Logo / Title */}
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Set Up Your School</h1>
          <p className="mt-1 text-sm text-slate-500">Complete these steps to get started with EduGrow</p>
        </div>

        {/* Stepper */}
        <nav className="mb-8">
          <ol className="flex items-center justify-between">
            {steps.map((s, i) => {
              const isActive = step === s.id;
              const isDone = step > s.id;
              return (
                <li key={s.id} className="flex flex-1 items-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <div className={clsx(
                      'flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors',
                      isDone ? 'border-teal-600 bg-teal-600 text-white' :
                      isActive ? 'border-teal-600 bg-white text-teal-600' :
                      'border-slate-300 bg-white text-slate-400',
                    )}>
                      {isDone ? <CheckCircle className="h-5 w-5" /> : <s.icon className="h-5 w-5" />}
                    </div>
                    <span className={clsx(
                      'text-xs font-medium hidden sm:block',
                      isActive || isDone ? 'text-teal-600' : 'text-slate-400',
                    )}>
                      {s.label}
                    </span>
                  </div>
                  {i < steps.length - 1 && (
                    <div className={clsx(
                      'mx-2 h-0.5 flex-1',
                      step > s.id ? 'bg-teal-600' : 'bg-slate-200',
                    )} />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Step Content */}
        <Card className="mb-6">
          {/* Step 1: School Details */}
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">School Details</h2>
              <p className="text-sm text-slate-500">Tell us about your school</p>
              <Input label="School Name" value={schoolForm.name} onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })} placeholder="e.g. Lusaka Primary School" required />
              <Select label="School Type" value={schoolForm.school_type} onChange={(e) => setSchoolForm({ ...schoolForm, school_type: e.target.value })} options={schoolTypeOptions} placeholder="Select type" />
              <Input label="Address" value={schoolForm.address} onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Province" value={schoolForm.province} onChange={(e) => setSchoolForm({ ...schoolForm, province: e.target.value })} options={provinceOptions} placeholder="Select province" />
                <Input label="District" value={schoolForm.district} onChange={(e) => setSchoolForm({ ...schoolForm, district: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Phone" value={schoolForm.phone} onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })} />
                <Input label="Email" type="email" value={schoolForm.email} onChange={(e) => setSchoolForm({ ...schoolForm, email: e.target.value })} />
              </div>
            </div>
          )}

          {/* Step 2: Admin Account */}
          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">Admin Account</h2>
              <p className="text-sm text-slate-500">You will be the school administrator</p>
              <div className="rounded-lg border border-teal-200 bg-teal-50 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-lg font-bold">
                    {(profile?.first_name?.[0] || '').toUpperCase()}{(profile?.last_name?.[0] || '').toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{profile?.first_name} {profile?.last_name}</p>
                    <p className="text-sm text-slate-600">{user?.email}</p>
                  </div>
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600 space-y-2">
                <p className="font-medium text-slate-900">As School Admin you can:</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Manage teachers, students, and parents</li>
                  <li>Set up classes and academic years</li>
                  <li>Track attendance and fees</li>
                  <li>View reports and analytics</li>
                </ul>
              </div>
            </div>
          )}

          {/* Step 3: Academic Setup */}
          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">Academic Setup</h2>
              <p className="text-sm text-slate-500">Configure your first academic year and terms</p>
              <Input label="Academic Year Name" value={academicForm.year_name} onChange={(e) => setAcademicForm({ ...academicForm, year_name: e.target.value })} placeholder="e.g. 2025 Academic Year" required />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Start Date" type="date" value={academicForm.start_date} onChange={(e) => setAcademicForm({ ...academicForm, start_date: e.target.value })} required />
                <Input label="End Date" type="date" value={academicForm.end_date} onChange={(e) => setAcademicForm({ ...academicForm, end_date: e.target.value })} required />
              </div>
              <div className="border-t border-slate-200 pt-4">
                <p className="mb-3 text-sm font-medium text-slate-700">Term Names</p>
                <div className="space-y-3">
                  <Input label="Term 1" value={academicForm.term1} onChange={(e) => setAcademicForm({ ...academicForm, term1: e.target.value })} />
                  <Input label="Term 2" value={academicForm.term2} onChange={(e) => setAcademicForm({ ...academicForm, term2: e.target.value })} />
                  <Input label="Term 3" value={academicForm.term3} onChange={(e) => setAcademicForm({ ...academicForm, term3: e.target.value })} />
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Confirmation */}
          {step === 4 && (
            <div className="space-y-6">
              <h2 className="text-lg font-semibold text-slate-900">Review & Confirm</h2>
              <p className="text-sm text-slate-500">Please review your details before creating your school</p>

              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 p-4">
                  <h3 className="mb-2 text-sm font-semibold uppercase text-slate-400">School</h3>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-slate-500">Name</dt><dd className="font-medium text-slate-900">{schoolForm.name}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Type</dt><dd className="font-medium text-slate-900">{SCHOOL_TYPES.find((t) => t.value === schoolForm.school_type)?.label || '—'}</dd></div>
                    {schoolForm.province && <div className="flex justify-between"><dt className="text-slate-500">Location</dt><dd className="font-medium text-slate-900">{schoolForm.district ? `${schoolForm.district}, ` : ''}{schoolForm.province}</dd></div>}
                  </dl>
                </div>

                <div className="rounded-lg border border-slate-200 p-4">
                  <h3 className="mb-2 text-sm font-semibold uppercase text-slate-400">Admin</h3>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-slate-500">Name</dt><dd className="font-medium text-slate-900">{profile?.first_name} {profile?.last_name}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-900">{user?.email}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Role</dt><dd className="font-medium text-teal-600">School Admin</dd></div>
                  </dl>
                </div>

                <div className="rounded-lg border border-slate-200 p-4">
                  <h3 className="mb-2 text-sm font-semibold uppercase text-slate-400">Academic Year</h3>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-slate-500">Year</dt><dd className="font-medium text-slate-900">{academicForm.year_name}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Period</dt><dd className="font-medium text-slate-900">{academicForm.start_date} → {academicForm.end_date}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Terms</dt><dd className="font-medium text-slate-900">{[academicForm.term1, academicForm.term2, academicForm.term3].filter(Boolean).join(', ')}</dd></div>
                  </dl>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Navigation */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            onClick={() => setStep(step - 1)}
            disabled={step === 1}
          >
            <ChevronLeft className="h-4 w-4" /> Back
          </Button>

          {step < 4 ? (
            <Button onClick={() => setStep(step + 1)} disabled={!canNext()}>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button onClick={handleSubmit} loading={saving}>
              Create School <CheckCircle className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
