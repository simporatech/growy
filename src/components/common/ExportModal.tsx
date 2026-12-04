import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, FileSpreadsheet, FileText, X } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export interface ExportOption {
  id: string;
  label: string;
  description?: string;
  icon: 'spreadsheet' | 'pdf' | 'json';
  onSelect: () => void;
}

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  options: ExportOption[];
}

export function ExportModal({
  isOpen,
  onClose,
  title,
  subtitle,
  options,
}: ExportModalProps) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title ?? t('accounts.export')}
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-sm rounded-3xl p-6 space-y-4 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
                  <Download className="h-5 w-5 text-dynamic-accent" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-white truncate">
                    {title ?? t('accounts.export')}
                  </h2>
                  {subtitle && (
                    <p className="text-xs text-[#B8B8BE] truncate">{subtitle}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    opt.onSelect();
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3 text-left hover:border-dynamic-accent/45 hover:bg-dynamic-accent-subtle active:scale-[0.98] transition-all"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-dynamic-accent-soft text-dynamic-accent">
                    {opt.icon === 'spreadsheet' ? (
                      <FileSpreadsheet className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">
                      {opt.label}
                    </span>
                    {opt.description && (
                      <span className="block text-xs text-[#B8B8BE]">
                        {opt.description}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
