import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  Crown,
  Database,
  Download,
  HardDrive,
  Loader2,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getPlanLimits, PlanTier } from '../../config/plans';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { compareAlpha } from '../../utils/sortUtils';
import { ExportModal } from '../common/ExportModal';
import { GlassDatePicker } from '../common/GlassDatePicker';
import { GlassSelectModal } from '../common/GlassSelectModal';

interface AdminUserRow {
  id: string;
  email: string;
  username?: string;
  locale: 'en' | 'es';
  createdAt: string;
  lastActiveAt: string;
  inactivityWarnedAt: string | null;
  daysInactive: number;
  daysUntilPurge: number | null;
  isExemptFromPurge: boolean;
  planTier: PlanTier;
  rawPlanTier: PlanTier;
  status: string;
  isLifetime: boolean;
  isSuperAdmin: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  counts: {
    accounts: number;
    transactions: number;
    deferredPlans: number;
    budgets: number;
    goals: number;
    recurringRules: number;
    loans: number;
    activeDevices: number;
  };
  estimatedBytes: number;
}

interface AdminKpis {
  totalUsers: number;
  freeUsers: number;
  plusUsers: number;
  proUsers: number;
  lifetimeUsers: number;
  trialingUsers: number;
  superAdminsCount: number;
  active7d: number;
  active30d: number;
  atRiskInactive83d: number;
  databaseBytes: number;
  totalEstimatedUserBytes: number;
  totalRecords: number;
}

interface DropdownOption {
  id: string;
  label: string;
}

type PlanFilter = 'all' | 'free' | 'plus' | 'pro' | 'lifetime' | 'trialing';
type RoleFilter = 'all' | 'super_admin' | 'regular';
type ActivityFilter = 'all' | 'active_7d' | 'active_30d' | 'at_risk';
type AdminSortBy = 'storage' | 'transactions' | 'lastActive' | 'email';

const FREE_DB_LIMIT_BYTES = 500 * 1024 * 1024; // 500 MB

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatLimit(val: number): string {
  return Number.isFinite(val) ? String(val) : '∞';
}

function getEmailInitials(email: string): string {
  const prefix = email.split('@')[0] || 'G';
  const parts = prefix.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return prefix.slice(0, 2).toUpperCase();
}

