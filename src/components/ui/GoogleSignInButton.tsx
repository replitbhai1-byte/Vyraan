import { Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { LUXURY_EASE } from './LuxuryMotion';

export function GoogleMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  label = 'Continue with Google',
  loadingLabel = 'Connecting to Google...',
  loading = false,
  disabled = false,
  onClick,
  variant = 'light',
  className = '',
}: {
  label?: string;
  loadingLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  variant?: 'light' | 'dark';
  className?: string;
}) {
  const isDark = variant === 'dark';
  return (
    <motion.button
      type="button"
      whileHover={loading || disabled ? undefined : { y: -1 }}
      whileTap={loading || disabled ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.2, ease: LUXURY_EASE }}
      disabled={loading || disabled}
      onClick={onClick}
      className={`btn-luxury-sweep inline-flex h-12 w-full items-center justify-center gap-3 rounded-full px-6 text-sm font-semibold tracking-[0.01em] transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-65 ${
        isDark
          ? 'border border-[#101828] bg-[#101828] text-white shadow-[0_12px_28px_-14px_rgba(16,24,40,0.65)] hover:bg-[#1E293B]'
          : 'border border-[#D0D5DD] bg-white text-[#101828] shadow-[0_10px_28px_-16px_rgba(16,24,40,0.35)] hover:border-[#101828] hover:shadow-[0_14px_32px_-16px_rgba(16,24,40,0.42)]'
      } ${className}`}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        <>
          <span
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
              isDark ? 'bg-white' : ''
            }`}
          >
            <GoogleMark className="h-4.5 w-4.5" />
          </span>
          <span>{label}</span>
        </>
      )}
    </motion.button>
  );
}
