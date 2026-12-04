import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Crown,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getPlanLimits, PlanTier } from '../../config/plans';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { compareAlpha } from '../../utils/sortUtils';

interface AdminUserRow {
  id: string;
  email: string;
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
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newLocale, setNewLocale] = useState<'en' | 'es'>('en');
  const [newTier, setNewTier] = useState<'free' | 'plus' | 'pro' | 'lifetime'>('free');
  const [newSuperAdmin, setNewSuperAdmin] = useState(false);

  const [managingUser, setManagingUser] = useState<AdminUserRow | null>(null);
  const [managePlanChoice, setManagePlanChoice] = useState<'free' | 'plus' | 'pro' | 'trial'>('free');
  const [manageTrialDate, setManageTrialDate] = useState('');

  const [confirmAdminTarget, setConfirmAdminTarget] = useState<AdminUserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [exportMenuOpen]);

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
      content = JSON.stringify({ exportedAt: new Date().toISOString(), kpis, users: filteredUsers }, null, 2);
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
      content = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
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
      await callAdminApi({
        action: 'create_user',
        email: newEmail,
        password: newPassword,
        locale: newLocale,
        tier: newTier,
        grantSuperAdmin: newSuperAdmin,
      });
      setCreateOpen(false);
      setNewEmail('');
      setNewPassword('');
      setNewSuperAdmin(false);
      setToast(t('admin.toast.userCreated'));
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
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
        trialEndsAt: managePlanChoice === 'trial' && manageTrialDate ? manageTrialDate : undefined,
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
          <div ref={exportMenuRef} className="relative w-full sm:w-auto">
            <button
              type="button"
              disabled={filteredUsers.length === 0}
              onClick={() => setExportMenuOpen((p) => !p)}
              className="w-full sm:w-auto inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 text-sm font-medium text-white hover:bg-white/[0.1] active:scale-[0.98] transition-all disabled:opacity-40"
            >
              <Download className="h-4 w-4 text-dynamic-accent shrink-0" />
              <span>{t('accounts.export')}</span>
            </button>
            <AnimatePresence>
              {exportMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-48 rounded-2xl border border-white/[0.12] bg-[#242426]/95 backdrop-blur-xl p-1.5 shadow-2xl z-40"
                >
                  <button
                    type="button"
                    onClick={() => handleExportReport('csv')}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-white hover:bg-white/[0.08] transition-colors"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-dynamic-accent" />
                    <span>CSV (.csv)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport('json')}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-white hover:bg-white/[0.08] transition-colors"
                  >
                    <FileText className="h-4 w-4 text-dynamic-accent" />
                    <span>JSON (.json)</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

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

      {/* System Overview KPIs */}
      {kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Total Users & Tier Breakdown */}
          <div className="glass-card p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#B8B8BE]">{t('admin.kpi.totalUsers')}</span>
              <Users className="h-4 w-4 text-dynamic-accent" />
            </div>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {kpis.totalUsers}
            </p>
            <p className="text-[11px] text-[#B8B8BE] leading-relaxed tabular-nums">
              Free: {kpis.freeUsers} · Plus: {kpis.plusUsers} · Pro: {kpis.proUsers} · VIP:{' '}
              {kpis.lifetimeUsers} · Trial: {kpis.trialingUsers} · Admins: {kpis.superAdminsCount}
            </p>
          </div>

          {/* Active & At-Risk Users */}
          <div className="glass-card p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#B8B8BE]">{t('admin.kpi.activity')}</span>
              <Sparkles className="h-4 w-4 text-dynamic-accent" />
            </div>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {kpis.active7d}{' '}
              <span className="text-sm font-medium text-[#B8B8BE]">/ 7d</span>
            </p>
            <p className="text-[11px] text-[#B8B8BE] tabular-nums">
              30d: {kpis.active30d} ·{' '}
              <span className={kpis.atRiskInactive83d > 0 ? 'text-amber-300 font-semibold' : ''}>
                {t('admin.kpi.atRisk')}: {kpis.atRiskInactive83d}
              </span>
            </p>
          </div>

          {/* Real Postgres DB Size Gauge */}
          <div className="glass-card p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#B8B8BE]">{t('admin.kpi.dbStorage')}</span>
              <Database className="h-4 w-4 text-dynamic-accent" />
            </div>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {formatBytes(kpis.databaseBytes)}{' '}
              <span className="text-xs font-normal text-[#B8B8BE]">/ 500 MB</span>
            </p>
            <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.max(2, dbUsagePct)}%`,
                  backgroundColor:
                    dbUsagePct >= 90 ? '#FF6B6B' : dbUsagePct >= 75 ? '#FBBF24' : '#97f2cc',
                }}
              />
            </div>
          </div>

          {/* Total Records & User Footprint */}
          <div className="glass-card p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#B8B8BE]">{t('admin.kpi.totalRecords')}</span>
              <HardDrive className="h-4 w-4 text-dynamic-accent" />
            </div>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {kpis.totalRecords.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#B8B8BE] tabular-nums">
              {t('admin.kpi.userPayload')}: {formatBytes(kpis.totalEstimatedUserBytes)}
            </p>
          </div>
        </div>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="space-y-2.5">
        <div className="flex flex-col xl:flex-row gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8E8E93]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.searchPlaceholder')}
              className="focus-dynamic-accent w-full h-11 rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-4 text-base sm:text-sm text-white placeholder:text-white/30 outline-none transition-all"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value as PlanFilter)}
              aria-label="Filter by plan"
              className="h-11 rounded-xl bg-black/25 border border-white/[0.08] px-3 text-base sm:text-xs font-medium text-white outline-none shrink-0"
            >
              <option value="all" className="bg-[#222225]">{t('admin.filter.allPlans')}</option>
              <option value="free" className="bg-[#222225]">Free</option>
              <option value="plus" className="bg-[#222225]">Plus</option>
              <option value="pro" className="bg-[#222225]">Pro</option>
              <option value="lifetime" className="bg-[#222225]">Lifetime VIP</option>
              <option value="trialing" className="bg-[#222225]">Pro Trial</option>
            </select>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
              aria-label="Filter by role"
              className="h-11 rounded-xl bg-black/25 border border-white/[0.08] px-3 text-base sm:text-xs font-medium text-white outline-none shrink-0"
            >
              <option value="all" className="bg-[#222225]">{t('admin.filter.allRoles')}</option>
              <option value="super_admin" className="bg-[#222225]">Super Admins</option>
              <option value="regular" className="bg-[#222225]">{t('admin.filter.regularUsers')}</option>
            </select>

            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value as ActivityFilter)}
              aria-label="Filter by activity"
              className="h-11 rounded-xl bg-black/25 border border-white/[0.08] px-3 text-base sm:text-xs font-medium text-white outline-none shrink-0"
            >
              <option value="all" className="bg-[#222225]">{t('admin.filter.allActivity')}</option>
              <option value="active_7d" className="bg-[#222225]">Active 7d</option>
              <option value="active_30d" className="bg-[#222225]">Active 30d</option>
              <option value="at_risk" className="bg-[#222225]">{t('admin.filter.atRisk')}</option>
            </select>

            <div className="inline-flex items-center rounded-xl border border-white/[0.08] bg-black/25 h-11 px-2 gap-1 shrink-0">
              <ArrowUpDown className="h-3.5 w-3.5 text-[#8E8E93]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as AdminSortBy)}
                aria-label="Sort users"
                className="bg-transparent text-base sm:text-xs font-medium text-white outline-none pr-1"
              >
                <option value="storage" className="bg-[#222225]">{t('admin.sort.storage')}</option>
                <option value="transactions" className="bg-[#222225]">{t('admin.sort.transactions')}</option>
                <option value="lastActive" className="bg-[#222225]">{t('admin.sort.lastActive')}</option>
                <option value="email" className="bg-[#222225]">{t('admin.sort.email')}</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                aria-label="Toggle sort direction"
                className="p-1.5 rounded-lg text-[#B8B8BE] hover:text-white"
              >
                {sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              aria-label="Refresh"
              className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-black/25 text-[#B8B8BE] hover:text-white transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-dynamic-accent' : ''}`} />
            </button>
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
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                      ID: <span className="font-mono">{u.id.slice(0, 8)}…</span> ·{' '}
                      {t('admin.lastActive')}: {u.lastActiveAt.slice(0, 10)} ({u.daysInactive}d) ·{' '}
                      {u.isExemptFromPurge ? (
                        <span className="text-dynamic-accent">{t('admin.exemptPurge')}</span>
                      ) : (
                        <span className={u.daysUntilPurge !== null && u.daysUntilPurge <= 7 ? 'text-amber-300 font-semibold' : ''}>
                          {t('admin.purgeIn').replace('{days}', String(u.daysUntilPurge ?? 90))}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="rounded-xl border border-white/[0.08] bg-black/30 px-3 py-1.5 text-xs font-semibold text-dynamic-accent tabular-nums">
                      {formatBytes(u.estimatedBytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleToggleLifetime(u)}
                      disabled={busyAction === `lifetime_${u.id}`}
                      className="min-h-[44px] sm:min-h-[38px] rounded-xl border border-dynamic-accent/35 bg-dynamic-accent-subtle px-3 text-xs font-semibold text-dynamic-accent hover:opacity-90 active:scale-95 transition-all whitespace-nowrap"
                    >
                      {u.isLifetime ? t('admin.revokeLifetime') : t('admin.grantLifetime')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setManagingUser(u);
                        setManagePlanChoice(
                          u.status === 'trialing' ? 'trial' : u.planTier
                        );
                        setManageTrialDate(u.trialEndsAt ? u.trialEndsAt.slice(0, 10) : '');
                      }}
                      className="min-h-[44px] sm:min-h-[38px] rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 text-xs font-semibold text-white hover:bg-white/[0.12] active:scale-95 transition-all whitespace-nowrap"
                    >
                      {t('admin.manageBtn')}
                    </button>
                  </div>
                </div>

                {/* Resource Counts vs Plan Limits */}
                <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 pt-2 border-t border-white/[0.06] text-xs tabular-nums">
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

      {/* Create User Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {createOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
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
                  className="glass-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-4"
                >
                  <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-semibold text-white">
                      {t('admin.createUserBtn')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-white/[0.08]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#B8B8BE] mb-1">
                      {t('auth.emailLabel')}
                    </label>
                    <input
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#B8B8BE] mb-1">
                      {t('auth.passwordLabel')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#B8B8BE] mb-1">
                        Locale
                      </label>
                      <select
                        value={newLocale}
                        onChange={(e) => setNewLocale(e.target.value as 'en' | 'es')}
                        className="w-full rounded-xl bg-black/25 border border-white/[0.08] px-3 py-2.5 text-base sm:text-sm text-white outline-none"
                      >
                        <option value="en" className="bg-[#222225]">English (EN)</option>
                        <option value="es" className="bg-[#222225]">Español (ES)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#B8B8BE] mb-1">
                        Plan
                      </label>
                      <select
                        value={newTier}
                        onChange={(e) =>
                          setNewTier(e.target.value as 'free' | 'plus' | 'pro' | 'lifetime')
                        }
                        className="w-full rounded-xl bg-black/25 border border-white/[0.08] px-3 py-2.5 text-base sm:text-sm text-white outline-none"
                      >
                        <option value="free" className="bg-[#222225]">Free</option>
                        <option value="plus" className="bg-[#222225]">Plus</option>
                        <option value="pro" className="bg-[#222225]">Pro</option>
                        <option value="lifetime" className="bg-[#222225]">Pro Full (Lifetime VIP)</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-black/25 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSuperAdmin}
                      onChange={(e) => setNewSuperAdmin(e.target.checked)}
                      className="h-4 w-4 accent-[#97f2cc]"
                    />
                    <span className="text-xs font-medium text-white">
                      {t('admin.grantSuperAdminToggle')}
                    </span>
                  </label>

                  <div className="flex justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white"
                    >
                      {t('settings.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={busyAction === 'create_user'}
                      style={{ color: 'var(--accent-foreground)' }}
                      className="bg-dynamic-accent min-h-[44px] rounded-xl px-5 text-sm font-semibold"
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

      {/* Manage User Drawer/Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {managingUser && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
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
                  className="glass-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
                >
                  <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-semibold text-white truncate">
                        {managingUser.email}
                      </h2>
                      <p className="text-xs text-[#B8B8BE] font-mono">{managingUser.id}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setManagingUser(null)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-white/[0.08]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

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
                              : 'border-white/[0.08] bg-black/30 text-[#B8B8BE]'
                          }`}
                        >
                          {choice === 'trial' ? 'Pro Trial' : choice.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    {managePlanChoice === 'trial' && (
                      <div>
                        <label className="block text-[11px] text-[#B8B8BE] mb-1">
                          {t('admin.trialEndDateLabel')}
                        </label>
                        <input
                          type="date"
                          value={manageTrialDate}
                          onChange={(e) => setManageTrialDate(e.target.value)}
                          className="w-full rounded-xl bg-black/30 border border-white/[0.08] px-3 py-2 text-base sm:text-xs text-white outline-none"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleUpdatePlan(managingUser)}
                      disabled={busyAction === `plan_${managingUser.id}`}
                      style={{ color: 'var(--accent-foreground)' }}
                      className="bg-dynamic-accent min-h-[44px] w-full rounded-xl text-xs font-semibold"
                    >
                      {t('admin.savePlanBtn')}
                    </button>
                  </div>

                  {/* Quick Safeguarded Actions */}
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={
                        managingUser.id === user?.id && managingUser.isSuperAdmin
                      }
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
                      onClick={() => void handleRevokeDevices(managingUser)}
                      disabled={busyAction === `devices_${managingUser.id}`}
                      className="min-h-[44px] w-full flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-white hover:bg-white/[0.08]"
                    >
                      <LogOut className="h-4 w-4 text-[#B8B8BE]" />
                      <span>{t('admin.forceSignOutDevices')}</span>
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
                  className="glass-card w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {confirmAdminTarget.isSuperAdmin
                          ? t('admin.revokeSuperAdmin')
                          : t('admin.grantSuperAdmin')}
                      </h3>
                      <p className="mt-1 text-sm text-[#B8B8BE]">
                        {t('admin.confirmSuperAdminDesc').replace('{email}', confirmAdminTarget.email)}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setConfirmAdminTarget(null)}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white"
                    >
                      {t('settings.cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmSuperAdminToggle()}
                      style={{ color: 'var(--accent-foreground)' }}
                      className="bg-dynamic-accent min-h-[44px] rounded-xl px-5 text-sm font-semibold"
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
                  className="glass-card w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-coral shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {t('admin.deleteUserBtn')}
                      </h3>
                      <p className="mt-1 text-sm text-[#B8B8BE]">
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
                  <div className="flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(null)}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white"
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