function GlassFilterDropdown({
  icon: Icon,
  title,
  value,
  options,
  onChange,
  isFiltered = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  value: string;
  options: DropdownOption[];
  onChange: (id: string) => void;
  isFiltered?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const activeOption = options.find((o) => o.id === value) ?? options[0];

  return (
    <div className="relative w-auto sm:w-full lg:w-auto shrink-0">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        className={`w-auto sm:w-full h-11 flex items-center justify-between gap-2.5 rounded-xl border px-3.5 text-sm font-medium backdrop-blur-xl transition-all active:scale-[0.98] whitespace-nowrap ${
          isFiltered
            ? 'bg-dynamic-accent-soft border-dynamic-accent text-white'
            : 'bg-[#333333]/35 border-white/[0.08] text-white hover:border-white/[0.16]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Icon className="text-dynamic-accent h-4 w-4 shrink-0" />
          <span className="truncate">{activeOption?.label}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#B8B8BE] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <GlassSelectModal
        isOpen={open}
        title={title}
        value={value}
        options={options}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

export function AdminPanelView() {
  const { user } = useAuth();
  const { isSuperAdmin, refreshSubscription } = useSubscription();
  const { t } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kpis, setKpis] = useState<AdminKpis | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & Sort
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [sortBy, setSortBy] = useState<AdminSortBy>('storage');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Export menu
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Create User Modal & Custom Select Pickers
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newTier, setNewTier] = useState<'free' | 'plus' | 'pro' | 'lifetime'>('free');
  const [newSuperAdmin, setNewSuperAdmin] = useState(false);
  const [tierSelectOpen, setTierSelectOpen] = useState(false);

  // Manage User Modal
  const [managingUser, setManagingUser] = useState<AdminUserRow | null>(null);
  const [managePlanChoice, setManagePlanChoice] = useState<'free' | 'plus' | 'pro' | 'trial'>('free');
  const [manageTrialDate, setManageTrialDate] = useState('');

  // Confirmation Modals
  const [confirmAdminTarget, setConfirmAdminTarget] = useState<AdminUserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const callAdminApi = useCallback(async (payload: Record<string, unknown>) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured');
    }
    const { data, error: fnErr } = await supabase.functions.invoke('admin-api', {
      body: payload,
    });
    if (fnErr) {
      throw new Error(fnErr.message || 'Admin API request failed');
    }
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      throw new Error(String((data as { error: string }).error));
    }
    return data;
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await callAdminApi({ action: 'overview' })) as {
        kpis: AdminKpis;
        users: AdminUserRow[];
      };
      setKpis(res.kpis);
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin overview');
    } finally {
      setLoading(false);
    }
  }, [callAdminApi]);

  useEffect(() => {
    if (isSuperAdmin) {
      void loadOverview();
    }
  }, [isSuperAdmin, loadOverview]);

  const planFilterOptions: DropdownOption[] = useMemo(
    () => [
      { id: 'all', label: t('admin.filter.allPlans') },
      { id: 'free', label: 'Free' },
      { id: 'plus', label: 'Plus' },
      { id: 'pro', label: 'Pro' },
      { id: 'lifetime', label: 'Lifetime VIP' },
      { id: 'trialing', label: 'Pro Trial' },
    ],
    [t]
  );

  const roleFilterOptions: DropdownOption[] = useMemo(
    () => [
      { id: 'all', label: t('admin.filter.allRoles') },
      { id: 'super_admin', label: 'Super Admins' },
      { id: 'regular', label: t('admin.filter.regularUsers') },
    ],
    [t]
  );

  const activityFilterOptions: DropdownOption[] = useMemo(
    () => [
      { id: 'all', label: t('admin.filter.allActivity') },
      { id: 'active_7d', label: 'Active 7d' },
      { id: 'active_30d', label: 'Active 30d' },
      { id: 'at_risk', label: t('admin.filter.atRisk') },
    ],
    [t]
  );

  const sortOptions: DropdownOption[] = useMemo(
    () => [
      { id: 'storage', label: t('admin.sort.storage') },
      { id: 'transactions', label: t('admin.sort.transactions') },
      { id: 'lastActive', label: t('admin.sort.lastActive') },
      { id: 'email', label: t('admin.sort.email') },
    ],
    [t]
  );

  const createTierOptions: DropdownOption[] = [
    { id: 'free', label: 'Free' },
    { id: 'plus', label: 'Plus' },
    { id: 'pro', label: 'Pro' },
    { id: 'lifetime', label: 'Pro Full (Lifetime VIP)' },
  ];

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (q && !u.email.toLowerCase().includes(q) && !u.id.toLowerCase().includes(q)) {
        return false;
      }
      if (planFilter === 'lifetime' && !u.isLifetime) return false;
      if (planFilter === 'trialing' && (u.isLifetime || u.status !== 'trialing')) return false;
      if (
        (planFilter === 'free' || planFilter === 'plus' || planFilter === 'pro') &&
        (u.isLifetime || u.status === 'trialing' || u.planTier !== planFilter)
      ) {
        return false;
      }
      if (roleFilter === 'super_admin' && !u.isSuperAdmin) return false;
      if (roleFilter === 'regular' && u.isSuperAdmin) return false;
      if (activityFilter === 'active_7d' && u.daysInactive > 7) return false;
      if (activityFilter === 'active_30d' && u.daysInactive > 30) return false;
      if (activityFilter === 'at_risk' && (u.isExemptFromPurge || u.daysInactive < 83)) {
        return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'email') return compareAlpha(a.email, b.email) * dir;
      if (sortBy === 'transactions') {
        return (a.counts.transactions - b.counts.transactions) * dir;
      }
      if (sortBy === 'lastActive') {
        return a.lastActiveAt.localeCompare(b.lastActiveAt) * dir;
      }
      return (a.estimatedBytes - b.estimatedBytes) * dir;
    });
  }, [users, search, planFilter, roleFilter, activityFilter, sortBy, sortDir]);

  const handleExportReport = (format: 'csv' | 'json') => {
    setExportMenuOpen(false);
    const stamp = new Date().toISOString().slice(0, 10);
    let content = '';
    let mime = 'application/json';
    let ext = 'json';

    if (format === 'json') {
      content = JSON.stringify(
        { exportedAt: new Date().toISOString(), kpis, users: filteredUsers },
        null,
        2
      );
    } else {
      mime = 'text/csv;charset=utf-8;';
      ext = 'csv';
      const headers = [
        'Email',
        'User ID',
        'Role',
        'Plan',
        'Status',
        'Locale',
        'Last Active',
        'Days Until Purge',
        'Accounts',
        'Transactions',
        'Deferred Plans',
        'Budgets',
        'Goals',
        'Recurring Rules',
        'Loans',
        'Active Devices',
        'Estimated Bytes',
      ];
      const rows = filteredUsers.map((u) => [
        u.email,
        u.id,
        u.isSuperAdmin ? 'Super Admin' : 'User',
        u.isLifetime ? 'Pro Full (Lifetime)' : u.planTier,
        u.status,
        u.locale,
        u.lastActiveAt,
        u.daysUntilPurge === null ? 'Exempt' : String(u.daysUntilPurge),
        u.counts.accounts,
        u.counts.transactions,
        u.counts.deferredPlans,
        u.counts.budgets,
        u.counts.goals,
        u.counts.recurringRules,
        u.counts.loans,
        u.counts.activeDevices,
        u.estimatedBytes,
      ]);
      content = [
        headers.join(','),
        ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')),
      ].join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `growy-admin-users-${stamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create_user');
    setError(null);
    try {
      const res = (await callAdminApi({
        action: 'create_user',
        email: newEmail,
        username: newUsername.trim() || undefined,
        password: newPassword,
        tier: newTier,
        grantSuperAdmin: newSuperAdmin,
      })) as { emailSent?: boolean; emailError?: string | null } | undefined;
      setCreateOpen(false);
      setNewEmail('');
      setNewUsername('');
      setNewPassword('');
      setNewSuperAdmin(false);
      if (res?.emailSent === false) {
        setToast(
          t('admin.toast.userCreatedEmailFailed').replace(
            '{error}',
            res.emailError ?? 'Unknown error'
          )
        );
      } else {
        setToast(t('admin.toast.userCreatedEmailSent'));
      }
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendConfirmation = async (target: AdminUserRow) => {
    setBusyAction(`confirm_${target.id}`);
    setError(null);
    try {
      await callAdminApi({
        action: 'send_confirmation_email',
        targetUserId: target.id,
      });
      setToast(t('admin.toast.confirmationSent').replace('{email}', target.email));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.toast.confirmationFailed'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleLifetime = async (target: AdminUserRow) => {
    setBusyAction(`lifetime_${target.id}`);
    try {
      await callAdminApi({
        action: 'set_lifetime',
        targetUserId: target.id,
        isLifetime: !target.isLifetime,
      });
      setToast(t('admin.toast.updated'));
      await loadOverview();
      await refreshSubscription();
      if (managingUser?.id === target.id) setManagingUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update lifetime status');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdatePlan = async (target: AdminUserRow) => {
    setBusyAction(`plan_${target.id}`);
    try {
      await callAdminApi({
        action: 'update_plan',
        targetUserId: target.id,
        tier: managePlanChoice,
        trialEndsAt:
          managePlanChoice === 'trial' && manageTrialDate ? manageTrialDate : undefined,
      });
      setToast(t('admin.toast.updated'));
      setManagingUser(null);
      await loadOverview();
      await refreshSubscription();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update plan');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeDevices = async (target: AdminUserRow) => {
    setBusyAction(`devices_${target.id}`);
    try {
      await callAdminApi({
        action: 'revoke_all_devices',
        targetUserId: target.id,
      });
      setToast(t('admin.toast.devicesRevoked'));
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke devices');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetUserTour = async (target: AdminUserRow) => {
    setBusyAction(`tour_${target.id}`);
    try {
      await callAdminApi({
        action: 'reset_user_tour',
        targetUserId: target.id,
      });
      setToast(t('admin.toast.tourReset'));
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset tour');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmSuperAdminToggle = async () => {
    if (!confirmAdminTarget) return;
    setBusyAction(`admin_${confirmAdminTarget.id}`);
    try {
      await callAdminApi({
        action: 'set_super_admin',
        targetUserId: confirmAdminTarget.id,
        isSuperAdmin: !confirmAdminTarget.isSuperAdmin,
      });
      setToast(t('admin.toast.updated'));
      setConfirmAdminTarget(null);
      setManagingUser(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Super Admin role');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget || deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setBusyAction(`delete_${deleteTarget.id}`);
    try {
      await callAdminApi({
        action: 'delete_user',
        targetUserId: deleteTarget.id,
      });
      setToast(t('admin.toast.userDeleted'));
      setDeleteTarget(null);
      setDeleteConfirmText('');
      setManagingUser(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    } finally {
      setBusyAction(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="glass-card p-8 text-center space-y-3">
        <ShieldAlert className="h-8 w-8 text-coral mx-auto" />
        <h2 className="font-display text-lg font-semibold text-white">
          {t('admin.unauthorizedTitle')}
        </h2>
        <p className="text-sm text-[#B8B8BE]">{t('admin.unauthorizedDesc')}</p>
      </div>
    );
  }

  const dbUsagePct = kpis
    ? Math.min(100, (kpis.databaseBytes / FREE_DB_LIMIT_BYTES) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Universal Page Header */}
      <div className="glass-card p-6 sm:p-7 rounded-3xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {t('admin.title')}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-dynamic-accent/40 bg-dynamic-accent-subtle px-3 py-1 text-xs font-semibold text-dynamic-accent">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Super Admin</span>
            </span>
          </div>
          <p className="text-sm text-[#B8B8BE] leading-relaxed">{t('admin.subtitle')}</p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
          <button
            type="button"
            disabled={filteredUsers.length === 0}
            onClick={() => setExportMenuOpen(true)}
            className="w-full sm:w-auto inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 text-sm font-medium text-white hover:bg-white/[0.1] active:scale-[0.98] transition-all disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-dynamic-accent shrink-0" />
            <span>{t('accounts.export')}</span>
          </button>

          <ExportModal
            isOpen={exportMenuOpen}
            onClose={() => setExportMenuOpen(false)}
            options={[
              {
                id: 'csv',
                label: 'CSV (.csv)',
                icon: 'spreadsheet',
                onSelect: () => handleExportReport('csv'),
              },
              {
                id: 'json',
                label: 'JSON (.json)',
                icon: 'json',
                onSelect: () => handleExportReport('json'),
              },
            ]}
          />

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            style={{ color: 'var(--accent-foreground)' }}
            className="bg-dynamic-accent w-full sm:w-auto inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
          >
            <Plus className="h-4 w-4 stroke-[2.5] shrink-0" />
            <span>{t('admin.createUserBtn')}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-coral/35 bg-coral/10 px-4 py-3 text-sm text-coral flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 text-coral hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* System Overview KPIs (Matching OverviewView Bento KPI Style) */}
      {kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="glass-card p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#B8B8BE]">{t('admin.kpi.totalUsers')}</span>
              <div className="bg-dynamic-accent-soft text-dynamic-accent flex h-8 w-8 items-center justify-center rounded-xl">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
              {kpis.totalUsers}
            </p>
            <p className="text-xs text-[#B8B8BE] leading-relaxed tabular-nums">
              Free: {kpis.freeUsers} · Plus: {kpis.plusUsers} · Pro: {kpis.proUsers} · VIP:{' '}
              {kpis.lifetimeUsers} · Trial: {kpis.trialingUsers} · Admins: {kpis.superAdminsCount}
            </p>
          </div>

          <div className="glass-card p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#B8B8BE]">{t('admin.kpi.activity')}</span>
              <div className="bg-dynamic-accent-soft text-dynamic-accent flex h-8 w-8 items-center justify-center rounded-xl">
                <Sparkles className="h-4 w-4" />
              </div>
            </div>
            <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
              {kpis.active7d}{' '}
              <span className="text-sm font-medium text-[#B8B8BE]">/ 7d</span>
            </p>
            <p className="text-xs text-[#B8B8BE] tabular-nums">
              30d: {kpis.active30d} ·{' '}
              <span className={kpis.atRiskInactive83d > 0 ? 'text-amber-300 font-semibold' : ''}>
                {t('admin.kpi.atRisk')}: {kpis.atRiskInactive83d}
              </span>
            </p>
          </div>

          <div className="glass-card p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#B8B8BE]">{t('admin.kpi.dbStorage')}</span>
              <div className="bg-dynamic-accent-soft text-dynamic-accent flex h-8 w-8 items-center justify-center rounded-xl">
                <Database className="h-4 w-4" />
              </div>
            </div>
            <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
              {formatBytes(kpis.databaseBytes)}{' '}
              <span className="text-xs font-normal text-[#B8B8BE]">/ 500 MB</span>
            </p>
            <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.max(2, dbUsagePct)}%`,
                  backgroundColor:
                    dbUsagePct >= 90 ? '#F2998D' : dbUsagePct >= 75 ? '#FBBF24' : '#97f2cc',
                }}
              />
            </div>
          </div>

          <div className="glass-card p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#B8B8BE]">{t('admin.kpi.totalRecords')}</span>
              <div className="bg-dynamic-accent-soft text-dynamic-accent flex h-8 w-8 items-center justify-center rounded-xl">
                <HardDrive className="h-4 w-4" />
              </div>
            </div>
            <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
              {kpis.totalRecords.toLocaleString()}
            </p>
            <p className="text-xs text-[#B8B8BE] tabular-nums">
              {t('admin.kpi.userPayload')}: {formatBytes(kpis.totalEstimatedUserBytes)}
            </p>
          </div>
        </div>
      )}

      {/* Standardized Search, Filter & Sort Toolbar (Zero Native <select>) */}
      <div className="space-y-2.5">
        <div className="flex flex-col xl:flex-row gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 z-10 h-4 w-4 text-[#8E8E93] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.searchPlaceholder')}
              className="focus-dynamic-accent w-full h-11 rounded-xl bg-[#333333]/35 backdrop-blur-xl border border-white/[0.08] pl-10 pr-4 text-base sm:text-sm text-white placeholder:text-white/35 outline-none transition-all"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:flex xl:flex-wrap sm:gap-3">
            <GlassFilterDropdown
              icon={Crown}
              title={t('admin.filter.allPlans')}
              value={planFilter}
              options={planFilterOptions}
              onChange={(v) => setPlanFilter(v as PlanFilter)}
              isFiltered={planFilter !== 'all'}
            />

            <GlassFilterDropdown
              icon={Shield}
              title={t('admin.filter.allRoles')}
              value={roleFilter}
              options={roleFilterOptions}
              onChange={(v) => setRoleFilter(v as RoleFilter)}
              isFiltered={roleFilter !== 'all'}
            />

            <GlassFilterDropdown
              icon={Sparkles}
              title={t('admin.filter.allActivity')}
              value={activityFilter}
              options={activityFilterOptions}
              onChange={(v) => setActivityFilter(v as ActivityFilter)}
              isFiltered={activityFilter !== 'all'}
            />

            <GlassFilterDropdown
              icon={ArrowUpDown}
              title={t('admin.sort.storage')}
              value={sortBy}
              options={sortOptions}
              onChange={(v) => setSortBy(v as AdminSortBy)}
            />

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                aria-label="Toggle sort direction"
                className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-[#333333]/35 text-[#B8B8BE] hover:text-white hover:border-white/[0.16] transition-all active:scale-95"
              >
                {sortDir === 'asc' ? (
                  <ArrowUp className="h-4 w-4 text-dynamic-accent" />
                ) : (
                  <ArrowDown className="h-4 w-4 text-dynamic-accent" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void loadOverview()}
                disabled={loading}
                aria-label="Refresh"
                className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-[#333333]/35 text-[#B8B8BE] hover:text-white hover:border-white/[0.16] transition-all active:scale-95"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? 'animate-spin text-dynamic-accent' : ''}`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Per-User Detailed Cards */}
      {loading && users.length === 0 ? (
        <div className="glass-card p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-dynamic-accent" />
          <p className="text-sm text-[#B8B8BE]">{t('admin.loading')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUsers.map((u) => {
            const limits = getPlanLimits(u.planTier);
            const isSelf = u.id === user?.id;
            return (
              <div
                key={u.id}
                className="glass-card p-5 space-y-4 border border-white/[0.08] hover:border-white/[0.15] transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="bg-dynamic-accent-soft text-dynamic-accent border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border text-xs font-display font-semibold">
                      {getEmailInitials(u.email)}
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-semibold text-white break-all">
                          {u.email}
                        </span>
                        {u.isSuperAdmin && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-dynamic-accent/45 bg-dynamic-accent-subtle px-2.5 py-0.5 text-[11px] font-semibold text-dynamic-accent">
                            <Shield className="h-3 w-3" />
                            <span>Super Admin</span>
                          </span>
                        )}
                        {u.isLifetime ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-dynamic-accent/40 bg-dynamic-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-dynamic-accent">
                            <Crown className="h-3 w-3" />
                            <span>Pro Full · Lifetime VIP</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-white/[0.12] bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-white uppercase">
                            {u.status === 'trialing' ? 'Pro Trial' : u.planTier}
                          </span>
                        )}
                        <span className="rounded-md bg-black/30 border border-white/[0.08] px-2 py-0.5 font-mono text-[11px] text-[#B8B8BE] uppercase">
                          {u.locale}
                        </span>
                      </div>
                      <p className="text-xs text-[#B8B8BE] tabular-nums">
                        <span className="font-mono text-[#97f2cc]/90">
                          @{u.username || u.email}
                        </span>{' '}
                        · ID: <span className="font-mono">{u.id.slice(0, 8)}…</span> ·{' '}
                        {t('admin.lastActive')}: {u.lastActiveAt.slice(0, 10)} ({u.daysInactive}d) ·{' '}
                        {u.isExemptFromPurge ? (
                          <span className="text-dynamic-accent">{t('admin.exemptPurge')}</span>
                        ) : (
                          <span
                            className={
                              u.daysUntilPurge !== null && u.daysUntilPurge <= 7
                                ? 'text-amber-300 font-semibold'
                                : ''
                            }
                          >
                            {t('admin.purgeIn').replace('{days}', String(u.daysUntilPurge ?? 90))}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-13 sm:pl-0">
                    <span className="rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-xs font-semibold text-dynamic-accent tabular-nums whitespace-nowrap">
                      {formatBytes(u.estimatedBytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSendConfirmation(u)}
                      disabled={busyAction === `confirm_${u.id}`}
                      className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-semibold text-white hover:bg-white/[0.1] active:scale-95 transition-all whitespace-nowrap disabled:opacity-50"
                    >
                      {busyAction === `confirm_${u.id}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-dynamic-accent" />
                      ) : (
                        <Mail className="h-3.5 w-3.5 text-dynamic-accent" />
                      )}
                      <span>{t('admin.sendConfirmation')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleLifetime(u)}
                      disabled={busyAction === `lifetime_${u.id}`}
                      className="min-h-[44px] sm:min-h-[38px] rounded-xl border border-dynamic-accent/35 bg-dynamic-accent-subtle px-3.5 text-xs font-semibold text-dynamic-accent hover:opacity-90 active:scale-95 transition-all whitespace-nowrap"
                    >
                      {u.isLifetime ? t('admin.revokeLifetime') : t('admin.grantLifetime')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setManagingUser(u);
                        setManagePlanChoice(u.status === 'trialing' ? 'trial' : u.planTier);
                        setManageTrialDate(u.trialEndsAt ? u.trialEndsAt.slice(0, 10) : '');
                      }}
                      className="min-h-[44px] sm:min-h-[38px] rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-semibold text-white hover:bg-white/[0.12] active:scale-95 transition-all whitespace-nowrap"
                    >
                      {t('admin.manageBtn')}
                    </button>
                  </div>
                </div>

                {/* Resource Counts vs Plan Limits */}
                <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 pt-3 border-t border-white/[0.06] text-xs tabular-nums">
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('nav.accounts')}</span>
                    <span className="font-semibold text-white">
                      {u.counts.accounts} / {formatLimit(limits.maxAccounts)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('nav.transactions')}</span>
                    <span className="font-semibold text-white">{u.counts.transactions}</span>
                  </div>
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('nav.deferred')}</span>
                    <span className="font-semibold text-white">
                      {u.counts.deferredPlans} / {formatLimit(limits.maxDeferred)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('budgets.budgetLabel')}</span>
                    <span className="font-semibold text-white">
                      {u.counts.budgets} / {formatLimit(limits.maxBudgets)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('budgets.goalLabel')}</span>
                    <span className="font-semibold text-white">
                      {u.counts.goals} / {formatLimit(limits.maxGoals)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('nav.subscriptions')}</span>
                    <span className="font-semibold text-white">
                      {u.counts.recurringRules} / {formatLimit(limits.maxRecurring)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('nav.loans')}</span>
                    <span className="font-semibold text-white">
                      {u.counts.loans} / {formatLimit(limits.maxLoans)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-black/25 px-3 py-2">
                    <span className="text-[#8E8E93] block text-[11px]">{t('devices.title')}</span>
                    <span className="font-semibold text-white">
                      {u.counts.activeDevices} / {limits.maxDevices}
                    </span>
                  </div>
                </div>

                {isSelf && (
                  <p className="text-[11px] text-dynamic-accent/80">{t('admin.currentSessionNote')}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create User Modal (Standardized Growy Glass Modal + Custom Select Modals) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {createOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setCreateOpen(false)}
                className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
              >
                <motion.form
                  role="dialog"
                  aria-modal="true"
                  onSubmit={handleCreateUser}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.96, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 24 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="glass-card w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0"
                >
                  <div className="shrink-0 px-6 pt-3 sm:pt-6 pb-4 border-b border-white/[0.08]">
                    <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20 mb-3" />
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
                          <UserPlus className="h-5 w-5 text-dynamic-accent" />
                        </div>
                        <h2 className="font-display text-lg font-semibold text-white">
                          {t('admin.createUserBtn')}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCreateOpen(false)}
                        aria-label="Close"
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white transition-colors"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#B8B8BE] mb-1.5">
                        {t('auth.emailLabel')}
                      </label>
                      <input
                        type="email"
                        required
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        className="focus-dynamic-accent w-full rounded-xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#B8B8BE] mb-1.5">
                        {t('auth.usernameLabel')} ({t('admin.optionalLabel')})
                      </label>
                      <input
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder={t('admin.createUserUsernamePlaceholder')}
                        className="focus-dynamic-accent w-full rounded-xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/30 outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#B8B8BE] mb-1.5">
                        {t('auth.passwordLabel')}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="focus-dynamic-accent w-full rounded-xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#B8B8BE] mb-1.5">
                        Plan
                      </label>
                      <button
                        type="button"
                        onClick={() => setTierSelectOpen(true)}
                        className="focus-dynamic-accent w-full h-11 flex items-center justify-between gap-2 rounded-xl bg-black/30 border border-white/[0.08] px-3.5 text-sm font-medium text-white hover:border-white/[0.18] transition-all"
                      >
                        <span className="truncate">
                          {createTierOptions.find((o) => o.id === newTier)?.label}
                        </span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#B8B8BE]" />
                      </button>
                      <p className="mt-1.5 text-[11px] text-[#8E8E93]">
                        {t('admin.createUserLanguageHint')}
                      </p>
                    </div>

                    <label className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-black/25 p-3.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newSuperAdmin}
                        onChange={(e) => setNewSuperAdmin(e.target.checked)}
                        className="h-4 w-4 accent-[#97f2cc] shrink-0"
                      />
                      <span className="text-xs font-medium text-white">
                        {t('admin.grantSuperAdminToggle')}
                      </span>
                    </label>
                  </div>

                  <div className="shrink-0 px-6 py-4 border-t border-white/[0.08] flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] transition-colors"
                    >
                      {t('settings.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={busyAction === 'create_user'}
                      style={{ color: 'var(--accent-foreground)' }}
                      className="bg-dynamic-accent min-h-[44px] rounded-xl px-5 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
                    >
                      {busyAction === 'create_user' ? t('admin.saving') : t('admin.createUserBtn')}
                    </button>
                  </div>
                </motion.form>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      <GlassSelectModal
        isOpen={tierSelectOpen}
        title="Plan"
        value={newTier}
        options={createTierOptions}
        onSelect={(v) => setNewTier(v as 'free' | 'plus' | 'pro' | 'lifetime')}
        onClose={() => setTierSelectOpen(false)}
      />

      {/* Manage User Modal (Using GlassDatePicker + Standardized Header) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {managingUser && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setManagingUser(null)}
                className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.96, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 24 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="glass-card w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0"
                >
                  <div className="shrink-0 px-6 pt-3 sm:pt-6 pb-4 border-b border-white/[0.08]">
                    <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20 mb-3" />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-lg font-semibold text-white truncate">
                          {managingUser.email}
                        </h2>
                        <p className="text-xs text-[#97f2cc]/90 font-mono truncate">
                          @{managingUser.username || managingUser.email}
                        </p>
                        <p className="text-xs text-[#B8B8BE] font-mono truncate">{managingUser.id}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setManagingUser(null)}
                        aria-label="Close"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white transition-colors"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
                    {/* Change Plan / Extend Trial */}
                    <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-4 space-y-3">
                      <p className="text-xs font-semibold text-white">{t('admin.changePlanTitle')}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {(['free', 'plus', 'pro', 'trial'] as const).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => setManagePlanChoice(choice)}
                            className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-all ${
                              managePlanChoice === choice
                                ? 'border-dynamic-accent bg-dynamic-accent-soft text-dynamic-accent'
                                : 'border-white/[0.08] bg-black/30 text-[#B8B8BE] hover:text-white'
                            }`}
                          >
                            {choice === 'trial' ? 'Pro Trial' : choice.toUpperCase()}
                          </button>
                        ))}
                      </div>
                      {managePlanChoice === 'trial' && (
                        <GlassDatePicker
                          label={t('admin.trialEndDateLabel')}
                          value={manageTrialDate}
                          onChange={setManageTrialDate}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => void handleUpdatePlan(managingUser)}
                        disabled={busyAction === `plan_${managingUser.id}`}
                        style={{ color: 'var(--accent-foreground)' }}
                        className="bg-dynamic-accent min-h-[44px] w-full rounded-xl text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
                      >
                        {t('admin.savePlanBtn')}
                      </button>
                    </div>

                    {/* Quick Safeguarded Actions */}
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={managingUser.id === user?.id && managingUser.isSuperAdmin}
                        onClick={() => setConfirmAdminTarget(managingUser)}
                        className="min-h-[44px] w-full flex items-center justify-between gap-2 rounded-xl border border-dynamic-accent/35 bg-dynamic-accent-subtle px-4 text-xs font-semibold text-dynamic-accent disabled:opacity-40"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Shield className="h-4 w-4" />
                          <span>
                            {managingUser.isSuperAdmin
                              ? t('admin.revokeSuperAdmin')
                              : t('admin.grantSuperAdmin')}
                          </span>
                        </span>
                        {managingUser.id === user?.id && managingUser.isSuperAdmin && (
                          <span className="text-[10px] opacity-80">{t('admin.selfProtected')}</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSendConfirmation(managingUser)}
                        disabled={busyAction === `confirm_${managingUser.id}`}
                        className="min-h-[44px] w-full flex items-center gap-2 rounded-xl border border-dynamic-accent/30 bg-dynamic-accent-subtle px-4 text-xs font-semibold text-dynamic-accent hover:opacity-90 disabled:opacity-50"
                      >
                        {busyAction === `confirm_${managingUser.id}` ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Mail className="h-4 w-4" />
                        )}
                        <span>{t('admin.sendConfirmation')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleRevokeDevices(managingUser)}
                        disabled={busyAction === `devices_${managingUser.id}`}
                        className="min-h-[44px] w-full flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-white hover:bg-white/[0.08]"
                      >
                        <LogOut className="h-4 w-4 text-[#B8B8BE]" />
                        <span>{t('admin.forceSignOutDevices')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleResetUserTour(managingUser)}
                        disabled={busyAction === `tour_${managingUser.id}`}
                        className="min-h-[44px] w-full flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-white hover:bg-white/[0.08]"
                      >
                        <RotateCcw className="h-4 w-4 text-dynamic-accent" />
                        <span>{t('admin.resetUserTour')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={managingUser.isSuperAdmin || managingUser.id === user?.id}
                        onClick={() => {
                          setDeleteConfirmText('');
                          setDeleteTarget(managingUser);
                        }}
                        className="min-h-[44px] w-full flex items-center justify-between gap-2 rounded-xl border border-coral/35 bg-coral/10 px-4 text-xs font-semibold text-coral disabled:opacity-40"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Trash2 className="h-4 w-4" />
                          <span>{t('admin.deleteUserBtn')}</span>
                        </span>
                        {managingUser.isSuperAdmin && (
                          <span className="text-[10px]">{t('admin.revokeFirstNote')}</span>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Grant / Revoke Super Admin Confirmation Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {confirmAdminTarget && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setConfirmAdminTarget(null)}
                className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.96, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 24 }}
                  className="glass-card w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
                >
                  <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/10">
                      <ShieldAlert className="h-5 w-5 text-amber-300" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {confirmAdminTarget.isSuperAdmin
                          ? t('admin.revokeSuperAdmin')
                          : t('admin.grantSuperAdmin')}
                      </h3>
                      <p className="mt-1.5 text-sm text-[#B8B8BE] leading-relaxed">
                        {t('admin.confirmSuperAdminDesc').replace('{email}', confirmAdminTarget.email)}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmAdminTarget(null)}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08]"
                    >
                      {t('settings.cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmSuperAdminToggle()}
                      style={{ color: 'var(--accent-foreground)' }}
                      className="bg-dynamic-accent min-h-[44px] rounded-xl px-5 text-sm font-semibold hover:opacity-90"
                    >
                      {t('admin.confirmBtn')}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Delete User Typed Confirmation Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {deleteTarget && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDeleteTarget(null)}
                className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.96, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 24 }}
                  className="glass-card w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
                >
                  <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-coral/35 bg-coral/10">
                      <AlertTriangle className="h-5 w-5 text-coral" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {t('admin.deleteUserBtn')}
                      </h3>
                      <p className="mt-1.5 text-sm text-[#B8B8BE] leading-relaxed">
                        {t('admin.deleteUserWarn').replace('{email}', deleteTarget.email)}
                      </p>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                    className="w-full rounded-xl bg-black/30 border border-coral/35 px-3.5 py-2.5 font-mono text-base sm:text-sm uppercase text-white outline-none"
                  />
                  <div className="flex justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(null)}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08]"
                    >
                      {t('settings.cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={
                        deleteConfirmText.trim().toUpperCase() !== 'DELETE' ||
                        busyAction === `delete_${deleteTarget.id}`
                      }
                      onClick={() => void handleDeleteUser()}
                      className="min-h-[44px] rounded-xl bg-coral px-5 text-sm font-semibold text-[#1A1A1C] disabled:opacity-40"
                    >
                      {t('admin.deleteUserBtn')}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {toast && (
        <div
          role="status"
          className="fixed top-4 right-4 z-[150] rounded-2xl border border-[#97f2cc]/40 bg-[#333333]/95 backdrop-blur-xl px-4 py-3 text-xs font-medium text-white shadow-2xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
