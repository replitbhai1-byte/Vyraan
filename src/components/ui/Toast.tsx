import { AnimatePresence, motion } from 'motion/react';
import { Check, Info, X } from 'lucide-react';
import { LUXURY_EASE } from './LuxuryMotion';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info' | 'error';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.24, ease: LUXURY_EASE }}
          className="fixed bottom-20 right-4 z-[80] max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#101828]/94 text-sm text-[#F5F8FC] shadow-2xl backdrop-blur-xl sm:bottom-5 sm:right-5"
        >
          <div className="flex items-center gap-3 px-4 py-3.5">
            <motion.span
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                toast.tone === 'error'
                  ? 'bg-[#B42318]/30 text-[#FCA5A5]'
                  : 'bg-[#2563FF]/25 text-[#60A5FA]'
              }`}
            >
              {toast.tone === 'error' ? (
                <X className="h-3.5 w-3.5" />
              ) : toast.tone === 'info' ? (
                <Info className="h-3.5 w-3.5" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
            </motion.span>
            <span className="flex-1 text-[13px] leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="text-[#F5F8FC]/55 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div
            aria-hidden="true"
            className={`h-[2px] w-full animate-toast-progress ${
              toast.tone === 'error' ? 'bg-[#F87171]' : 'bg-[#60A5FA]'
            }`}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
