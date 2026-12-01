import { useEffect, useState } from 'react';

export type LegalDocKey = 'terms' | 'privacy' | 'refund';

export function getLegalDocFromPath(pathname: string): LegalDocKey | null {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/terms') return 'terms';
  if (clean === '/privacy') return 'privacy';
  if (clean === '/refund') return 'refund';
  return null;
}

export function navigateToPath(path: string): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function useLegalRoute(): LegalDocKey | null {
  const [doc, setDoc] = useState<LegalDocKey | null>(() =>
    typeof window !== 'undefined' ? getLegalDocFromPath(window.location.pathname) : null
  );

  useEffect(() => {
    const sync = () => setDoc(getLegalDocFromPath(window.location.pathname));
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return doc;
}
