import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

const envConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
};

const hasCompleteEnvConfig = Boolean(
  envConfig.apiKey && envConfig.authDomain && envConfig.projectId && envConfig.appId
);

const firebaseConfig = hasCompleteEnvConfig
  ? {
      apiKey: envConfig.apiKey,
      authDomain: envConfig.authDomain,
      projectId: envConfig.projectId,
      ...(envConfig.storageBucket ? { storageBucket: envConfig.storageBucket } : {}),
      ...(envConfig.messagingSenderId ? { messagingSenderId: envConfig.messagingSenderId } : {}),
      appId: envConfig.appId,
    }
  : defaultFirebaseConfig;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Keep sessions persisted across refreshes in browser storage when allowed
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback gracefully if storage is restricted by iframe/browser policy
});

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export function getCurrentHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || '';
}

export function getActiveFirebaseProjectId(): string {
  return app.options.projectId || '';
}

export function formatFirebaseAuthError(err: unknown): {
  code: string;
  message: string;
  isUnauthorizedDomain: boolean;
  hostname: string;
} {
  const rawCode =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const rawMessage = err instanceof Error ? err.message : String(err || 'Google Sign-In failed.');
  const hostname = getCurrentHostname();

  if (rawCode === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
    const activeProjectId = app.options.projectId || 'current project';
    return {
      code: 'auth/unauthorized-domain',
      isUnauthorizedDomain: true,
      hostname,
      message: `This website domain (${hostname || 'current domain'}) is not yet authorized for Google Sign-In in Firebase project "${activeProjectId}". Add "${hostname || 'vyraan.shop'}" in Firebase Console (${activeProjectId}) → Authentication → Settings → Authorized Domains (hostname only, without https:// or paths), then try again.`,
    };
  }
  if (rawCode === 'auth/popup-blocked') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Sign-in popup was blocked by your browser. Redirecting to Google Sign-In or allow popups and try again.',
    };
  }
  if (
    rawCode === 'auth/popup-closed-by-user' ||
    rawCode === 'auth/cancelled-popup-request' ||
    rawCode === 'auth/redirect-cancelled-by-user'
  ) {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Google Sign-In was cancelled before completion. Click Continue with Google to try again.',
    };
  }
  if (rawCode === 'auth/network-request-failed') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Network connection failed while contacting Google Sign-In. Check your internet and retry.',
    };
  }
  if (rawCode === 'auth/account-exists-with-different-credential') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'This email is already linked to a VYRAAN account. Please continue with Google using that email address.',
    };
  }
  if (rawCode === 'auth/too-many-requests') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Too many sign-in attempts. Please wait a moment and try Continue with Google again.',
    };
  }
  if (rawCode === 'auth/operation-not-allowed') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Google Sign-In is not enabled yet in Firebase Console → Authentication → Sign-in method.',
    };
  }

  return {
    code: rawCode || 'auth/unknown',
    isUnauthorizedDomain: false,
    hostname,
    message: rawMessage.replace(/^Firebase:\s*/i, '').trim() || 'Google Sign-In failed. Please try again.',
  };
}

let redirectPromise: Promise<{ credential: UserCredential | null; error: unknown | null }> | null = null;

export function completeGoogleRedirectIfPresent(): Promise<{
  credential: UserCredential | null;
  error: unknown | null;
}> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ credential: null, error: null });
  }
  if (!redirectPromise) {
    redirectPromise = getRedirectResult(auth)
      .then((credential) => ({ credential, error: null }))
      .catch((error) => ({ credential: null, error }));
  }
  return redirectPromise;
}

export async function signInWithGoogle(): Promise<{ redirected: boolean }> {
  try {
    await signInWithPopup(auth, googleAuthProvider);
    return { redirected: false };
  } catch (err) {
    const rawCode =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    // Automatically fall back to redirect when popups are blocked or unsupported (e.g. mobile/in-app browsers)
    if (
      rawCode === 'auth/popup-blocked' ||
      rawCode === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleAuthProvider);
      return { redirected: true };
    }
    throw err;
  }
}

export const logOut = () => signOut(auth);

export async function getOptionalIdToken(): Promise<string | null> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { cache: 'no-store', ...init, headers, credentials: 'same-origin' });
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getOptionalIdToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { cache: 'no-store', ...init, headers, credentials: 'same-origin' });
}
