import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { LUXURY_EASE } from './LuxuryMotion';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h3 id="confirm-modal-title" className="text-lg font-semibold text-[#101828] dark:text-zinc-100">
                {title}
              </h3>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-[#667085] dark:text-zinc-400 hover:bg-[#EEF3FA] dark:hover:bg-zinc-800 hover:text-[#101828] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[#667085] dark:text-zinc-400">{message}</p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-[#E6ECF5] dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-2 text-sm font-medium text-[#101828] dark:text-zinc-100 hover:bg-[#EEF3FA] dark:hover:bg-zinc-700 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`btn-luxury-sweep rounded-xl px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 ${
                  destructive
                    ? 'bg-[#B42318] hover:bg-[#912018]'
                    : 'bg-[#101828] dark:bg-[#2563FF] dark:text-white hover:bg-[#1E293B]'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
