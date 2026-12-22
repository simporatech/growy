import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isValidStandardUsername, normalizeUsername } from '../utils/username';
import {
  CloudSyncStatus,
  deleteCloudVault,
  pushCloudVault,
  reconcileCloudAndLocal,
} from '../utils/cloudSync';
import {
  UserDeviceSession,
  fetchUserSessions,
  getOrCreateDeviceId,
  registerOrTouchDeviceSession,
  revokeDeviceSession,
  revokeOtherDeviceSessions,
  verifyCurrentDeviceSession,
} from '../utils/deviceSession';
import {
  Account,
  AccountsSortOption,
  BudgetCategory,
  DeferredPlan,
  Loan,
  SortDirection,
  Subscription,
  Transaction,
  ViewFiltersPreferences,
} from '../types/finance';
import {
  convertDeferredSystemToBaseCurrency,
  ensureDeferredSystemAccount,
  materializeDueDeferredTransactions,
} from '../utils/deferredMetrics';
import { detectUserEnvironment, formatDateYYYYMMDD } from '../utils/localeDetection';

export type Locale = 'en' | 'es';

export interface UserPreferences {
  accentColor: string;
  currency: string;
  language: Locale;
  timezone?: string;
  sidebarCollapsed: boolean;
  accountsSortBy: AccountsSortOption;
  accountsSortDirection: SortDirection;
  viewFilters?: ViewFiltersPreferences;
}

export interface UserFinancialData {
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  subscriptions: Subscription[];
  deferredPlans: DeferredPlan[];
  loans: Loan[];
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  preferences: UserPreferences;
  data: UserFinancialData;
}

interface StoredUserRecord extends UserProfile {
  passwordHash: string;
}

interface GrowyBackupFile {
  version: 1;
  app: 'growy';
  exportedAt: string;
  profile: StoredUserRecord;
}

interface CreateAccountInput {
  fullName: string;
  username?: string;
  email: string;
  pin: string;
  language?: Locale;
}

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  syncStatus: CloudSyncStatus;
  signIn: (email: string, pin: string) => Promise<void>;
  createAccount: (input: CreateAccountInput) => Promise<void>;
  verifySignupOtp: (email: string, token: string) => Promise<void>;
  resendSignupOtp: (email: string) => Promise<void>;
  isPasswordRecovery: boolean;
  passwordResetSuccess: boolean;
  clearPasswordResetSuccess: () => void;
  requestPasswordRecovery: (email: string) => Promise<void>;
  verifyRecoveryOtp: (email: string, token: string) => Promise<void>;
  completePasswordRecovery: (newPassword: string) => Promise<void>;
  cancelPasswordRecovery: () => Promise<void>;
  updateUserPreferences: (partialPrefs: Partial<UserPreferences>) => void;
  syncBaseCurrencyAndConvertDeferred: (
    nextCurrency: string,
    convertBetween: (amount: number, from: string, to: string) => number
  ) => void;
  addFinancialAccount: (account: Omit<Account, 'id' | 'createdAt'>) => Account;
  updateFinancialAccount: (id: string, updates: Partial<Omit<Account, 'id' | 'createdAt'>>) => void;
  deleteFinancialAccount: (id: string) => void;
  addBudgetCategory: (category: Omit<BudgetCategory, 'id' | 'createdAt'>) => BudgetCategory;
  updateBudgetCategory: (
    id: string,
    updates: Partial<Omit<BudgetCategory, 'id' | 'createdAt'>>
  ) => void;
  deleteBudgetCategory: (id: string) => void;
  reassignAndDeleteCategory: (
    fromId: string,
    toId: string
  ) => Promise<{ ok: boolean; total: number; error?: string }>;
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Transaction;
  updateTransaction: (id: string, updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => void;
  deleteTransaction: (id: string) => void;
  addSubscription: (sub: Omit<Subscription, 'id' | 'createdAt'>) => Subscription;
  updateSubscription: (
    id: string,
    updates: Partial<Omit<Subscription, 'id' | 'createdAt'>>
  ) => void;
  deleteSubscription: (id: string) => void;
  applyAutoBilling: (
    generatedTransactions: Transaction[],
    updatedSubscriptions: Subscription[],
    updatedLoans?: Loan[]
  ) => void;
  addLoan: (
    loan: Omit<Loan, 'id' | 'createdAt'>,
    disbursementTx?: Omit<Transaction, 'id' | 'createdAt' | 'loanId'>
  ) => Loan;
  updateLoan: (id: string, updates: Partial<Omit<Loan, 'id' | 'createdAt'>>) => void;
  deleteLoan: (id: string) => void;
  recordLoanPayment: (
    loanId: string,
    paymentInLoanCurrency: number,
    txs: Array<Omit<Transaction, 'id' | 'createdAt' | 'loanId'>>
  ) => void;
  addDeferredPlan: (plan: DeferredPlan, generatedTransactions: Transaction[]) => void;
  convertExpenseToDeferredPlan: (
    originalTxId: string,
    plan: DeferredPlan,
    generatedTransactions: Transaction[]
  ) => void;
  deleteDeferredPlan: (planId: string) => void;
  restoreFromBackup: (rawJson: string) => Promise<UserProfile>;
  exportBackup: () => string;
  exportUserBackup: () => void;
  importUserBackup: (file: File) => Promise<{ ok: boolean; errorKey?: string }>;
  resetFinancialData: () => void;
  signOut: () => void;
  deleteAccount: () => Promise<void>;
  activeDeviceId: string;
  deviceLimitState: {
    userId: string;
    profile: UserProfile;
    sessions: UserDeviceSession[];
    maxDevices: number;
  } | null;
  remoteRevokedNotice: boolean;
  clearRemoteRevokedNotice: () => void;
  revokeBlockedDeviceAndContinue: (deviceId: string) => Promise<void>;
  autoDismissDeviceLimit: () => Promise<void>;
  cancelDeviceLimit: () => Promise<void>;
  refreshActiveDevices: () => Promise<UserDeviceSession[]>;
  revokeDevice: (deviceId: string) => Promise<void>;
  revokeOtherDevices: () => Promise<void>;
}

const EMAIL_INDEX_KEY = 'growy_email_index_v1';
const SESSION_KEY = 'growy_session_v1';
const USER_KEY_PREFIX = 'growy_user_';

