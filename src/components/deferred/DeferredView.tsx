import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Landmark,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  DeferredPlan,
  DeferredSortOption,
  SortDirection,
} from '../../types/finance';
import { formatCurrencyAmount } from '../../utils/accountMetrics';
import {
  getDeferredPlanProgress,
  getDeferredSystemBreakdown,
  isDeferredSystemAccount,
} from '../../utils/deferredMetrics';
import {
  ExportDeferredContext,
  exportDeferredToExcel,
  exportDeferredToPDF,
} from '../../utils/exportDeferred';
import { compareAlpha, sortOptionsAlpha } from '../../utils/sortUtils';
import { CategoryIconBadge } from '../budgets/CategoryIconBadge';
import { GlassSelectModal } from '../common/GlassSelectModal';
import { QuotaBanner, UsagePill } from '../common/QuotaBanner';
import { TransactionModal } from '../transactions/TransactionModal';

interface DropdownOption {
  id: string;
  label: string;
}

function GlassFilterDropdown({
  icon: Icon,
  value,
  options,
  onChange,
  isFiltered = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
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
        title={activeOption?.label ?? ''}
        value={value}
        options={options}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

const SORT_OPTIONS: { id: DeferredSortOption; labelKey: string }[] = [
  { id: 'name', labelKey: 'subs.sort.name' },
  { id: 'remaining', labelKey: 'deferred.sort.remaining' },
  { id: 'totalAmount', labelKey: 'deferred.sort.totalAmount' },
  { id: 'nextDate', labelKey: 'deferred.sort.nextDate' },
  { id: 'progress', labelKey: 'deferred.sort.progress' },
];

export function DeferredView({
  highlightedDeferredId,
}: {
  highlightedDeferredId?: string | null;
}) {
  const { user, addTransaction, deleteDeferredPlan, updateUserPreferences } = useAuth();
  const { currency: globalCurrency, convertBetween } = useCurrency();
  const { accentColor } = useTheme();
  const { t } = useLanguage();
  const { tier, canCreate, canExport, limits, usage, isItemLocked, openUpgradeModal } =
    useSubscription();

  const savedFilters = user?.preferences.viewFilters?.deferred;
  const [searchQuery, setSearchQuery] = useState(savedFilters?.search ?? '');
  const [kindFilter, setKindFilter] = useState<'all' | 'expense' | 'income'>(
    savedFilters?.kindFilter ?? 'all'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'scheduled' | 'completed'>(
    savedFilters?.statusFilter ?? 'all'
  );
  const [accountFilter, setAccountFilter] = useState(savedFilters?.accountFilter ?? 'all');
  const [categoryFilter, setCategoryFilter] = useState(savedFilters?.categoryFilter ?? 'all');
  const [sortBy, setSortBy] = useState<DeferredSortOption>(savedFilters?.sortBy ?? 'name');
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    savedFilters?.sortDirection ?? 'asc'
  );
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(
    highlightedDeferredId ?? null
  );
  const [deletingPlan, setDeletingPlan] = useState<DeferredPlan | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const plans = user?.data.deferredPlans ?? [];
  const transactions = user?.data.transactions ?? [];
  const accounts = user?.data.accounts ?? [];
  const regularAccounts = useMemo(
    () => accounts.filter((a) => !isDeferredSystemAccount(a)),
    [accounts]
  );
  const categories = user?.data.budgets ?? [];
  const systemAccount = useMemo(
    () => accounts.find((a) => isDeferredSystemAccount(a)),
    [accounts]
  );
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  useEffect(() => {
    if (!highlightedDeferredId) return;
    setExpandedPlanId(highlightedDeferredId);
    const el = document.getElementById(`deferred-card-${highlightedDeferredId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightedDeferredId]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen]);

  useEffect(() => {
    const current = user?.preferences.viewFilters?.deferred;
    if (
      current?.search === searchQuery &&
      current?.kindFilter === kindFilter &&
      current?.statusFilter === statusFilter &&
      (current?.accountFilter ?? 'all') === accountFilter &&
      (current?.categoryFilter ?? 'all') === categoryFilter &&
      current?.sortBy === sortBy &&
      current?.sortDirection === sortDirection
    ) {
      return;
    }
    updateUserPreferences({
      viewFilters: {
        deferred: {
          search: searchQuery,
          kindFilter,
          statusFilter,
          accountFilter,
          categoryFilter,
          sortBy,
          sortDirection,
        },
      },
    });
  }, [
    searchQuery,
    kindFilter,
    statusFilter,
    accountFilter,
    categoryFilter,
    sortBy,
    sortDirection,
    user?.preferences.viewFilters?.deferred,
    updateUserPreferences,
  ]);

  const convertToGlobal = useMemo(
    () => (amount: number, from: string) => convertBetween(amount, from, globalCurrency),
    [convertBetween, globalCurrency]
  );

  const breakdown = useMemo(
    () =>
      getDeferredSystemBreakdown(
        plans,
        transactions,
        convertToGlobal,
        systemAccount?.currency ?? globalCurrency
      ),
    [plans, transactions, convertToGlobal, systemAccount?.currency, globalCurrency]
  );

  const enrichedPlans = useMemo(
    () =>
      plans.map((plan) => ({
        plan,
        progress: getDeferredPlanProgress(plan, transactions),
      })),
    [plans, transactions]
  );

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = enrichedPlans.filter(({ plan, progress }) => {
      if (kindFilter !== 'all' && plan.kind !== kindFilter) return false;
      if (accountFilter !== 'all' && plan.accountId !== accountFilter) return false;
      if (categoryFilter !== 'all' && plan.categoryId !== categoryFilter) return false;
      if (statusFilter === 'completed' && !progress.isCompleted) return false;
      if (
        statusFilter === 'scheduled' &&
        (progress.isCompleted || progress.appliedCount > 0 || progress.scheduledCount === 0)
      ) {
        return false;
      }
      if (
        statusFilter === 'active' &&
        (progress.isCompleted || progress.appliedCount === 0)
      ) {
        return false;
      }
      if (q) {
        const accName = accountMap.get(plan.accountId)?.name.toLowerCase() ?? '';
        const catName =
          (plan.categoryId ? categoryMap.get(plan.categoryId)?.name.toLowerCase() : '') ?? '';
        if (
          !plan.name.toLowerCase().includes(q) &&
          !accName.includes(q) &&
          !catName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') {
        return compareAlpha(a.plan.name, b.plan.name) * dir;
      }
      if (sortBy === 'nextDate') {
        const da = a.progress.nextScheduledDate ?? '9999-12-31';
        const db = b.progress.nextScheduledDate ?? '9999-12-31';
        return da.localeCompare(db) * dir;
      }
      if (sortBy === 'totalAmount') {
        const ta = convertToGlobal(a.plan.totalAmount, a.plan.currency);
        const tb = convertToGlobal(b.plan.totalAmount, b.plan.currency);
        return (ta - tb) * dir;
      }
      if (sortBy === 'remaining') {
        const ra = convertToGlobal(
          a.progress.remainingAmount,
          systemAccount?.currency ?? globalCurrency
        );
        const rb = convertToGlobal(
          b.progress.remainingAmount,
          systemAccount?.currency ?? globalCurrency
        );
        return (ra - rb) * dir;
      }
      return (a.progress.progressPct - b.progress.progressPct) * dir;
    });
  }, [
    enrichedPlans,
    searchQuery,
    kindFilter,
    statusFilter,
    accountFilter,
    categoryFilter,
    sortBy,
    sortDirection,
    accountMap,
    categoryMap,
    convertToGlobal,
    systemAccount?.currency,
    globalCurrency,
  ]);

  const kindOptions: DropdownOption[] = useMemo(
    () =>
      sortOptionsAlpha(
        [
          { id: 'all', label: t('subs.filter.allTypes') },
          { id: 'expense', label: t('deferred.typeExpense') },
          { id: 'income', label: t('deferred.typeIncome') },
        ],
        ['all']
      ),
    [t]
  );

  const statusOptions: DropdownOption[] = useMemo(
    () =>
      sortOptionsAlpha(
        [
          { id: 'all', label: t('subs.filter.allStatuses') },
          { id: 'active', label: t('deferred.statusActiveFilter') },
          { id: 'scheduled', label: t('deferred.statusScheduledFilter') },
          { id: 'completed', label: t('deferred.statusCompleted') },
        ],
        ['all']
      ),
    [t]
  );

  const accountOptions: DropdownOption[] = useMemo(
    () =>
      sortOptionsAlpha(
        [
          { id: 'all', label: t('transactions.filter.allAccounts') },
          ...regularAccounts.map((a) => ({ id: a.id, label: `${a.name} (${a.currency})` })),
        ],
        ['all']
      ),
    [regularAccounts, t]
  );

  const categoryOptions: DropdownOption[] = useMemo(
    () =>
      sortOptionsAlpha(
        [
          { id: 'all', label: t('transactions.filter.allCategories') },
          ...categories.map((c) => ({ id: c.id, label: c.name })),
        ],
        ['all']
      ),
    [categories, t]
  );

  const sortOptions: DropdownOption[] = useMemo(
    () =>
      sortOptionsAlpha(
        SORT_OPTIONS.map((opt) => ({ id: opt.id, label: t(opt.labelKey as never) }))
      ),
    [t]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    kindFilter !== 'all' ||
    statusFilter !== 'all' ||
    accountFilter !== 'all' ||
    categoryFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setKindFilter('all');
    setStatusFilter('all');
    setAccountFilter('all');
    setCategoryFilter('all');
  };

  const buildExportContext = (): ExportDeferredContext => {
    const filterParts = [
      kindOptions.find((o) => o.id === kindFilter)?.label ?? '',
      statusOptions.find((o) => o.id === statusFilter)?.label ?? '',
      accountOptions.find((o) => o.id === accountFilter)?.label ?? '',
      categoryOptions.find((o) => o.id === categoryFilter)?.label ?? '',
    ].filter(Boolean);
    if (searchQuery.trim()) filterParts.push(`"${searchQuery.trim()}"`);

    return {
      accounts,
      categories,
      transactions,
      accountHolder: user?.fullName ?? 'Growy User',
      globalCurrency,
      systemCurrency: systemAccount?.currency ?? globalCurrency,
      accentColor,
      appliedFiltersText: filterParts.join(' · '),
      timezone: user?.preferences.timezone,
      convertBetween,
      labels: {
        reportTitle: t('deferred.exportTitle'),
        accountHolder: t('export.accountHolder'),
        generatedDate: t('export.generatedDate'),
        globalCurrency: t('export.globalCurrency'),
        appliedFilters: t('export.appliedFilters'),
        colName: t('deferred.exportColName'),
        colType: t('deferred.exportColType'),
        colAccount: t('deferred.exportColAccount'),
        colCategory: t('deferred.exportColCategory'),
        colTotal: t('deferred.exportColTotal'),
        colApplied: t('deferred.exportColApplied'),
        colRemaining: t('deferred.exportColRemaining'),
        colProgress: t('deferred.exportColProgress'),
        colStatus: t('deferred.exportColStatus'),
        colNextDate: t('deferred.exportColNextDate'),
        typeExpense: t('deferred.typeExpense'),
        typeIncome: t('deferred.typeIncome'),
        statusActive: t('deferred.statusActive'),
        statusScheduled: t('deferred.statusScheduled'),
        statusCompleted: t('deferred.statusCompleted'),
        prepaidRemaining: t('accounts.prepaidRemaining'),
        unearnedPending: t('accounts.unearnedPending'),
        poweredBy: t('brand.poweredBy'),
        unknownAccount: t('transactions.unknownAccount'),
        uncategorized: t('transactions.uncategorized'),
      },
    };
  };

  const isDeferredLocked = limits.maxDeferred === 0;
  const activeCount = enrichedPlans.filter((p) => !p.progress.isCompleted).length;
  const filteredPlans = useMemo(
    () => filteredAndSorted.map((entry) => entry.plan),
    [filteredAndSorted]
  );

  return (
    <div className="space-y-6">
      {/* Universal Page Header Standard */}
      <section className="glass-card relative z-30 p-6 sm:p-7 rounded-3xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {t('deferred.title')}
              </h1>
              <UsagePill
                used={usage.deferred}
                max={limits.maxDeferred}
                label={t('deferred.planPlural')}
              />
            </div>
            <p className="mt-1.5 text-sm text-[#B8B8BE] max-w-2xl">{t('deferred.subtitle')}</p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
            {/* Export Dropdown */}
            <div ref={exportMenuRef} className="relative w-full sm:w-auto">
              <button
                type="button"
                disabled={filteredPlans.length === 0}
                onClick={() => {
                  if (!canExport) {
                    openUpgradeModal(t('billing.limit.export'));
                    return;
                  }
                  setExportMenuOpen((prev) => !prev);
                }}
                aria-expanded={exportMenuOpen}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 text-sm font-medium text-white hover:bg-white/[0.1] active:scale-[0.98] transition-all disabled:opacity-40 disabled:pointer-events-none"
              >
                {canExport ? (
                  <Download className="text-dynamic-accent h-4 w-4" />
                ) : (
                  <Lock className="text-dynamic-accent h-4 w-4" />
                )}
                <span>{t('accounts.export')}</span>
                <ChevronDown
                  className={`h-4 w-4 text-[#B8B8BE] transition-transform duration-200 ${
                    exportMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {exportMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: -6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -6 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute right-0 top-full mt-2 z-40 min-w-[235px] w-max rounded-2xl bg-[#242426]/95 backdrop-blur-2xl border border-white/[0.12] p-1.5 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.45)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportDeferredToExcel(filteredPlans, buildExportContext());
                      }}
                      className="w-full min-h-[44px] flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-left text-sm text-[#B8B8BE] hover:bg-white/[0.06] hover:text-white transition-colors"
                    >
                      <FileSpreadsheet className="text-dynamic-accent h-4 w-4 shrink-0" />
                      <span>{t('accounts.exportExcel')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportDeferredToPDF(filteredPlans, buildExportContext());
                      }}
                      className="w-full min-h-[44px] flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-left text-sm text-[#B8B8BE] hover:bg-white/[0.06] hover:text-white transition-colors"
                    >
                      <FileText className="text-dynamic-accent h-4 w-4 shrink-0" />
                      <span>{t('accounts.exportPdf')}</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isDeferredLocked) {
                  openUpgradeModal(t('billing.limit.deferredLocked'));
                  return;
                }
                if (!canCreate('deferred')) {
                  openUpgradeModal(
                    t('billing.limit.deferred').replace('{max}', String(limits.maxDeferred))
                  );
                  return;
                }
                setCreateModalOpen(true);
              }}
              style={{ color: 'var(--accent-foreground)' }}
              className="bg-dynamic-accent inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
            >
              {isDeferredLocked ? (
                <Lock className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4 stroke-[2.5]" />
              )}
              <span>{t('deferred.newPlanBtn')}</span>
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/[0.06] bg-black/25 px-4 py-3">
            <p className="text-xs text-[#B8B8BE]">{t('accounts.prepaidRemaining')}</p>
            <p className="mt-1 font-display text-lg font-bold text-dynamic-accent tabular-nums">
              +{formatCurrencyAmount(breakdown.prepaidExpensesRemaining, globalCurrency)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] bg-black/25 px-4 py-3">
            <p className="text-xs text-[#B8B8BE]">{t('accounts.unearnedPending')}</p>
            <p className="mt-1 font-display text-lg font-bold text-amber-300 tabular-nums">
              -{formatCurrencyAmount(breakdown.unearnedIncomePending, globalCurrency)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] bg-black/25 px-4 py-3">
            <p className="text-xs text-[#B8B8BE]">{t('deferred.activePlansLabel')}</p>
            <p className="mt-1 font-display text-lg font-bold text-white tabular-nums">
              {activeCount} / {plans.length}
            </p>
          </div>
        </div>
      </section>

      <QuotaBanner
        used={usage.deferred}
        max={limits.maxDeferred}
        overQuotaMessage={
          isDeferredLocked
            ? t('billing.limit.deferredLocked')
            : t('billing.overQuota.deferred')
                .replace('{used}', String(usage.deferred))
                .replace('{max}', String(limits.maxDeferred))
                .replace('{plan}', t(`billing.plan.${tier}` as const))
        }
        onUpgrade={() => openUpgradeModal()}
      />

      {/* Universal Search, Multi-Filter & Sort Toolbar */}
      <div className="space-y-2.5">
        <div className="flex flex-col xl:flex-row gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 z-10 h-4 w-4 text-[#8E8E93] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('deferred.searchPlaceholder')}
              className="focus-dynamic-accent w-full h-11 rounded-xl bg-[#333333]/35 backdrop-blur-xl border border-white/[0.08] pl-10 pr-4 text-base sm:text-sm text-white placeholder:text-[#B8B8BE]/60 outline-none transition-all"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:flex xl:flex-wrap sm:gap-3">
            <GlassFilterDropdown
              icon={Layers}
              value={kindFilter}
              options={kindOptions}
              onChange={(id) => setKindFilter(id as 'all' | 'expense' | 'income')}
              isFiltered={kindFilter !== 'all'}
            />

            <GlassFilterDropdown
              icon={Filter}
              value={statusFilter}
              options={statusOptions}
              onChange={(id) =>
                setStatusFilter(id as 'all' | 'active' | 'scheduled' | 'completed')
              }
              isFiltered={statusFilter !== 'all'}
            />

            <GlassFilterDropdown
              icon={Landmark}
              value={accountFilter}
              options={accountOptions}
              onChange={setAccountFilter}
              isFiltered={accountFilter !== 'all'}
            />

            <GlassFilterDropdown
              icon={Tag}
              value={categoryFilter}
              options={categoryOptions}
              onChange={setCategoryFilter}
              isFiltered={categoryFilter !== 'all'}
            />

            <div className="flex items-center gap-2 shrink-0 sm:col-span-2 lg:col-span-1">
              <div className="sm:flex-1">
                <GlassFilterDropdown
                  icon={ArrowUpDown}
                  value={sortBy}
                  options={sortOptions}
                  onChange={(id) => setSortBy(id as DeferredSortOption)}
                  isFiltered={sortBy !== 'name'}
                />
              </div>
              <button
                type="button"
                onClick={() => setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                aria-label={
                  sortDirection === 'asc' ? t('accounts.sort.asc') : t('accounts.sort.desc')
                }
                title={
                  sortDirection === 'asc' ? t('accounts.sort.asc') : t('accounts.sort.desc')
                }
                className="bg-dynamic-accent-subtle border-dynamic-accent text-dynamic-accent flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border backdrop-blur-xl transition-transform active:scale-95 hover:opacity-90"
              >
                {sortDirection === 'asc' ? (
                  <ArrowUp className="h-4 w-4" />
                ) : (
                  <ArrowDown className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium text-[#B8B8BE] hover:text-white hover:bg-white/[0.05] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5 text-dynamic-accent" />
              <span>{t('accounts.filter.reset')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Plans List */}
      {plans.length === 0 ? (
        <section className="glass-card p-10 text-center space-y-4">
          <div className="bg-dynamic-accent-soft border-dynamic-accent mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border">
            <CalendarClock className="text-dynamic-accent h-7 w-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-white">
              {t('deferred.emptyTitle')}
            </h2>
            <p className="text-sm text-[#B8B8BE] leading-relaxed">{t('deferred.emptyDesc')}</p>
          </div>
        </section>
      ) : filteredAndSorted.length === 0 ? (
        <section className="glass-card p-8 text-center space-y-3">
          <p className="text-sm text-[#B8B8BE]">{t('deferred.noFilterMatch')}</p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm font-medium text-white hover:bg-white/[0.08] transition-all"
          >
            <RotateCcw className="h-4 w-4 text-dynamic-accent" />
            <span>{t('accounts.filter.reset')}</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-5">
          {filteredAndSorted.map(({ plan, progress }) => {
            const acc = accountMap.get(plan.accountId);
            const cat = plan.categoryId ? categoryMap.get(plan.categoryId) : undefined;
            const sysCur = systemAccount?.currency ?? globalCurrency;
            const isExpanded = expandedPlanId === plan.id;
            const locked = isItemLocked('deferred', plan.id);

            return (
              <motion.article
                key={plan.id}
                id={`deferred-card-${plan.id}`}
                layout
                className={`glass-card p-5 sm:p-6 space-y-4 transition-all ${
                  highlightedDeferredId === plan.id
                    ? 'border-dynamic-accent ring-1 ring-[#97f2cc]/40'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <CategoryIconBadge iconId={plan.iconId} color={plan.color} size="md" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-semibold text-white line-clamp-2 break-words">
                          {plan.name}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            plan.kind === 'expense'
                              ? 'bg-coral/15 text-coral border border-coral/30'
                              : 'bg-dynamic-accent-soft text-dynamic-accent border border-dynamic-accent'
                          }`}
                        >
                          {t(`subs.typeShort.${plan.kind}` as const)}
                        </span>
                        {locked && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/35 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                            <Lock className="h-3 w-3" />
                            {t('billing.readOnlyBadge')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#B8B8BE] truncate">
                        {acc?.name ?? t('transactions.unknownAccount')}
                        {cat ? ` · ${cat.name}` : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeletingPlan(plan)}
                    aria-label={t('deferred.deletePlanBtn')}
                    title={t('deferred.deletePlanBtn')}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-coral/15 hover:text-coral active:scale-95 transition-all"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Progress Bar & Summary */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="text-white font-medium">
                      {t('deferred.progressSummary')
                        .replace('{applied}', String(progress.appliedCount))
                        .replace('{total}', String(progress.totalCount))
                        .replace(
                          '{appliedAmt}',
                          formatCurrencyAmount(progress.appliedAmount, sysCur)
                        )
                        .replace(
                          '{remainingAmt}',
                          formatCurrencyAmount(progress.remainingAmount, sysCur)
                        )}
                    </span>
                    <span className="font-semibold text-dynamic-accent">
                      {Math.round(progress.progressPct)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-dynamic-accent transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, progress.progressPct))}%` }}
                    />
                  </div>
                </div>

                {/* Expandable Installment Timeline Toggle */}
                <div className="pt-1 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#B8B8BE] tabular-nums">
                    {progress.nextScheduledDate
                      ? `${t('deferred.nextDateLabel')}: ${progress.nextScheduledDate}`
                      : t('deferred.statusCompleted')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedPlanId(isExpanded ? null : plan.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs font-semibold text-white hover:bg-white/[0.08] transition-all"
                  >
                    <span>
                      {isExpanded ? t('deferred.hideTimeline') : t('deferred.showTimeline')}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-dynamic-accent" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-dynamic-accent" />
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="pt-2 border-t border-white/[0.08] space-y-2 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                    {progress.installments.map((inst) => (
                      <div
                        key={inst.id}
                        className="rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-white">
                            {inst.installmentIndex}/{inst.installmentTotal}
                          </span>
                          <span className="text-[#B8B8BE]">{inst.date}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              inst.status === 'scheduled'
                                ? 'bg-amber-400/15 text-amber-200 border border-amber-400/30'
                                : 'bg-dynamic-accent-soft text-dynamic-accent border border-dynamic-accent'
                            }`}
                          >
                            {inst.status === 'scheduled'
                              ? t('deferred.statusScheduled')
                              : t('deferred.statusApplied')}
                          </span>
                          <span className="font-semibold text-white">
                            {formatCurrencyAmount(inst.amount, sysCur)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Create Deferred Plan Modal */}
      <TransactionModal
        isOpen={createModalOpen}
        editingTransaction={null}
        accounts={accounts}
        categories={categories}
        allTransactions={transactions}
        defaultDeferred
        onClose={() => setCreateModalOpen(false)}
        onSave={(payload) => addTransaction(payload)}
      />

      {/* Atomic Delete Plan Confirmation Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {deletingPlan && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setDeletingPlan(null)}
                className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  initial={{ opacity: 0, scale: 0.96, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 24 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  onClick={(e) => e.stopPropagation()}
                  className="glass-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
                >
                  <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-coral/30 bg-coral/10">
                      <AlertTriangle className="h-5 w-5 text-coral" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {t('deferred.deletePlanTitle')}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#B8B8BE]">
                        {t('deferred.deletePlanWarning').replace(
                          '{n}',
                          String(deletingPlan.installmentCount)
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setDeletingPlan(null)}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
                    >
                      {t('settings.cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteDeferredPlan(deletingPlan.id);
                        setDeletingPlan(null);
                      }}
                      className="min-h-[44px] rounded-xl bg-coral px-4 py-2 text-sm font-semibold text-[#1A1A1C] hover:bg-coral/90 active:scale-[0.98] transition-all"
                    >
                      {t('deferred.deleteEntirePlan')}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
