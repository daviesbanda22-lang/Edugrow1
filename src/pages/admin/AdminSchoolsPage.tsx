import { useEffect, useState } from 'react';
import {
  Card,
  Badge,
  Input,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  Th,
  Td,
  TableEmpty,
  LoadingSpinner,
  EmptyState,
} from '@/components/ui';
import { Select } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import type { School } from '@/types';
import { SCHOOL_TYPES } from '@/lib/constants';
import { format } from 'date-fns';
import {
  Search,
  Building2,
  MapPin,
  Phone,
  Mail,
  Calendar,
  ChevronDown,
  ChevronUp,
  GraduationCap,
} from 'lucide-react';
import toast from 'react-hot-toast';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'trial', label: 'Trial' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'inactive', label: 'Inactive' },
];

const statusBadge = (status: string) => {
  const map: Record<string, { color: 'success' | 'info' | 'danger' | 'default'; label: string }> = {
    active: { color: 'success', label: 'Active' },
    trial: { color: 'info', label: 'Trial' },
    suspended: { color: 'danger', label: 'Suspended' },
    inactive: { color: 'default', label: 'Inactive' },
  };
  const cfg = map[status] ?? { color: 'default' as const, label: status };
  return <Badge color={cfg.color}>{cfg.label}</Badge>;
};

const typeBadge = (type: string) => {
  const label = SCHOOL_TYPES.find((t) => t.value === type)?.label ?? type;
  const colorMap: Record<string, 'info' | 'success' | 'warning' | 'default'> = {
    pre_primary: 'info',
    primary: 'success',
    secondary: 'warning',
    combined: 'default',
  };
  return <Badge color={colorMap[type] ?? 'default'}>{label}</Badge>;
};

export default function AdminSchoolsPage() {
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    fetchSchools();
  }, []);

  async function fetchSchools() {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('schools')
      .select('*')
      .order('created_at', { ascending: false });

    if (err) {
      setError(err.message);
      toast.error('Failed to load schools');
    } else {
      setSchools(data ?? []);
    }
    setLoading(false);
  }

  const filtered = schools.filter((s) => {
    const matchesSearch =
      !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.slug.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (loading) return <LoadingSpinner size="lg" />;

  if (error) {
    return (
      <EmptyState
        icon={Building2}
        title="Failed to load schools"
        description={error}
        actionLabel="Retry"
        onAction={fetchSchools}
      />
    );
  }

  const expanded = expandedId ? schools.find((s) => s.id === expandedId) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Schools</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage all registered schools &middot;{' '}
          <span className="font-medium text-teal-600">{filtered.length}</span> of{' '}
          {schools.length} shown
        </p>
      </div>

      {/* Filters */}
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search by name or slug…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* Desktop table */}
      <Card padding="none" className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <Th>Name</Th>
              <Th>Type</Th>
              <Th>Province / District</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={6} message="No schools match your filters." />
            ) : (
              filtered.map((school) => (
                <TableRow
                  key={school.id}
                  className="cursor-pointer hover:bg-slate-50"
                  onClick={() =>
                    setExpandedId(expandedId === school.id ? null : school.id)
                  }
                >
                  <Td>
                    <div className="font-medium text-slate-900">{school.name}</div>
                    <div className="text-xs text-slate-400">{school.slug}</div>
                  </Td>
                  <Td>{typeBadge(school.school_type)}</Td>
                  <Td>
                    {school.province || school.district ? (
                      <span className="text-sm text-slate-600">
                        {[school.province, school.district].filter(Boolean).join(' / ')}
                      </span>
                    ) : (
                      <span className="text-sm text-slate-400">—</span>
                    )}
                  </Td>
                  <Td>{statusBadge(school.status)}</Td>
                  <Td className="text-sm text-slate-500">
                    {format(new Date(school.created_at), 'dd MMM yyyy')}
                  </Td>
                  <Td>
                    {expandedId === school.id ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </Td>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No schools found"
            description="Try adjusting your search or filters."
          />
        ) : (
          filtered.map((school) => (
            <Card
              key={school.id}
              className="cursor-pointer transition-shadow hover:shadow-md"
              onClick={() =>
                setExpandedId(expandedId === school.id ? null : school.id)
              }
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-slate-900">{school.name}</p>
                  <p className="text-xs text-slate-400">{school.slug}</p>
                </div>
                {statusBadge(school.status)}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                {typeBadge(school.school_type)}
                {(school.province || school.district) && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {[school.province, school.district].filter(Boolean).join(' / ')}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {format(new Date(school.created_at), 'dd MMM yyyy')}
                </span>
              </div>

              {expandedId === school.id && <SchoolDetail school={school} />}
            </Card>
          ))
        )}
      </div>

      {/* Expanded detail panel (desktop) */}
      {expanded && (
        <div className="hidden md:block">
          <Card>
            <SchoolDetail school={expanded} />
          </Card>
        </div>
      )}
    </div>
  );
}

function SchoolDetail({ school }: { school: School }) {
  return (
    <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
      <InfoRow icon={Building2} label="Address" value={school.address} />
      <InfoRow icon={MapPin} label="Province" value={school.province} />
      <InfoRow icon={MapPin} label="District" value={school.district} />
      <InfoRow icon={Phone} label="Phone" value={school.phone} />
      <InfoRow icon={Mail} label="Email" value={school.email} />
      <InfoRow
        icon={GraduationCap}
        label="Type"
        value={SCHOOL_TYPES.find((t) => t.value === school.school_type)?.label ?? school.school_type}
      />
      <InfoRow
        icon={Calendar}
        label="Last updated"
        value={format(new Date(school.updated_at), 'dd MMM yyyy, HH:mm')}
      />
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-start gap-2 text-sm">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
      <div>
        <span className="text-slate-400">{label}: </span>
        <span className="text-slate-700">{value || '—'}</span>
      </div>
    </div>
  );
}