export const DEFAULT_PREFERENCES: UserPreferences = {
  accentColor: '#97f2cc',
  currency: 'USD',
  language: 'en',
  sidebarCollapsed: false,
  accountsSortBy: 'name',
  accountsSortDirection: 'asc',
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getUserStorageKey(id: string): string {
  return `${USER_KEY_PREFIX}${id}`;
}

async function hashPassword(password: string, email: string): Promise<string> {
  const payload = `${normalizeEmail(email)}::${password}`;
  const encoded = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function readEmailIndex(): Record<string, string> {
  try {
    const raw = localStorage.getItem(EMAIL_INDEX_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeEmailIndex(index: Record<string, string>): void {
  localStorage.setItem(EMAIL_INDEX_KEY, JSON.stringify(index));
}

function readUserRecord(id: string): StoredUserRecord | null {
  try {
    const raw = localStorage.getItem(getUserStorageKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredUserRecord;
    return parsed && typeof parsed === 'object' && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

function writeUserRecord(record: StoredUserRecord): void {
  localStorage.setItem(getUserStorageKey(record.id), JSON.stringify(record));
}

const VALID_SORT_OPTIONS = new Set<AccountsSortOption>([
  'createdAt',
  'name',
  'balance',
  'currency',
  'type',
]);

function normalizeSortOption(val: unknown): AccountsSortOption {
  if (val === 'default') return 'createdAt';
  if (val === 'alphabetical') return 'name';
  if (val === 'highest_balance') return 'balance';
  return typeof val === 'string' && VALID_SORT_OPTIONS.has(val as AccountsSortOption)
    ? (val as AccountsSortOption)
    : 'name';
}

function normalizeSortDirection(val: unknown): SortDirection {
  return val === 'asc' || val === 'desc' ? val : 'asc';
}

function toPublicProfile(record: StoredUserRecord): UserProfile {
  const language: Locale = record.preferences?.language === 'es' ? 'es' : 'en';
  const currency = record.preferences?.currency || DEFAULT_PREFERENCES.currency;
  const timezone = record.preferences?.timezone;
  const rawAccounts = Array.isArray(record.data?.accounts) ? record.data.accounts : [];
  const rawTransactions = Array.isArray(record.data?.transactions) ? record.data.transactions : [];
  const accountsWithSystem = ensureDeferredSystemAccount(rawAccounts, currency, language);
  const { transactions: materializedTransactions } = materializeDueDeferredTransactions(
    rawTransactions,
    timezone
  );

  return {
    id: record.id,
    fullName: record.fullName,
    email: record.email,
    createdAt: record.createdAt,
    preferences: {
      accentColor: record.preferences?.accentColor || DEFAULT_PREFERENCES.accentColor,
      currency,
      language,
      timezone,
      sidebarCollapsed: Boolean(record.preferences?.sidebarCollapsed),
      accountsSortBy: normalizeSortOption(record.preferences?.accountsSortBy),
      accountsSortDirection: normalizeSortDirection(record.preferences?.accountsSortDirection),
      viewFilters: record.preferences?.viewFilters,
    },
    data: {
      accounts: accountsWithSystem,
      transactions: materializedTransactions,
      budgets: Array.isArray(record.data?.budgets) ? record.data.budgets : [],
      subscriptions: Array.isArray(record.data?.subscriptions) ? record.data.subscriptions : [],
      deferredPlans: Array.isArray(record.data?.deferredPlans) ? record.data.deferredPlans : [],
      loans: Array.isArray(record.data?.loans) ? record.data.loans : [],
    },
  };
}

async function wipeBrowserLocalData(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      await Promise.all(
        dbs
          .map((db) => db.name)
          .filter((name): name is string => Boolean(name))
          .map(
            (name) =>
              new Promise<void>((resolve) => {
                const req = indexedDB.deleteDatabase(name);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
              })
          )
      );
    }
  } catch {
    // ignore IndexedDB errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(
    isSupabaseConfigured ? (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced') : 'local_only'
  );
  const [deviceLimitState, setDeviceLimitState] = useState<{
    userId: string;
    profile: UserProfile;
    sessions: UserDeviceSession[];
    maxDevices: number;
  } | null>(null);
  const [remoteRevokedNotice, setRemoteRevokedNotice] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [passwordResetSuccess, setPasswordResetSuccess] = useState(false);
  const recoveryPendingRef = useRef(false);

  const activeDeviceId = getOrCreateDeviceId();
  const latestUserRef = useRef<UserProfile | null>(null);
  const skipNextPushRef = useRef(false);
  const dirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const deviceCheckInFlightRef = useRef(false);
  const lastActivityTouchMsRef = useRef<number>(0);

  latestUserRef.current = user;

  const handleRemoteRevocation = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    dirtyRef.current = false;
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    setDeviceLimitState(null);
    setRemoteRevokedNotice(true);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    await wipeBrowserLocalData();
  }, []);

  const enforceRemoteSessionValidity = useCallback(
    async (userId: string): Promise<boolean> => {
      if (!isSupabaseConfigured || !supabase) return true;
      const valid = await verifyCurrentDeviceSession(userId);
      if (!valid) {
        await handleRemoteRevocation();
        return false;
      }
      return true;
    },
    [handleRemoteRevocation]
  );

  const flushCloudSync = useCallback(async (profileOverride?: UserProfile | null) => {
    const target = profileOverride ?? latestUserRef.current;
    if (!isSupabaseConfigured || !supabase || !target) return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSyncStatus('syncing');
    try {
      const valid = await enforceRemoteSessionValidity(target.id);
      if (!valid) return;
      await pushCloudVault(target);
      dirtyRef.current = false;
      setSyncStatus('synced');
      const nowMs = Date.now();
      if (nowMs - lastActivityTouchMsRef.current >= 5 * 60 * 1000) {
        lastActivityTouchMsRef.current = nowMs;
        void Promise.resolve(supabase.rpc('touch_user_activity')).catch(() => {});
      }
    } catch {
      setSyncStatus('offline');
    }
  }, [enforceRemoteSessionValidity]);

  const runCloudReconcile = useCallback(async (localProfile: UserProfile) => {
    if (!isSupabaseConfigured || !supabase) return;
    setSyncStatus('syncing');
    try {
      const valid = await enforceRemoteSessionValidity(localProfile.id);
      if (!valid) return;
      const res = await reconcileCloudAndLocal(localProfile);
      if (res.action === 'hydrated_from_cloud' && res.payload) {
        const mergedRecord: StoredUserRecord = {
          id: localProfile.id,
          fullName:
            typeof res.payload.fullName === 'string' && res.payload.fullName.trim()
              ? res.payload.fullName
              : localProfile.fullName,
          email: localProfile.email,
          passwordHash: readUserRecord(localProfile.id)?.passwordHash ?? '',
          createdAt:
            typeof res.payload.createdAt === 'string'
              ? res.payload.createdAt
              : localProfile.createdAt,
          preferences: res.payload.preferences
            ? { ...localProfile.preferences, ...res.payload.preferences }
            : localProfile.preferences,
          data: {
            accounts: Array.isArray(res.payload.data?.accounts) ? res.payload.data.accounts : [],
            transactions: Array.isArray(res.payload.data?.transactions)
              ? res.payload.data.transactions
              : [],
            budgets: Array.isArray(res.payload.data?.budgets) ? res.payload.data.budgets : [],
            subscriptions: Array.isArray(res.payload.data?.subscriptions)
              ? res.payload.data.subscriptions
              : [],
            deferredPlans: Array.isArray(res.payload.data?.deferredPlans)
              ? res.payload.data.deferredPlans
              : [],
            loans: Array.isArray(res.payload.data?.loans) ? res.payload.data.loans : [],
          },
        };
        writeUserRecord(mergedRecord);
        skipNextPushRef.current = true;
        dirtyRef.current = false;
        setUser(toPublicProfile(mergedRecord));
      }
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  }, []);

  const ensureLocalRecordForCloudUser = useCallback(
    (cloudUser: { id: string; email?: string; user_metadata?: Record<string, unknown> }): StoredUserRecord => {
      const existing = readUserRecord(cloudUser.id);
      if (existing) return existing;

      const detected = detectUserEnvironment();
      const email = normalizeEmail(cloudUser.email ?? '');
      const metaName =
        typeof cloudUser.user_metadata?.full_name === 'string'
          ? cloudUser.user_metadata.full_name.trim()
          : '';
      const created: StoredUserRecord = {
        id: cloudUser.id,
        fullName: metaName || email.split('@')[0] || 'Growy User',
        email,
        passwordHash: '',
        createdAt: new Date().toISOString(),
        preferences: {
          accentColor: DEFAULT_PREFERENCES.accentColor,
          currency: detected.currency,
          language: detected.language,
          timezone: detected.timezone,
          sidebarCollapsed: DEFAULT_PREFERENCES.sidebarCollapsed,
          accountsSortBy: DEFAULT_PREFERENCES.accountsSortBy,
          accountsSortDirection: DEFAULT_PREFERENCES.accountsSortDirection,
        },
        data: {
          accounts: [],
          transactions: [],
          budgets: [],
          subscriptions: [],
          deferredPlans: [],
          loans: [],
        },
      };
      writeUserRecord(created);
      const index = readEmailIndex();
      if (email) {
        index[email] = cloudUser.id;
        writeEmailIndex(index);
      }
      return created;
    },
    []
  );

  // Instant local load (0ms) + Supabase session reconciliation
  useEffect(() => {
    let active = true;
    try {
      const sessionId = localStorage.getItem(SESSION_KEY);
      if (sessionId) {
        const record = readUserRecord(sessionId);
        if (record) {
          skipNextPushRef.current = true;
          const profile = toPublicProfile(record);
          setUser(profile);
          if (isSupabaseConfigured) {
            void runCloudReconcile(profile);
          }
        } else {
          localStorage.removeItem(SESSION_KEY);
        }
      }
    } finally {
      setIsLoading(false);
    }

    if (!isSupabaseConfigured || !supabase) return;

    const completeAuthenticatedEntry = async (profile: UserProfile) => {
      if (deviceCheckInFlightRef.current) return;
      deviceCheckInFlightRef.current = true;
      try {
        const reg = await registerOrTouchDeviceSession(profile.id);
        if (!active) return;
        if (!reg.allowed) {
          localStorage.removeItem(SESSION_KEY);
          setUser(null);
          setDeviceLimitState({
            userId: profile.id,
            profile,
            sessions: reg.sessions,
            maxDevices: reg.maxDevices,
          });
          return;
        }
        setDeviceLimitState(null);
        setRemoteRevokedNotice(false);
        localStorage.setItem(SESSION_KEY, profile.id);
        skipNextPushRef.current = true;
        setUser(profile);
        void runCloudReconcile(profile);
      } finally {
        deviceCheckInFlightRef.current = false;
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (!active || !data.session?.user || recoveryPendingRef.current) return;
      const rec = ensureLocalRecordForCloudUser(data.session.user);
      const profile = toPublicProfile(rec);
      void completeAuthenticatedEntry(profile);
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        recoveryPendingRef.current = false;
        setIsPasswordRecovery(false);
        localStorage.removeItem(SESSION_KEY);
        setUser(null);
        setDeviceLimitState(null);
      } else if (event === 'PASSWORD_RECOVERY') {
        recoveryPendingRef.current = true;
        setIsPasswordRecovery(true);
      } else if (session?.user && event === 'SIGNED_IN') {
        if (recoveryPendingRef.current) return;
        const rec = ensureLocalRecordForCloudUser(session.user);
        const profile = toPublicProfile(rec);
        void completeAuthenticatedEntry(profile);
      }
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [ensureLocalRecordForCloudUser, runCloudReconcile]);

  // Debounced 1500ms cloud upsert on local mutations + visibility/unload/online flush
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user) return;

    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    dirtyRef.current = true;
    setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'syncing');

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void flushCloudSync(user);
    }, 1500);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [user, flushCloudSync]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && dirtyRef.current) {
        void flushCloudSync();
      } else if (document.visibilityState === 'visible' && latestUserRef.current) {
        void enforceRemoteSessionValidity(latestUserRef.current.id);
      }
    };
    const handleBeforeUnload = () => {
      if (dirtyRef.current) {
        void flushCloudSync();
      }
    };
    const handleOnline = () => {
      if (dirtyRef.current) {
        void flushCloudSync();
      } else if (latestUserRef.current) {
        void runCloudReconcile(latestUserRef.current);
      }
    };
    const handleOffline = () => setSyncStatus('offline');

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushCloudSync, runCloudReconcile, enforceRemoteSessionValidity]);

  const mapSupabaseAuthError = (error: { message?: string; code?: string }): Error => {
    const msg = (error.message ?? '').toLowerCase();
    const code = (error.code ?? '').toLowerCase();

    if (
      msg.includes('user already registered') ||
      msg.includes('already been registered') ||
      code === 'user_already_exists'
    ) {
      return new Error('auth.errorAccountExists');
    }
    if (
      msg.includes('password should be at least 6') ||
      msg.includes('weak_password') ||
      code === 'weak_password'
    ) {
      return new Error('auth.errorPasswordLength');
    }
    if (msg.includes('invalid login credentials') || code === 'invalid_credentials') {
      return new Error('auth.errorInvalidCredentials');
    }
    if (msg.includes('email not confirmed') || code === 'email_not_confirmed') {
      return new Error('auth.errorEmailNotConfirmed');
    }
    return new Error(error.message?.trim() || 'auth.errorGeneric');
  };

  const signIn = useCallback(
    async (usernameOrEmail: string, pin: string) => {
      const normalized = normalizeUsername(usernameOrEmail);

      if (isSupabaseConfigured && supabase) {
        const { data: fnData, error: fnErr } = await supabase.functions.invoke(
          'resolve-username-login',
          {
            body: { username: normalized, password: pin },
          }
        );

        const payload = fnData as
          | {
              ok?: boolean;
              error?: string;
              session?: { access_token: string; refresh_token: string };
            }
          | null;

        if (fnErr || !payload?.ok || !payload.session) {
          const msg = (payload?.error ?? fnErr?.message ?? '').toLowerCase();
          if (msg.includes('email not confirmed')) {
            throw new Error('auth.errorEmailNotConfirmed');
          }
          throw new Error('auth.errorInvalidCredentials');
        }

        const { data: sessionData, error: sessionErr } = await supabase.auth.setSession({
          access_token: payload.session.access_token,
          refresh_token: payload.session.refresh_token,
        });

        if (sessionErr || !sessionData.user) {
          throw new Error('auth.errorInvalidCredentials');
        }

        const rec = ensureLocalRecordForCloudUser(sessionData.user);
        const profile = toPublicProfile(rec);
        const reg = await registerOrTouchDeviceSession(profile.id);
        if (!reg.allowed) {
          localStorage.removeItem(SESSION_KEY);
          setUser(null);
          setDeviceLimitState({
            userId: profile.id,
            profile,
            sessions: reg.sessions,
            maxDevices: reg.maxDevices,
          });
          return;
        }
        setDeviceLimitState(null);
        setRemoteRevokedNotice(false);
        localStorage.setItem(SESSION_KEY, rec.id);
        skipNextPushRef.current = true;
        setUser(profile);
        void runCloudReconcile(profile);
        return;
      }

      const index = readEmailIndex();
      const userId = index[normalized];
      const record = userId ? readUserRecord(userId) : null;

      if (!record) {
        throw new Error('auth.errorAccountNotFound');
      }

      const candidateHash = await hashPassword(pin, normalized);
      if (candidateHash !== record.passwordHash) {
        throw new Error('auth.errorWrongPassword');
      }

      localStorage.setItem(SESSION_KEY, record.id);
      setUser(toPublicProfile(record));
    },
    [ensureLocalRecordForCloudUser, runCloudReconcile]
  );

  const verifySignupOtp = useCallback(
    async (email: string, token: string) => {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('auth.errorGeneric');
      }
      const normalized = normalizeEmail(email);
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalized,
        token: token.trim(),
        type: 'signup',
      });
      if (error || !data.user) {
        throw error ? mapSupabaseAuthError(error) : new Error('auth.errorInvalidOtp');
      }

      const rec = ensureLocalRecordForCloudUser(data.user);
      const profile = toPublicProfile(rec);
      const reg = await registerOrTouchDeviceSession(profile.id);
      if (!reg.allowed) {
        localStorage.removeItem(SESSION_KEY);
        setUser(null);
        setDeviceLimitState({
          userId: profile.id,
          profile,
          sessions: reg.sessions,
          maxDevices: reg.maxDevices,
        });
        return;
      }

      setDeviceLimitState(null);
      setRemoteRevokedNotice(false);
      localStorage.setItem(SESSION_KEY, rec.id);
      skipNextPushRef.current = true;
      setUser(profile);
      void flushCloudSync(profile);
    },
    [ensureLocalRecordForCloudUser, flushCloudSync]
  );

  const resendSignupOtp = useCallback(async (email: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('auth.errorGeneric');
    }
    const normalized = normalizeEmail(email);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalized,
    });
    if (error) {
      throw mapSupabaseAuthError(error);
    }
  }, []);

  const clearPasswordResetSuccess = useCallback(() => {
    setPasswordResetSuccess(false);
  }, []);

  const requestPasswordRecovery = useCallback(async (email: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('auth.errorGeneric');
    }
    const normalized = normalizeEmail(email);
    const { error } = await supabase.auth.resetPasswordForEmail(normalized);
    if (error) {
      throw mapSupabaseAuthError(error);
    }
  }, []);

  const verifyRecoveryOtp = useCallback(async (email: string, token: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('auth.errorGeneric');
    }
    const normalized = normalizeEmail(email);
    recoveryPendingRef.current = true;
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalized,
        token: token.trim(),
        type: 'recovery',
      });
      if (error || !data.user) {
        recoveryPendingRef.current = false;
        throw error ? mapSupabaseAuthError(error) : new Error('auth.otpErrorInvalid');
      }
      setIsPasswordRecovery(true);
    } catch (err) {
      recoveryPendingRef.current = false;
      throw err;
    }
  }, []);

  const completePasswordRecovery = useCallback(
    async (newPassword: string) => {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('auth.errorGeneric');
      }
      const { data, error } = await supabase.auth.updateUser({ password: newPassword });
      if (error || !data.user) {
        throw error ? mapSupabaseAuthError(error) : new Error('auth.errorGeneric');
      }

      recoveryPendingRef.current = false;
      setIsPasswordRecovery(false);
      setPasswordResetSuccess(true);

      const rec = ensureLocalRecordForCloudUser(data.user);
      const profile = toPublicProfile(rec);
      const reg = await registerOrTouchDeviceSession(profile.id);
      if (!reg.allowed) {
        localStorage.removeItem(SESSION_KEY);
        setUser(null);
        setDeviceLimitState({
          userId: profile.id,
          profile,
          sessions: reg.sessions,
          maxDevices: reg.maxDevices,
        });
        return;
      }

      setDeviceLimitState(null);
      setRemoteRevokedNotice(false);
      localStorage.setItem(SESSION_KEY, rec.id);
      skipNextPushRef.current = true;
      setUser(profile);
      void runCloudReconcile(profile);
    },
    [ensureLocalRecordForCloudUser, runCloudReconcile]
  );

  const cancelPasswordRecovery = useCallback(async () => {
    recoveryPendingRef.current = false;
    setIsPasswordRecovery(false);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => { });
    }
  }, []);

  const createAccount = useCallback(
    async (input: CreateAccountInput) => {
      const normalized = normalizeEmail(input.email);
      const detected = detectUserEnvironment();

      if (isSupabaseConfigured && supabase) {
        const initialLocale: Locale =
          input.language === 'es' || input.language === 'en'
            ? input.language
            : detected.language;
        const normalizedUsername = input.username ? normalizeUsername(input.username) : normalized;
        if (input.username && !isValidStandardUsername(normalizedUsername)) {
          throw new Error('auth.errorInvalidUsername');
        }
        if (input.username) {
          const { data: available } = await supabase.rpc('check_username_available', {
            p_username: normalizedUsername,
          });
          if (available === false) {
            throw new Error('auth.errorUsernameTaken');
          }
        }
        const { data, error } = await supabase.auth.signUp({
          email: normalized,
          password: input.pin,
          options: {
            data: {
              full_name: input.fullName.trim(),
              locale: initialLocale,
              username: normalizedUsername,
            },
          },
        });
        if (error) {
          throw mapSupabaseAuthError(error);
        }
        if (!data.user) {
          throw new Error('auth.errorGeneric');
        }
        if (data.session) {
          await supabase.rpc('update_own_username', { p_username: normalizedUsername });
        }

        const record: StoredUserRecord = {
          id: data.user.id,
          fullName: input.fullName.trim(),
          email: normalized,
          passwordHash: '',
          createdAt: new Date().toISOString(),
          preferences: {
            accentColor: DEFAULT_PREFERENCES.accentColor,
            currency: detected.currency,
            language:
              input.language === 'es' || input.language === 'en'
                ? input.language
                : detected.language,
            timezone: detected.timezone,
            sidebarCollapsed: DEFAULT_PREFERENCES.sidebarCollapsed,
            accountsSortBy: DEFAULT_PREFERENCES.accountsSortBy,
            accountsSortDirection: DEFAULT_PREFERENCES.accountsSortDirection,
          },
          data: {
            accounts: [],
            transactions: [],
            budgets: [],
            subscriptions: [],
            deferredPlans: [],
            loans: [],
          },
        };
        writeUserRecord(record);
        const index = readEmailIndex();
        index[normalized] = record.id;
        writeEmailIndex(index);

        if (!data.session) {
          throw new Error('auth.noticeConfirmEmail');
        }

        localStorage.setItem(SESSION_KEY, record.id);
        const profile = toPublicProfile(record);
        skipNextPushRef.current = true;
        setUser(profile);
        void flushCloudSync(profile);
        return;
      }

      const index = readEmailIndex();
      if (index[normalized] && readUserRecord(index[normalized])) {
        throw new Error('auth.errorAccountExists');
      }

      const id = crypto.randomUUID();
      const passwordHash = await hashPassword(input.pin, normalized);
      const record: StoredUserRecord = {
        id,
        fullName: input.fullName.trim(),
        email: normalized,
        passwordHash,
        createdAt: new Date().toISOString(),
        preferences: {
          accentColor: DEFAULT_PREFERENCES.accentColor,
          currency: detected.currency,
          language:
            input.language === 'es' || input.language === 'en' ? input.language : detected.language,
          timezone: detected.timezone,
          sidebarCollapsed: DEFAULT_PREFERENCES.sidebarCollapsed,
          accountsSortBy: DEFAULT_PREFERENCES.accountsSortBy,
          accountsSortDirection: DEFAULT_PREFERENCES.accountsSortDirection,
        },
        data: {
          accounts: [],
          transactions: [],
          budgets: [],
          subscriptions: [],
          deferredPlans: [],
          loans: [],
        },
      };

      writeUserRecord(record);
      index[normalized] = id;
      writeEmailIndex(index);
      localStorage.setItem(SESSION_KEY, id);
      setUser(toPublicProfile(record));
    },
    [flushCloudSync]
  );

  const updateUserPreferences = useCallback((partialPrefs: Partial<UserPreferences>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const nextViewFilters =
        'viewFilters' in partialPrefs
          ? partialPrefs.viewFilters === undefined
            ? undefined
            : {
              ...prev.preferences.viewFilters,
              ...partialPrefs.viewFilters,
            }
          : prev.preferences.viewFilters;

      const nextPreferences: UserPreferences = {
        ...prev.preferences,
        ...partialPrefs,
        viewFilters: nextViewFilters,
      };
      const updatedProfile: UserProfile = {
        ...prev,
        preferences: nextPreferences,
      };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({
          ...existing,
          preferences: nextPreferences,
        });
      }
      return updatedProfile;
    });
  }, []);

  const syncBaseCurrencyAndConvertDeferred = useCallback(
    (
      nextCurrency: string,
      convertBetween: (amount: number, from: string, to: string) => number
    ) => {
      setUser((prev) => {
        if (!prev) return prev;
        const converted = convertDeferredSystemToBaseCurrency(
          prev.data.accounts,
          prev.data.transactions,
          nextCurrency,
          convertBetween
        );
        const currencyChanged = prev.preferences.currency !== nextCurrency;
        if (!currencyChanged && !converted.changed) return prev;

        const nextPreferences: UserPreferences = {
          ...prev.preferences,
          currency: nextCurrency,
        };
        const nextData: UserFinancialData = converted.changed
          ? {
            ...prev.data,
            accounts: converted.accounts,
            transactions: converted.transactions,
          }
          : prev.data;

        const updatedProfile: UserProfile = {
          ...prev,
          preferences: nextPreferences,
          data: nextData,
        };

        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({
            ...existing,
            preferences: nextPreferences,
            data: nextData,
          });
        }
        return updatedProfile;
      });
    },
    []
  );

  const addFinancialAccount = useCallback(
    (input: Omit<Account, 'id' | 'createdAt'>): Account => {
      const newAccount: Account = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      setUser((prev) => {
        if (!prev) return prev;
        const nextData: UserFinancialData = {
          ...prev.data,
          accounts: [newAccount, ...prev.data.accounts],
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
      return newAccount;
    },
    []
  );

  const updateFinancialAccount = useCallback(
    (id: string, updates: Partial<Omit<Account, 'id' | 'createdAt'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const nextAccounts = prev.data.accounts.map((acc) =>
          acc.id === id && !acc.isSystem ? { ...acc, ...updates } : acc
        );
        const nextData: UserFinancialData = { ...prev.data, accounts: nextAccounts };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
    },
    []
  );

  const deleteFinancialAccount = useCallback((id: string) => {
    setUser((prev) => {
      if (!prev) return prev;
      const target = prev.data.accounts.find((acc) => acc.id === id);
      if (target?.isSystem) return prev;
      const nextAccounts = prev.data.accounts.filter((acc) => acc.id !== id || acc.isSystem);
      const nextData: UserFinancialData = { ...prev.data, accounts: nextAccounts };
      const updatedProfile: UserProfile = { ...prev, data: nextData };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({ ...existing, data: nextData });
      }
      return updatedProfile;
    });
  }, []);

  const addBudgetCategory = useCallback(
    (input: Omit<BudgetCategory, 'id' | 'createdAt'>): BudgetCategory => {
      const newCategory: BudgetCategory = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      setUser((prev) => {
        if (!prev) return prev;
        const nextData: UserFinancialData = {
          ...prev.data,
          budgets: [newCategory, ...prev.data.budgets],
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
      return newCategory;
    },
    []
  );

  const updateBudgetCategory = useCallback(
    (id: string, updates: Partial<Omit<BudgetCategory, 'id' | 'createdAt'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const nextBudgets = prev.data.budgets.map((cat) =>
          cat.id === id ? { ...cat, ...updates } : cat
        );
        const nextData: UserFinancialData = { ...prev.data, budgets: nextBudgets };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
    },
    []
  );

  const deleteBudgetCategory = useCallback((id: string) => {
    setUser((prev) => {
      if (!prev) return prev;
      const nextBudgets = prev.data.budgets.filter((cat) => cat.id !== id);
      const nextData: UserFinancialData = { ...prev.data, budgets: nextBudgets };
      const updatedProfile: UserProfile = { ...prev, data: nextData };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({ ...existing, data: nextData });
      }
      return updatedProfile;
    });
  }, []);

  const reassignAndDeleteCategory = useCallback(
    async (
      fromId: string,
      toId: string
    ): Promise<{ ok: boolean; total: number; error?: string }> => {
      if (!user) return { ok: false, total: 0, error: 'Not authenticated' };
      const fromCat = user.data.budgets.find((c) => c.id === fromId);
      const toCat = user.data.budgets.find((c) => c.id === toId);
      if (!toCat || fromId === toId) {
        return { ok: false, total: 0, error: 'Invalid target category' };
      }

      if (isSupabaseConfigured && supabase) {
        const { data: rpcData, error: rpcErr } = await supabase.rpc(
          'reassign_and_delete_category',
          {
            p_from_id: fromId,
            p_to_id: toId,
          }
        );
        if (rpcErr) {
          return { ok: false, total: 0, error: rpcErr.message };
        }
        const rpcTotal =
          typeof (rpcData as { total?: unknown } | null)?.total === 'number'
            ? (rpcData as { total: number }).total
            : 0;

        skipNextPushRef.current = true;
        setUser((prev) => {
          if (!prev) return prev;
          const nextTransactions = prev.data.transactions.map((tx) => {
            const matches =
              tx.categoryId === fromId ||
              (!tx.categoryId && fromCat && tx.category === fromCat.name);
            return matches ? { ...tx, categoryId: toId, category: toCat.name } : tx;
          });
          const nextLoans = (prev.data.loans ?? []).map((loan) =>
            loan.categoryId === fromId ? { ...loan, categoryId: toId } : loan
          );
          const nextSubscriptions = prev.data.subscriptions.map((sub) => {
            if (sub.categoryId !== fromId && sub.interestCategoryId !== fromId) return sub;
            return {
              ...sub,
              categoryId: sub.categoryId === fromId ? toId : sub.categoryId,
              interestCategoryId:
                sub.interestCategoryId === fromId ? toId : sub.interestCategoryId,
            };
          });
          const nextDeferred = (prev.data.deferredPlans ?? []).map((plan) =>
            plan.categoryId === fromId ? { ...plan, categoryId: toId } : plan
          );
          const nextBudgets = prev.data.budgets.filter((cat) => cat.id !== fromId);
          const nextData: UserFinancialData = {
            ...prev.data,
            budgets: nextBudgets,
            transactions: nextTransactions,
            loans: nextLoans,
            subscriptions: nextSubscriptions,
            deferredPlans: nextDeferred,
          };
          const existing = readUserRecord(prev.id);
          if (existing) {
            writeUserRecord({ ...existing, data: nextData });
          }
          return { ...prev, data: nextData };
        });

        return { ok: true, total: rpcTotal };
      }

      // Local-only fallback (no Supabase configured)
      let localTotal = 0;
      setUser((prev) => {
        if (!prev) return prev;
        const nextTransactions = prev.data.transactions.map((tx) => {
          const matches =
            tx.categoryId === fromId ||
            (!tx.categoryId && fromCat && tx.category === fromCat.name);
          if (matches) {
            localTotal += 1;
            return { ...tx, categoryId: toId, category: toCat.name };
          }
          return tx;
        });
        const nextLoans = (prev.data.loans ?? []).map((loan) => {
          if (loan.categoryId === fromId) {
            localTotal += 1;
            return { ...loan, categoryId: toId };
          }
          return loan;
        });
        const nextSubscriptions = prev.data.subscriptions.map((sub) => {
          if (sub.categoryId !== fromId && sub.interestCategoryId !== fromId) return sub;
          localTotal += 1;
          return {
            ...sub,
            categoryId: sub.categoryId === fromId ? toId : sub.categoryId,
            interestCategoryId:
              sub.interestCategoryId === fromId ? toId : sub.interestCategoryId,
          };
        });
        const nextDeferred = (prev.data.deferredPlans ?? []).map((plan) => {
          if (plan.categoryId === fromId) {
            localTotal += 1;
            return { ...plan, categoryId: toId };
          }
          return plan;
        });
        const nextBudgets = prev.data.budgets.filter((cat) => cat.id !== fromId);
        const nextData: UserFinancialData = {
          ...prev.data,
          budgets: nextBudgets,
          transactions: nextTransactions,
          loans: nextLoans,
          subscriptions: nextSubscriptions,
          deferredPlans: nextDeferred,
        };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return { ...prev, data: nextData };
      });
      return { ok: true, total: localTotal };
    },
    [user]
  );

  const addTransaction = useCallback((input: Omit<Transaction, 'id' | 'createdAt'>): Transaction => {
    const newTx: Transaction = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    setUser((prev) => {
      if (!prev) return prev;
      const nextData: UserFinancialData = {
        ...prev.data,
        transactions: [newTx, ...prev.data.transactions],
      };
      const updatedProfile: UserProfile = { ...prev, data: nextData };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({ ...existing, data: nextData });
      }
      return updatedProfile;
    });
    return newTx;
  }, []);

  const updateTransaction = useCallback(
    (id: string, updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const nextTransactions = prev.data.transactions.map((tx) =>
          tx.id === id ? { ...tx, ...updates } : tx
        );
        const nextData: UserFinancialData = { ...prev.data, transactions: nextTransactions };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
    },
    []
  );

  const deleteTransaction = useCallback((id: string) => {
    setUser((prev) => {
      if (!prev) return prev;
      const targetTx = prev.data.transactions.find((tx) => tx.id === id);
      if (!targetTx) return prev;

      let nextTransactions: Transaction[];
      let nextLoans = prev.data.loans ?? [];
      let nextSubscriptions = prev.data.subscriptions ?? [];

      if (targetTx.loanId && targetTx.loanEntryKind === 'disbursement') {
        // Case A: Deleting the initial loan disbursement cascades to the entire loan and its repayments
        const targetLoanId = targetTx.loanId;
        nextLoans = nextLoans.filter((loan) => loan.id !== targetLoanId);
        nextTransactions = prev.data.transactions.filter((tx) => tx.loanId !== targetLoanId);
        nextSubscriptions = nextSubscriptions.map((sub) =>
          sub.linkedLoanId === targetLoanId ? { ...sub, linkedLoanId: undefined } : sub
        );
      } else if (targetTx.loanId && targetTx.loanEntryKind === 'repayment') {
        // Case B: Deleting a loan repayment recalculates paidAmount from remaining repayments
        const targetLoanId = targetTx.loanId;
        nextTransactions = prev.data.transactions.filter((tx) => tx.id !== id);
        const recalculatedPaid = nextTransactions
          .filter((tx) => tx.loanId === targetLoanId && tx.loanEntryKind === 'repayment')
          .reduce((sum, tx) => sum + (Number(tx.toAmount ?? tx.amount) || 0), 0);
        nextLoans = nextLoans.map((loan) =>
          loan.id === targetLoanId ? { ...loan, paidAmount: Math.max(0, recalculatedPaid) } : loan
        );
      } else {
        // Case C: Standard transaction deletion
        nextTransactions = prev.data.transactions.filter((tx) => tx.id !== id);
      }

      const nextData: UserFinancialData = {
        ...prev.data,
        transactions: nextTransactions,
        loans: nextLoans,
        subscriptions: nextSubscriptions,
      };
      const updatedProfile: UserProfile = { ...prev, data: nextData };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({ ...existing, data: nextData });
      }
      return updatedProfile;
    });
  }, []);

  const addSubscription = useCallback(
    (input: Omit<Subscription, 'id' | 'createdAt'>): Subscription => {
      const newSub: Subscription = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      setUser((prev) => {
        if (!prev) return prev;
        const nextData: UserFinancialData = {
          ...prev.data,
          subscriptions: [newSub, ...(prev.data.subscriptions ?? [])],
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
      return newSub;
    },
    []
  );

  const updateSubscription = useCallback(
    (id: string, updates: Partial<Omit<Subscription, 'id' | 'createdAt'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const nextSubs = (prev.data.subscriptions ?? []).map((sub) =>
          sub.id === id ? { ...sub, ...updates } : sub
        );
        const nextData: UserFinancialData = { ...prev.data, subscriptions: nextSubs };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
    },
    []
  );

  const deleteSubscription = useCallback((id: string) => {
    setUser((prev) => {
      if (!prev) return prev;
      const nextSubs = (prev.data.subscriptions ?? []).filter((sub) => sub.id !== id);
      const nextData: UserFinancialData = { ...prev.data, subscriptions: nextSubs };
      const updatedProfile: UserProfile = { ...prev, data: nextData };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({ ...existing, data: nextData });
      }
      return updatedProfile;
    });
  }, []);

  const applyAutoBilling = useCallback(
    (
      generatedTransactions: Transaction[],
      updatedSubscriptions: Subscription[],
      updatedLoans?: Loan[]
    ) => {
      if (generatedTransactions.length === 0) return;
      setUser((prev) => {
        if (!prev) return prev;
        const nextData: UserFinancialData = {
          ...prev.data,
          transactions: [...generatedTransactions, ...prev.data.transactions],
          subscriptions: updatedSubscriptions,
          loans: updatedLoans ?? prev.data.loans ?? [],
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
    },
    []
  );

  const addLoan = useCallback(
    (
      input: Omit<Loan, 'id' | 'createdAt'>,
      disbursementTx?: Omit<Transaction, 'id' | 'createdAt' | 'loanId'>
    ): Loan => {
      const newLoan: Loan = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      const createdTx: Transaction | null = disbursementTx
        ? {
          ...disbursementTx,
          id: crypto.randomUUID(),
          loanId: newLoan.id,
          loanEntryKind: 'disbursement',
          excludeFromCashFlow: true,
          createdAt: new Date().toISOString(),
        }
        : null;

      setUser((prev) => {
        if (!prev) return prev;
        const nextData: UserFinancialData = {
          ...prev.data,
          loans: [newLoan, ...(prev.data.loans ?? [])],
          transactions: createdTx
            ? [createdTx, ...prev.data.transactions]
            : prev.data.transactions,
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
      return newLoan;
    },
    []
  );

  const updateLoan = useCallback(
    (id: string, updates: Partial<Omit<Loan, 'id' | 'createdAt'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const nextLoans = (prev.data.loans ?? []).map((loan) =>
          loan.id === id ? { ...loan, ...updates } : loan
        );
        const nextData: UserFinancialData = { ...prev.data, loans: nextLoans };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
    },
    []
  );

  const deleteLoan = useCallback((id: string) => {
    setUser((prev) => {
      if (!prev) return prev;
      const nextLoans = (prev.data.loans ?? []).filter((loan) => loan.id !== id);
      const nextTransactions = prev.data.transactions.filter((tx) => tx.loanId !== id);
      const nextSubscriptions = (prev.data.subscriptions ?? []).map((sub) =>
        sub.linkedLoanId === id ? { ...sub, linkedLoanId: undefined } : sub
      );
      const nextData: UserFinancialData = {
        ...prev.data,
        loans: nextLoans,
        transactions: nextTransactions,
        subscriptions: nextSubscriptions,
      };
      const updatedProfile: UserProfile = { ...prev, data: nextData };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({ ...existing, data: nextData });
      }
      return updatedProfile;
    });
  }, []);

  const recordLoanPayment = useCallback(
    (
      loanId: string,
      paymentInLoanCurrency: number,
      txInputs: Array<Omit<Transaction, 'id' | 'createdAt' | 'loanId'>>
    ) => {
      const nowIso = new Date().toISOString();
      const createdTxs: Transaction[] = txInputs.map((txInput) => ({
        ...txInput,
        id: crypto.randomUUID(),
        loanId,
        excludeFromCashFlow: txInput.excludeFromCashFlow ?? true,
        createdAt: nowIso,
      }));

      setUser((prev) => {
        if (!prev) return prev;
        let isLoanNowSettled = false;
        const nextLoans = (prev.data.loans ?? []).map((loan) => {
          if (loan.id !== loanId) return loan;
          const nextPaid = Math.max(0, (Number(loan.paidAmount) || 0) + paymentInLoanCurrency);
          if (nextPaid >= loan.principalAmount) {
            isLoanNowSettled = true;
          }
          return {
            ...loan,
            paidAmount: nextPaid,
          };
        });
        const nextSubscriptions = isLoanNowSettled
          ? (prev.data.subscriptions ?? []).map((sub) =>
            sub.linkedLoanId === loanId && sub.isActive ? { ...sub, isActive: false } : sub
          )
          : prev.data.subscriptions ?? [];
        const nextData: UserFinancialData = {
          ...prev.data,
          loans: nextLoans,
          subscriptions: nextSubscriptions,
          transactions: [...createdTxs, ...prev.data.transactions],
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        return updatedProfile;
      });
    },
    []
  );

  const addDeferredPlan = useCallback(
    (plan: DeferredPlan, generatedTransactions: Transaction[]) => {
      setUser((prev) => {
        if (!prev) return prev;
        const nextData: UserFinancialData = {
          ...prev.data,
          deferredPlans: [plan, ...(prev.data.deferredPlans ?? [])],
          transactions: [...generatedTransactions, ...prev.data.transactions],
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        if (isSupabaseConfigured && supabase) {
          void Promise.resolve(
            supabase.from('deferred_plans').upsert({
              id: plan.id,
              user_id: prev.id,
              kind: plan.kind,
              name: plan.name,
              total_amount: plan.totalAmount,
              currency: plan.currency,
              account_id: plan.accountId,
              category_id: plan.categoryId ?? null,
              installment_count: plan.installmentCount,
              frequency: plan.frequency,
              custom_days: plan.customDays ?? null,
              start_date: plan.startDate,
              created_at: plan.createdAt,
            })
          ).catch(() => { });
        }
        return updatedProfile;
      });
    },
    []
  );

  const convertExpenseToDeferredPlan = useCallback(
    (originalTxId: string, plan: DeferredPlan, generatedTransactions: Transaction[]) => {
      setUser((prev) => {
        if (!prev) return prev;
        const nextData: UserFinancialData = {
          ...prev.data,
          deferredPlans: [plan, ...(prev.data.deferredPlans ?? [])],
          transactions: [
            ...generatedTransactions,
            ...prev.data.transactions.filter((tx) => tx.id !== originalTxId),
          ],
        };
        const updatedProfile: UserProfile = { ...prev, data: nextData };
        const existing = readUserRecord(prev.id);
        if (existing) {
          writeUserRecord({ ...existing, data: nextData });
        }
        if (isSupabaseConfigured && supabase) {
          void Promise.resolve(
            supabase.from('deferred_plans').upsert({
              id: plan.id,
              user_id: prev.id,
              kind: plan.kind,
              name: plan.name,
              total_amount: plan.totalAmount,
              currency: plan.currency,
              account_id: plan.accountId,
              category_id: plan.categoryId ?? null,
              installment_count: plan.installmentCount,
              frequency: plan.frequency,
              custom_days: plan.customDays ?? null,
              start_date: plan.startDate,
              created_at: plan.createdAt,
            })
          ).catch(() => { });
        }
        return updatedProfile;
      });
    },
    []
  );

  const deleteDeferredPlan = useCallback((planId: string) => {
    setUser((prev) => {
      if (!prev) return prev;
      const nextPlans = (prev.data.deferredPlans ?? []).filter((p) => p.id !== planId);
      const nextTransactions = prev.data.transactions.filter(
        (tx) => tx.deferredPlanId !== planId
      );
      const nextData: UserFinancialData = {
        ...prev.data,
        deferredPlans: nextPlans,
        transactions: nextTransactions,
      };
      const updatedProfile: UserProfile = { ...prev, data: nextData };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({ ...existing, data: nextData });
      }
      if (isSupabaseConfigured && supabase) {
        void Promise.resolve(
          supabase.from('deferred_plans').delete().eq('id', planId).eq('user_id', prev.id)
        ).catch(() => { });
      }
      return updatedProfile;
    });
  }, []);

  const restoreFromBackup = useCallback(async (rawJson: string): Promise<UserProfile> => {
    const parsed = JSON.parse(rawJson) as unknown;
    const candidate =
      parsed && typeof parsed === 'object' && 'profile' in parsed
        ? (parsed as { profile: unknown }).profile
        : parsed;

    if (!candidate || typeof candidate !== 'object') {
      throw new Error('auth.errorGeneric');
    }

    const rec = candidate as Partial<StoredUserRecord>;
    if (
      typeof rec.fullName !== 'string' ||
      !rec.fullName.trim() ||
      typeof rec.email !== 'string' ||
      !rec.email.includes('@') ||
      typeof rec.passwordHash !== 'string' ||
      rec.passwordHash.length !== 64
    ) {
      throw new Error('auth.errorGeneric');
    }

    const normalized = normalizeEmail(rec.email);
    const id = typeof rec.id === 'string' && rec.id ? rec.id : crypto.randomUUID();
    const restoredRecord: StoredUserRecord = {
      id,
      fullName: rec.fullName.trim(),
      email: normalized,
      passwordHash: rec.passwordHash,
      createdAt: typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt : new Date().toISOString(),
      preferences: {
        accentColor: rec.preferences?.accentColor || DEFAULT_PREFERENCES.accentColor,
        currency: rec.preferences?.currency || DEFAULT_PREFERENCES.currency,
        language: rec.preferences?.language === 'es' ? 'es' : 'en',
        sidebarCollapsed: Boolean(rec.preferences?.sidebarCollapsed),
        accountsSortBy: normalizeSortOption(rec.preferences?.accountsSortBy),
        accountsSortDirection: normalizeSortDirection(rec.preferences?.accountsSortDirection),
      },
      data: {
        accounts: Array.isArray(rec.data?.accounts) ? rec.data.accounts : [],
        transactions: Array.isArray(rec.data?.transactions) ? rec.data.transactions : [],
        budgets: Array.isArray(rec.data?.budgets) ? rec.data.budgets : [],
        subscriptions: Array.isArray(rec.data?.subscriptions) ? rec.data.subscriptions : [],
        deferredPlans: Array.isArray(rec.data?.deferredPlans) ? rec.data.deferredPlans : [],
        loans: Array.isArray(rec.data?.loans) ? rec.data.loans : [],
      },
    };

    writeUserRecord(restoredRecord);
    const index = readEmailIndex();
    index[normalized] = id;
    writeEmailIndex(index);
    localStorage.setItem(SESSION_KEY, id);

    const publicProfile = toPublicProfile(restoredRecord);
    setUser(publicProfile);
    return publicProfile;
  }, []);

  const exportBackup = useCallback((): string => {
    if (!user) {
      throw new Error('auth.errorGeneric');
    }
    const record = readUserRecord(user.id);
    if (!record) {
      throw new Error('auth.errorGeneric');
    }
    const backup: GrowyBackupFile = {
      version: 1,
      app: 'growy',
      exportedAt: new Date().toISOString(),
      profile: record,
    };
    return JSON.stringify(backup, null, 2);
  }, [user]);

  const exportUserBackup = useCallback((): void => {
    if (!user) return;
    const now = new Date();
    const dateStamp = formatDateYYYYMMDD(now, user.preferences.timezone);

    const backupPayload = {
      version: 1,
      app: 'growy',
      exportedAt: now.toISOString(),
      profile: {
        fullName: user.fullName,
        email: user.email,
        preferences: user.preferences,
      },
      data: {
        accounts: user.data.accounts,
        transactions: user.data.transactions,
        budgets: user.data.budgets,
        subscriptions: user.data.subscriptions ?? [],
        deferredPlans: user.data.deferredPlans ?? [],
        loans: user.data.loans ?? [],
      },
    };

    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `growy-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [user]);

  const importUserBackup = useCallback(
    async (file: File): Promise<{ ok: boolean; errorKey?: string }> => {
      if (!user) {
        return { ok: false, errorKey: 'settings.backupInvalidFile' };
      }

      try {
        const rawText = await file.text();
        const parsed = JSON.parse(rawText) as Record<string, unknown> | null;
        if (!parsed || typeof parsed !== 'object') {
          return { ok: false, errorKey: 'settings.backupInvalidFile' };
        }

        // Support both new backup schema ({ data, profile }) and legacy ({ profile: { data } })
        const profileObj =
          parsed.profile && typeof parsed.profile === 'object'
            ? (parsed.profile as Record<string, unknown>)
            : null;
        const dataCandidate =
          parsed.data && typeof parsed.data === 'object'
            ? (parsed.data as Record<string, unknown>)
            : profileObj?.data && typeof profileObj.data === 'object'
              ? (profileObj.data as Record<string, unknown>)
              : null;

        if (
          !dataCandidate ||
          !Array.isArray(dataCandidate.accounts) ||
          !Array.isArray(dataCandidate.transactions) ||
          !Array.isArray(dataCandidate.budgets)
        ) {
          return { ok: false, errorKey: 'settings.backupInvalidFile' };
        }

        const nextData: UserFinancialData = {
          accounts: dataCandidate.accounts as Account[],
          transactions: dataCandidate.transactions as Transaction[],
          budgets: dataCandidate.budgets as BudgetCategory[],
          subscriptions: Array.isArray(dataCandidate.subscriptions)
            ? (dataCandidate.subscriptions as Subscription[])
            : [],
          deferredPlans: Array.isArray(dataCandidate.deferredPlans)
            ? (dataCandidate.deferredPlans as DeferredPlan[])
            : [],
          loans: Array.isArray(dataCandidate.loans) ? (dataCandidate.loans as Loan[]) : [],
        };

        const prefsCandidate =
          profileObj?.preferences && typeof profileObj.preferences === 'object'
            ? (profileObj.preferences as Partial<UserPreferences>)
            : null;

        const existing = readUserRecord(user.id);
        if (!existing) {
          return { ok: false, errorKey: 'settings.backupInvalidFile' };
        }

        const nextPreferences: UserPreferences = prefsCandidate
          ? {
            accentColor:
              typeof prefsCandidate.accentColor === 'string' && prefsCandidate.accentColor
                ? prefsCandidate.accentColor
                : existing.preferences.accentColor,
            currency:
              typeof prefsCandidate.currency === 'string' && prefsCandidate.currency
                ? prefsCandidate.currency
                : existing.preferences.currency,
            language: prefsCandidate.language === 'es' ? 'es' : prefsCandidate.language === 'en' ? 'en' : existing.preferences.language,
            timezone:
              typeof prefsCandidate.timezone === 'string' && prefsCandidate.timezone
                ? prefsCandidate.timezone
                : existing.preferences.timezone,
            sidebarCollapsed:
              typeof prefsCandidate.sidebarCollapsed === 'boolean'
                ? prefsCandidate.sidebarCollapsed
                : existing.preferences.sidebarCollapsed,
            accountsSortBy: normalizeSortOption(
              prefsCandidate.accountsSortBy ?? existing.preferences.accountsSortBy
            ),
            accountsSortDirection: normalizeSortDirection(
              prefsCandidate.accountsSortDirection ?? existing.preferences.accountsSortDirection
            ),
            viewFilters:
              prefsCandidate.viewFilters && typeof prefsCandidate.viewFilters === 'object'
                ? prefsCandidate.viewFilters
                : undefined,
          }
          : existing.preferences;

        const updatedRecord: StoredUserRecord = {
          ...existing,
          preferences: nextPreferences,
          data: nextData,
        };

        writeUserRecord(updatedRecord);
        setUser(toPublicProfile(updatedRecord));
        return { ok: true };
      } catch {
        return { ok: false, errorKey: 'settings.backupInvalidFile' };
      }
    },
    [user]
  );

  const resetFinancialData = useCallback(() => {
    setUser((prev) => {
      if (!prev) return prev;
      const emptyData: UserFinancialData = {
        accounts: ensureDeferredSystemAccount([], prev.preferences.currency, prev.preferences.language),
        transactions: [],
        budgets: [],
        subscriptions: [],
        deferredPlans: [],
        loans: [],
      };
      const cleanPreferences: UserPreferences = {
        ...prev.preferences,
        accountsSortBy: DEFAULT_PREFERENCES.accountsSortBy,
        accountsSortDirection: DEFAULT_PREFERENCES.accountsSortDirection,
        viewFilters: undefined,
      };
      const existing = readUserRecord(prev.id);
      if (existing) {
        writeUserRecord({
          ...existing,
          preferences: cleanPreferences,
          data: emptyData,
        });
      }
      return {
        ...prev,
        preferences: cleanPreferences,
        data: emptyData,
      };
    });
  }, []);

  const signOut = useCallback(async () => {
    const currentUserId = latestUserRef.current?.id;
    if (dirtyRef.current) {
      await flushCloudSync();
    }
    if (isSupabaseConfigured && supabase) {
      try {
        if (currentUserId) {
          await revokeDeviceSession(currentUserId, activeDeviceId);
        }
      } finally {
        await supabase.auth.signOut({ scope: 'local' });
      }
    }
    localStorage.removeItem(SESSION_KEY);
    await wipeBrowserLocalData();
    setUser(null);
    setDeviceLimitState(null);
  }, [flushCloudSync, activeDeviceId]);

  const clearRemoteRevokedNotice = useCallback(() => {
    setRemoteRevokedNotice(false);
  }, []);

  const revokeBlockedDeviceAndContinue = useCallback(
    async (deviceId: string) => {
      if (!deviceLimitState) return;
      const { userId, profile } = deviceLimitState;
      await revokeDeviceSession(userId, deviceId);
      const reg = await registerOrTouchDeviceSession(userId);
      if (!reg.allowed) {
        setDeviceLimitState({ userId, profile, sessions: reg.sessions, maxDevices: reg.maxDevices });
        return;
      }
      setDeviceLimitState(null);
      setRemoteRevokedNotice(false);
      localStorage.setItem(SESSION_KEY, profile.id);
      skipNextPushRef.current = true;
      setUser(profile);
      void runCloudReconcile(profile);
    },
    [deviceLimitState, runCloudReconcile]
  );

  const autoDismissDeviceLimit = useCallback(async () => {
    if (!deviceLimitState) return;
    const { userId, profile } = deviceLimitState;
    const reg = await registerOrTouchDeviceSession(userId);
    if (!reg.allowed) {
      setDeviceLimitState({ userId, profile, sessions: reg.sessions, maxDevices: reg.maxDevices });
      return;
    }
    setDeviceLimitState(null);
    setRemoteRevokedNotice(false);
    localStorage.setItem(SESSION_KEY, profile.id);
    skipNextPushRef.current = true;
    setUser(profile);
    void runCloudReconcile(profile);
  }, [deviceLimitState, runCloudReconcile]);

  const cancelDeviceLimit = useCallback(async () => {
    setDeviceLimitState(null);
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut({ scope: 'local' });
    }
  }, []);

  const refreshActiveDevices = useCallback(async (): Promise<UserDeviceSession[]> => {
    const uid = latestUserRef.current?.id;
    if (!uid) return [];
    return fetchUserSessions(uid);
  }, []);

  const revokeDevice = useCallback(
    async (deviceId: string) => {
      const uid = latestUserRef.current?.id;
      if (!uid) return;
      await revokeDeviceSession(uid, deviceId);
      if (deviceId === activeDeviceId) {
        await handleRemoteRevocation();
      }
    },
    [activeDeviceId, handleRemoteRevocation]
  );

  const revokeOtherDevices = useCallback(async () => {
    const uid = latestUserRef.current?.id;
    if (!uid) return;
    await revokeOtherDeviceSessions(uid);
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!user) return;
    const userId = user.id;
    const userEmail = user.email;

    localStorage.removeItem(getUserStorageKey(userId));
    const index = readEmailIndex();
    const normalized = normalizeEmail(userEmail);
    if (index[normalized]) {
      delete index[normalized];
      writeEmailIndex(index);
    }
    localStorage.removeItem(SESSION_KEY);
    setUser(null);

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('delete_own_user');
      if (error) {
        await deleteCloudVault(userId);
      }
      await supabase.auth.signOut();
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        syncStatus,
        signIn,
        createAccount,
        verifySignupOtp,
        resendSignupOtp,
        isPasswordRecovery,
        passwordResetSuccess,
        clearPasswordResetSuccess,
        requestPasswordRecovery,
        verifyRecoveryOtp,
        completePasswordRecovery,
        cancelPasswordRecovery,
        updateUserPreferences,
        syncBaseCurrencyAndConvertDeferred,
        addFinancialAccount,
        updateFinancialAccount,
        deleteFinancialAccount,
        addBudgetCategory,
        updateBudgetCategory,
        deleteBudgetCategory,
        reassignAndDeleteCategory,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addSubscription,
        updateSubscription,
        deleteSubscription,
        applyAutoBilling,
        addLoan,
        updateLoan,
        deleteLoan,
        recordLoanPayment,
        addDeferredPlan,
        convertExpenseToDeferredPlan,
        deleteDeferredPlan,
        restoreFromBackup,
        exportBackup,
        exportUserBackup,
        importUserBackup,
        resetFinancialData,
        signOut,
        deleteAccount,
        activeDeviceId,
        deviceLimitState,
        remoteRevokedNotice,
        clearRemoteRevokedNotice,
        revokeBlockedDeviceAndContinue,
        autoDismissDeviceLimit,
        cancelDeviceLimit,
        refreshActiveDevices,
        revokeDevice,
        revokeOtherDevices,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
