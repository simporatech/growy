export type NavTab =
  | 'overview'
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'subscriptions'
  | 'deferred'
  | 'loans'
  | 'intelligence'
  | 'settings'
  | 'admin';

export const TAB_PATHS: Record<NavTab, string> = {
  overview: '/overview',
  accounts: '/accounts',
  transactions: '/transactions',
  budgets: '/budgets',
  subscriptions: '/recurring',
  deferred: '/deferred',
  loans: '/loans',
  intelligence: '/intelligence',
  settings: '/settings',
  admin: '/admin',
};

const PATH_TO_TAB: Record<string, NavTab> = {
  '/': 'overview',
  '/overview': 'overview',
  '/accounts': 'accounts',
  '/transactions': 'transactions',
  '/budgets': 'budgets',
  '/recurring': 'subscriptions',
  '/subscriptions': 'subscriptions',
  '/deferred': 'deferred',
  '/loans': 'loans',
  '/intelligence': 'intelligence',
  '/settings': 'settings',
  '/admin': 'admin',
};

export function resolveTabFromPath(pathname: string): { tab: NavTab; isKnown: boolean } {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const tab = PATH_TO_TAB[clean];
  if (tab) {
    return { tab, isKnown: true };
  }
  return { tab: 'overview', isKnown: false };
}

