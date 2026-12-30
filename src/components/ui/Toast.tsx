import { Check, Info, X } from 'lucide-react';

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
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[80] flex max-w-sm items-center gap-3 rounded-2xl border border-white/10 bg-[#101828]/92 px-4 py-3.5 text-sm text-[#F5F8FC] shadow-2xl backdrop-blur-xl animate-modal-pop"
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
          toast.tone === 'error'
            ? 'bg-[#B42318]/25 text-[#FCA5A5]'
            : 'bg-[#2563FF]/22 text-[#60A5FA]'
        }`}
      >
        {toast.tone === 'error' ? (
          <X className="h-3.5 w-3.5" />
        ) : toast.tone === 'info' ? (
          <Info className="h-3.5 w-3.5" />
        ) : (
          <Check className="h-3.5 w-3.5" />
        )}
      </span>
      <span className="flex-1 text-[13px] leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-[#F5F8FC]/55 transition-colors hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
