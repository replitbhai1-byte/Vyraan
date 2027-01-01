import { ArrowLeft, Check, Copy, Loader2, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { formatFirebaseAuthError, logOut, signInWithGoogle } from '../../lib/firebase';
import { api, type UserDTO } from '../../services/api';
import { BrandSettings } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';
import { LUXURY_EASE } from '../ui/LuxuryMotion';

export function AdminLoginGate({
  brand,
  currentUser,
  onAdminVerified,
  onCustomerRedirect,
  onBackToStore,
  onNotify,
}: {
  brand: BrandSettings;
  currentUser: UserDTO | null;
  onAdminVerified: (user: UserDTO) => void;
  onCustomerRedirect: () => void;
  onBackToStore: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedHost, setBlockedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  const handleGoogleAdminSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setBlockedHost(null);
    try {
      await signInWithGoogle();
      const sess = await api.createServerSession();
      if (sess.redirectTo !== '/admin' || sess.user.role !== 'super_admin') {
        setErrorMsg(
          `Signed in as ${sess.user.email} (customer role). Redirecting to the Customer Portal...`
        );
        onNotify('Access denied: This account does not have Super Admin privileges.', 'error');
        onCustomerRedirect();
        return;
      }
      const adminCheck = await api.adminSession();
      if (!adminCheck.authorized || adminCheck.role !== 'super_admin') {
        onNotify('Access denied: This account does not have Super Admin privileges.', 'error');
        onCustomerRedirect();
        return;
      }
      onAdminVerified(sess.user);
      onNotify(`Verified Super Admin session for ${sess.user.email}.`);
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
      if (formatted.isUnauthorizedDomain && formatted.hostname) {
        setBlockedHost(formatted.hostname);
      }
      onNotify(formatted.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F8FC] px-4 py-10 flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: LUXURY_EASE }}
        className="w-full max-w-4xl grid grid-cols-1 overflow-hidden rounded-3xl border border-[#E6ECF5] bg-white shadow-xl lg:grid-cols-12"
      >
        {/* Left Security Column */}
        <div className="bg-[#0B1221] p-8 sm:p-10 text-white lg:col-span-5 flex flex-col justify-between">
          <div>
            <button type="button" onClick={onBackToStore} className="text-left focus:outline-none">
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} inverted />
            </button>
            <span className="mt-8 inline-flex items-center gap-1.5 rounded-full bg-[#2563FF]/25 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7DD3FC]">
              <ShieldCheck className="h-3.5 w-3.5" /> Private Owner Console
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold leading-tight">
              Owner Access Only
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              Dedicated control plane completely separated from the customer storefront.
              No public registration or self-promotion is allowed.
            </p>
          </div>

          <div className="mt-8 rounded-2xl border border-white/15 bg-white/5 p-4 text-[11px] leading-relaxed text-slate-300">
            <p className="font-bold text-amber-300">Backend Verification Active</p>
            <p className="mt-1">
              Every protected API verifies a Google-authenticated Firebase ID token, checks email
              verification, and validates owner privileges directly in PostgreSQL on the server.
            </p>
          </div>
        </div>

        {/* Right Sign-In Column */}
        <div className="p-6 sm:p-10 lg:col-span-7 flex flex-col justify-center">
          {(errorMsg || (currentUser && currentUser.role !== 'super_admin')) && (
            <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 animate-shake">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <div className="space-y-2 min-w-0 flex-1">
                <p className="font-bold">
                  {blockedHost ? 'Domain Not Authorized for Google Sign-In' : 'Access Denied for Current Account'}
                </p>
                <p className="leading-relaxed">
                  {errorMsg ||
                    `You are currently signed in as ${currentUser?.email} (customer role). Customer accounts cannot access the Admin Console.`}
                </p>
                {blockedHost && (
                  <div className="mt-2 rounded-xl border border-rose-200 bg-white p-3 text-[11px] text-slate-700 space-y-2">
                    <p className="font-semibold text-slate-900">
                      Add this exact hostname in Firebase Console → Authentication → Settings → Authorized domains:
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-900">
                        {blockedHost}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(blockedHost).catch(() => {});
                          setCopiedHost(true);
                          setTimeout(() => setCopiedHost(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-700"
                      >
                        {copiedHost ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedHost ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Paste the hostname only — do not include <code>https://</code> or trailing paths.
                    </p>
                  </div>
                )}
                {currentUser && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.logoutServerSession().catch(() => {});
                      await logOut();
                      setErrorMsg(null);
                      setBlockedHost(null);
                      onNotify('Signed out. You can now sign in with an Admin Google account.', 'info');
                    }}
                    className="font-semibold text-rose-700 underline hover:text-rose-900"
                  >
                    Sign out and switch account
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-[#2563FF] text-xs font-bold uppercase tracking-wider">
            <Lock className="h-4 w-4" /> Google OAuth + Server RBAC
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold text-[#101828]">
            Sign in to Super Admin
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
            Authenticate with your authorized Google Admin account. Your role is verified directly
            against PostgreSQL before unlocking any management controls.
          </p>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleAdminSignIn}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#2563FF] text-sm font-bold text-white shadow-lg shadow-[#2563FF]/25 hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Verifying Admin Role...
              </>
            ) : (
              'Continue with Google (Admin)'
            )}
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="mt-6 inline-flex items-center gap-1.5 self-start text-xs font-semibold text-[#667085] hover:text-[#101828]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Customer Storefront
          </button>
        </div>
      </motion.div>
    </div>
  );
}
