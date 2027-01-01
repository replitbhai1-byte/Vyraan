import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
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

export function formatFirebaseAuthError(err: unknown): {
  code: string;
  message: string;
  isUnauthorizedDomain: boolean;
  hostname: string;
} {
  const rawCode =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const rawMessage = err instanceof Error ? err.message : String(err || 'Authentication failed.');
  const hostname = getCurrentHostname();

  if (rawCode === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
    const activeProjectId = app.options.projectId || 'current project';
    return {
      code: 'auth/unauthorized-domain',
      isUnauthorizedDomain: true,
      hostname,
      message: `This website domain (${hostname || 'current domain'}) is not yet authorized for Google Sign-In in Firebase project "${activeProjectId}". Add "${hostname || 'your-domain'}" in Firebase Console (${activeProjectId}) → Authentication → Settings → Authorized Domains (hostname only, without https:// or paths), then try again. You can also sign in with Email & Password below.`,
    };
  }
  if (rawCode === 'auth/popup-blocked') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.',
    };
  }
  if (rawCode === 'auth/popup-closed-by-user' || rawCode === 'auth/cancelled-popup-request') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Sign-in window was closed before completing login. Please try again.',
    };
  }
  if (rawCode === 'auth/network-request-failed') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Network connection failed while contacting the sign-in service. Check your internet and retry.',
    };
  }
  if (rawCode === 'auth/invalid-credential' || rawCode === 'auth/wrong-password' || rawCode === 'auth/user-not-found') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Incorrect email address or password. Please check your details and try again.',
    };
  }
  if (rawCode === 'auth/email-already-in-use') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'An account with this email already exists. Please sign in instead.',
    };
  }
  if (rawCode === 'auth/weak-password') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Please choose a stronger password (at least 6 characters).',
    };
  }
  if (rawCode === 'auth/invalid-email') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Please enter a valid email address.',
    };
  }
  if (rawCode === 'auth/too-many-requests') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'Too many failed attempts. Please wait a few minutes or reset your password.',
    };
  }
  if (rawCode === 'auth/operation-not-allowed') {
    return {
      code: rawCode,
      isUnauthorizedDomain: false,
      hostname,
      message: 'This sign-in method is not enabled yet in Firebase Console → Authentication → Sign-in method.',
    };
  }

  return {
    code: rawCode || 'auth/unknown',
    isUnauthorizedDomain: false,
    hostname,
    message: rawMessage.replace(/^Firebase:\s*/i, '').trim() || 'Sign-in failed. Please try again.',
  };
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(name: string, email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) }).catch(() => {});
  }
  return cred;
}

export async function sendPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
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
