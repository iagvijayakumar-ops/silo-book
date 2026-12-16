import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  Shield,
  Sun,
  WifiOff,
} from 'lucide-react';
import { AppLink, navigate } from '../router/navigation';
import { authService } from '../services/authService';
import { useAuthSyncStore, useWorkspaceStore } from '../state/useStores';

type AuthPageMode = 'signin' | 'signup' | 'forgot' | 'recovery-reset';

interface AuthPageProps {
  initialMode: 'signin' | 'signup';
  forceRecovery?: boolean;
}

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode, forceRecovery = false }) => {
  const { account, setAccount, setCloudKeyMissingOnServer } = useAuthSyncStore();
  const { darkMode, toggleDarkMode } = useWorkspaceStore();

  const [mode, setMode] = useState<AuthPageMode>(forceRecovery ? 'recovery-reset' : initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState<string | null>(null);

  const supabaseAvailable = authService.isAvailable();

  useEffect(() => {
    if (forceRecovery) {
      setMode('recovery-reset');
    } else {
      setMode(initialMode);
    }
    setError(null);
    setNotice(null);
  }, [initialMode, forceRecovery]);

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await authService.signInWithGoogle();
      if (!res.ok) {
        setError(res.error ?? 'Google sign-in failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setPendingConfirmEmail(null);
    setBusy(true);
    try {
      const res = await authService.signInWithEmail(email, password);
      if (!res.ok) {
        setError(res.error ?? 'Sign-in failed.');
        if (res.error?.toLowerCase().includes('verify your email')) {
          setPendingConfirmEmail(email.trim().toLowerCase());
        }
        return;
      }
      setPassword('');
      navigate('/editor');
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await authService.signUpWithEmail(email, password);
      if (!res.ok) {
        setError(res.error ?? 'Sign-up failed.');
        return;
      }
      if (res.needsEmailConfirmation) {
        setPendingConfirmEmail(email.trim().toLowerCase());
        setNotice(
          'Account created. Check your inbox and confirm your email address before signing in.',
        );
      } else {
        setPassword('');
        setConfirmPassword('');
        navigate('/editor');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmEmail) return;
    setError(null);
    setBusy(true);
    try {
      const res = await authService.resendVerificationEmail(pendingConfirmEmail);
      if (!res.ok) {
        setError(res.error ?? 'Could not resend verification email.');
      } else {
        setNotice(`Verification link re-sent to ${pendingConfirmEmail}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await authService.sendPasswordReset(email);
      if (!res.ok) {
        setError(res.error ?? 'Could not send password reset email.');
        return;
      }
      setNotice('Password reset link sent if that email is registered.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoveryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await authService.updatePassword(password);
      if (!res.ok) {
        setError(res.error ?? 'Could not update password.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setNotice('Password updated. Opening your workspace...');
      setTimeout(() => navigate('/editor'), 900);
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await authService.signOut();
      setAccount(null);
      setCloudKeyMissingOnServer(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#0A0A0A] text-neutral-950 dark:text-neutral-100">
      {/* Top Bar */}
      <header className="h-16 border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-neutral-950/95">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <AppLink
              to="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>silo-book</span>
            </AppLink>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="border border-neutral-300 dark:border-neutral-700 p-2 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <AppLink
              to="/editor"
              className="inline-flex items-center gap-1.5 border border-neutral-900 dark:border-neutral-200 bg-neutral-950 dark:bg-white px-3.5 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 whitespace-nowrap"
            >
              <span>Use Offline</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </AppLink>
          </div>
        </div>
      </header>

      {/* Centered Swiss Split Auth Architecture */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 border border-neutral-900 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          {/* Left Architectural Context Column */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 p-6 sm:p-8 flex flex-col justify-between gap-8">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-indigo-700 dark:text-indigo-400">
                Optional Multi-Device Sync
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                {mode === 'signup'
                  ? 'Create an encrypted sync account.'
                  : mode === 'forgot'
                    ? 'Recover account access.'
                    : mode === 'recovery-reset'
                      ? 'Set a new login password.'
                      : 'Sign in to sync across devices.'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                Your documents are always saved locally in IndexedDB first and encrypted with
                AES-256-GCM before leaving your device.
              </p>

              <dl className="mt-6 space-y-3 border-t border-neutral-200 dark:border-neutral-800 pt-5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-neutral-500 dark:text-neutral-400">Offline mode</dt>
                  <dd className="font-medium text-right text-neutral-900 dark:text-neutral-100">
                    Works with zero account
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-neutral-500 dark:text-neutral-400">Server visibility</dt>
                  <dd className="font-medium text-right text-neutral-900 dark:text-neutral-100">
                    Ciphertext &amp; IV only
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-neutral-500 dark:text-neutral-400">Key custody</dt>
                  <dd className="font-medium text-right text-neutral-900 dark:text-neutral-100">
                    Passphrase + 24-word key
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5">
              <AppLink
                to="/editor"
                className="w-full inline-flex items-center justify-between border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:border-neutral-900 dark:hover:border-neutral-400 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <WifiOff className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                  <span>Skip &amp; Launch Offline Editor</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </AppLink>
            </div>
          </div>

          {/* Right Form Column */}
          <div className="lg:col-span-7 p-6 sm:p-8">
            {account && mode !== 'recovery-reset' ? (
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-400">
                  <Shield className="w-4 h-4" />
                  <span>Active Session</span>
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
                    Signed in as {account.email ?? 'User'}
                  </h2>
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                    Provider: {account.provider} · Encrypted multi-device sync is ready in your
                    workspace.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <AppLink
                    to="/editor"
                    className="inline-flex items-center gap-2 bg-indigo-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800 transition-colors"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </AppLink>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-4 py-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : mode === 'recovery-reset' ? (
              <form onSubmit={(e) => void handleRecoveryReset(e)} className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
                  <KeyRound className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  <span>Update Account Password</span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    New Password (minimum 8 characters)
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoFocus
                    className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                {notice && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-indigo-700 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            ) : (
              <div className="space-y-5">
                {!supabaseAvailable && (
                  <div className="flex items-start gap-2.5 border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 p-3 text-xs text-amber-900 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Supabase cloud environment variables (<code>NEXT_PUBLIC_SUPABASE_URL</code> /{' '}
                      <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>) are not configured yet. Offline
                      local writing in{' '}
                      <AppLink to="/editor" className="font-semibold underline">
                        /editor
                      </AppLink>{' '}
                      works immediately.
                    </span>
                  </div>
                )}

                {/* Route-Synced Tab Switch */}
                <div className="grid grid-cols-3 border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 p-0.5 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                      setNotice(null);
                      navigate('/login', { replace: true });
                    }}
                    className={`py-2 text-center transition-colors cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                      setNotice(null);
                      navigate('/signup', { replace: true });
                    }}
                    className={`py-2 text-center transition-colors cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    Sign Up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`py-2 text-center transition-colors cursor-pointer ${
                      mode === 'forgot'
                        ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    Reset
                  </button>
                </div>

                {/* Google OAuth */}
                <button
                  type="button"
                  disabled={busy || !supabaseAvailable}
                  onClick={() => void handleGoogle()}
                  className="w-full inline-flex items-center justify-center gap-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                  <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                  <span>or email</span>
                  <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                </div>

                {mode === 'signin' && (
                  <form onSubmit={(e) => void handleSignIn(e)} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="auth-email-signin"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Email Address
                      </label>
                      <input
                        id="auth-email-signin"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        disabled={!supabaseAvailable}
                        className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-password-signin"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Password
                      </label>
                      <input
                        id="auth-password-signin"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={!supabaseAvailable}
                        className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none disabled:opacity-50"
                      />
                    </div>

                    {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                    {notice && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>
                    )}

                    {pendingConfirmEmail && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResendConfirmation()}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Resend verification email</span>
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={busy || !supabaseAvailable}
                      className="w-full bg-indigo-700 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-45 transition-colors cursor-pointer"
                    >
                      {busy ? 'Signing In...' : 'Sign In & Open Workspace'}
                    </button>
                  </form>
                )}

                {mode === 'signup' && (
                  <form onSubmit={(e) => void handleSignUp(e)} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="auth-email-signup"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Email Address
                      </label>
                      <input
                        id="auth-email-signup"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        disabled={!supabaseAvailable}
                        className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-password-signup"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Account Password (minimum 8 characters)
                      </label>
                      <input
                        id="auth-password-signup"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={!supabaseAvailable}
                        className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-password-confirm"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Confirm Password
                      </label>
                      <input
                        id="auth-password-confirm"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        disabled={!supabaseAvailable}
                        className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none disabled:opacity-50"
                      />
                    </div>

                    {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                    {notice && (
                      <div className="flex items-start gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{notice}</span>
                      </div>
                    )}

                    {pendingConfirmEmail && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResendConfirmation()}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Resend verification email</span>
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={busy || !supabaseAvailable}
                      className="w-full bg-indigo-700 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-45 transition-colors cursor-pointer"
                    >
                      {busy ? 'Creating Account...' : 'Create Encrypted Sync Account'}
                    </button>
                  </form>
                )}

                {mode === 'forgot' && (
                  <form onSubmit={(e) => void handleForgot(e)} className="space-y-3.5">
                    <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                      Enter your email for a login reset link. Your separate AES-256-GCM Encryption
                      Passphrase is never stored on the server and is restored via your 24-word
                      Recovery Key.
                    </p>
                    <div>
                      <label
                        htmlFor="auth-email-forgot"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Email Address
                      </label>
                      <input
                        id="auth-email-forgot"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        disabled={!supabaseAvailable}
                        className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                    {notice && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>
                    )}
                    <button
                      type="submit"
                      disabled={busy || !supabaseAvailable}
                      className="w-full bg-neutral-950 dark:bg-white py-2.5 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-45 cursor-pointer"
                    >
                      {busy ? 'Sending...' : 'Send Reset Link'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
