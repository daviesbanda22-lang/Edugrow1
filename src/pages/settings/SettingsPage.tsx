import { useState, useEffect, useRef } from 'react';
import { Save, Upload, User, Building2, CalendarRange, Camera } from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Card, Button, Input, Select, LoadingSpinner } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import { uploadAvatar } from '@/lib/upload';
import { SCHOOL_TYPES, ZAMBIA_PROVINCES } from '@/lib/constants';
import AcademicYearManager from './AcademicYearManager';

type TabKey = 'profile' | 'school' | 'academic';

const TABS: { key: TabKey; label: string; shortLabel: string; icon: typeof User; adminOnly: boolean }[] = [
  { key: 'profile', label: 'Profile', shortLabel: 'Profile', icon: User, adminOnly: false },
  { key: 'school', label: 'School Profile', shortLabel: 'School', icon: Building2, adminOnly: true },
  { key: 'academic', label: 'Academic Years', shortLabel: 'Years', icon: CalendarRange, adminOnly: true },
];

export default function SettingsPage() {
  const { profile, currentSchool, currentRole, refreshProfile } = useAuth();
  const isAdmin = currentRole === 'school_admin' || currentRole === 'super_admin';

  const [tab, setTab] = useState<TabKey>('profile');
  const [loading, setLoading] = useState(true);

  // Profile form
  const [profileForm, setProfileForm] = useState({
    first_name: '', last_name: '', phone: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // School form
  const [schoolForm, setSchoolForm] = useState({
    name: '', school_type: '', description: '', address: '',
    province: '', district: '', phone: '', email: '', website: '',
  });
  const [savingSchool, setSavingSchool] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setProfileForm({
        first_name: profile.first_name || '',
        last_name: profile.last_name || '',
        phone: profile.phone || '',
      });
    }
    if (currentSchool) {
      setSchoolForm({
        name: currentSchool.name || '',
        school_type: currentSchool.school_type || '',
        description: currentSchool.description || '',
        address: currentSchool.address || '',
        province: currentSchool.province || '',
        district: currentSchool.district || '',
        phone: currentSchool.phone || '',
        email: currentSchool.email || '',
        website: currentSchool.website || '',
      });
      setLogoUrl(currentSchool.logo_url);
    }
    setLoading(false);
  }, [profile, currentSchool]);

  // ── Profile save ──────────────────────────────────────────────
  const handleSaveProfile = async () => {
    if (!profile) return;
    if (!profileForm.first_name.trim() || !profileForm.last_name.trim()) {
      toast.error('Name fields are required'); return;
    }
    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        first_name: profileForm.first_name.trim(),
        last_name: profileForm.last_name.trim(),
        phone: profileForm.phone || null,
      })
      .eq('id', profile.id);

    if (error) {
      toast.error('Failed to update profile');
    } else {
      toast.success('Profile updated');
      await refreshProfile();
    }
    setSavingProfile(false);
  };

  // ── Logo upload ───────────────────────────────────────────────
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentSchool) return;
    setUploadingLogo(true);
    const url = await uploadAvatar(file, 'logos', currentSchool.id);
    if (!url) {
      toast.error('Upload failed — check file type (jpg/png/webp) and size (max 2 MB)');
      setUploadingLogo(false);
      return;
    }
    const { error } = await supabase
      .from('schools')
      .update({ logo_url: url })
      .eq('id', currentSchool.id);

    if (error) {
      toast.error('Failed to save logo');
    } else {
      setLogoUrl(url);
      toast.success('Logo updated');
      await refreshProfile();
    }
    setUploadingLogo(false);
    // Reset file input so same file can be re-selected
    if (logoRef.current) logoRef.current.value = '';
  };

  // ── School save ───────────────────────────────────────────────
  const handleSaveSchool = async () => {
    if (!currentSchool) return;
    if (!schoolForm.name.trim()) { toast.error('School name is required'); return; }
    setSavingSchool(true);
    const { error } = await supabase
      .from('schools')
      .update({
        name: schoolForm.name.trim(),
        school_type: schoolForm.school_type || null,
        description: schoolForm.description || null,
        address: schoolForm.address || null,
        province: schoolForm.province || null,
        district: schoolForm.district || null,
        phone: schoolForm.phone || null,
        email: schoolForm.email || null,
        website: schoolForm.website || null,
      })
      .eq('id', currentSchool.id);

    if (error) {
      toast.error('Failed to update school settings');
    } else {
      await createAuditLog({
        schoolId: currentSchool.id,
        action: 'update',
        entityType: 'school',
        entityId: currentSchool.id,
        metadata: { name: schoolForm.name },
      });
      toast.success('School settings updated');
      await refreshProfile();
    }
    setSavingSchool(false);
  };

  // ── Helpers ───────────────────────────────────────────────────
  const provinceOptions = ZAMBIA_PROVINCES.map((p) => ({ value: p, label: p }));
  const schoolTypeOptions = SCHOOL_TYPES.map((t) => ({ value: t.value, label: t.label }));
  const visibleTabs = TABS.filter((t) => !t.adminOnly || isAdmin);

  if (loading) return <LoadingSpinner size="lg" className="py-32" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">Manage your profile, school, and academic calendar</p>
      </div>

      {/* Tab bar */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6" aria-label="Settings tabs">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={clsx(
                  'flex items-center gap-1.5 whitespace-nowrap border-b-2 pb-3 pt-1 text-sm font-medium transition-colors',
                  active
                    ? 'border-teal-600 text-teal-600'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700',
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{t.label}</span>
                <span className="sm:hidden">{t.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ─── Profile Tab ─────────────────────────────────────── */}
      {tab === 'profile' && (
        <Card>
          <h2 className="text-lg font-semibold text-slate-900">Profile Settings</h2>
          <p className="mb-6 text-sm text-slate-500">Update your personal information</p>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="First Name"
                value={profileForm.first_name}
                onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                required
              />
              <Input
                label="Last Name"
                value={profileForm.last_name}
                onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                required
              />
            </div>
            <Input
              label="Email"
              value={profile?.email || ''}
              disabled
              helperText="Email cannot be changed here"
            />
            <Input
              label="Phone"
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
            />
            <div className="flex justify-end pt-2">
              <Button onClick={handleSaveProfile} loading={savingProfile}>
                <Save className="h-4 w-4" /> Save Profile
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* ─── School Profile Tab ──────────────────────────────── */}
      {tab === 'school' && isAdmin && currentSchool && (
        <Card>
          <h2 className="text-lg font-semibold text-slate-900">School Profile</h2>
          <p className="mb-6 text-sm text-slate-500">Manage your school's information and branding</p>

          <div className="space-y-6">
            {/* Logo upload */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">School Logo</label>
              <div className="flex items-center gap-4">
                <div
                  className={clsx(
                    'flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50',
                    uploadingLogo && 'animate-pulse',
                  )}
                >
                  {logoUrl ? (
                    <img src={logoUrl} alt="School logo" className="h-full w-full object-cover" />
                  ) : (
                    <Camera className="h-8 w-8 text-slate-300" />
                  )}
                </div>
                <div>
                  <Button
                    variant="secondary" size="sm"
                    onClick={() => logoRef.current?.click()}
                    loading={uploadingLogo}
                  >
                    <Upload className="h-4 w-4" /> {logoUrl ? 'Change Logo' : 'Upload Logo'}
                  </Button>
                  <p className="mt-1 text-xs text-slate-400">JPG, PNG, or WebP. Max 2 MB.</p>
                </div>
                <input
                  ref={logoRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
              </div>
            </div>

            {/* School fields */}
            <Input
              label="School Name"
              value={schoolForm.name}
              onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
              required
            />
            <Select
              label="School Type"
              value={schoolForm.school_type}
              onChange={(e) => setSchoolForm({ ...schoolForm, school_type: e.target.value })}
              options={schoolTypeOptions}
              placeholder="Select school type"
            />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Description</label>
              <textarea
                value={schoolForm.description}
                onChange={(e) => setSchoolForm({ ...schoolForm, description: e.target.value })}
                rows={3}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition-colors focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-200"
                placeholder="Brief description of the school…"
              />
            </div>

            <Input
              label="Address"
              value={schoolForm.address}
              onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Province"
                value={schoolForm.province}
                onChange={(e) => setSchoolForm({ ...schoolForm, province: e.target.value })}
                options={provinceOptions}
                placeholder="Select province"
              />
              <Input
                label="District"
                value={schoolForm.district}
                onChange={(e) => setSchoolForm({ ...schoolForm, district: e.target.value })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Phone"
                value={schoolForm.phone}
                onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })}
              />
              <Input
                label="Email"
                type="email"
                value={schoolForm.email}
                onChange={(e) => setSchoolForm({ ...schoolForm, email: e.target.value })}
              />
            </div>
            <Input
              label="Website"
              value={schoolForm.website}
              onChange={(e) => setSchoolForm({ ...schoolForm, website: e.target.value })}
              placeholder="https://…"
            />

            <div className="flex justify-end pt-2">
              <Button onClick={handleSaveSchool} loading={savingSchool}>
                <Save className="h-4 w-4" /> Save School Settings
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* ─── Academic Years Tab ──────────────────────────────── */}
      {tab === 'academic' && isAdmin && currentSchool && (
        <AcademicYearManager schoolId={currentSchool.id} />
      )}
    </div>
  );
}
