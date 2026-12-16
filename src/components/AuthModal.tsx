import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FolderInput,
  KeyRound,
  Mail,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import { authService } from '../services/authService';
import type { GuestMigrationSummary } from '../services/syncService';

export type AuthModalView =
  | 'signin'
  | 'signup'
  | 'forgot'
  | 'recovery-reset'
  | 'guest-migration';

interface AuthModalProps {
  open: boolean;
  initialView?: AuthModalView;
  guestMigrationSummary?: GuestMigrationSummary | null;
  onClose: () => void;
  onMigrateGuestData?: () => Promise<void>;
  onSkipGuestMigration?: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialView = 'signin',
  guestMigrationSummary,
  onClose,
  onMigrateGuestData,
  onSkipGuestMigration,
}) => {
  const [view, setView] = useState<AuthModalView>(initialView);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState<string | null>(null);

  const supabaseAvailable = authService.isAvailable();

  useEffect(() => {
    if (open) {
      setView(initialView);
      setError(null);
      setNotice(null);
    }
  }, [open, initialView]);

  if (!open) return null;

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
      onClose();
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
          'Account created. Check your inbox and click the confirmation link before signing in.',
        );
      } else {
        setPassword('');
        setConfirmPassword('');
        onClose();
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
        setError(res.error ?? 'Could not send reset email.');
        return;
      }
      setNotice('Password reset instructions have been sent if that email is registered.');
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
      setNotice('Account password updated. Note: your separate E2EE Vault passphrase remains unchanged.');
      setTimeout(() => onClose(), 1200);
    } finally {
      setBusy(false);
    }
  };

  const handleMigrateClick = async () => {
    if (!onMigrateGuestData) return;
    setError(null);
    setBusy(true);
    try {
      await onMigrateGuestData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Migration failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSkipMigration = async () => {
    if (!onSkipGuestMigration) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await onSkipGuestMigration();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                silo-book
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Your world. Your words.
            </p>
          </div>
          {view !== 'guest-migration' && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close authentication modal"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Consented Guest-to-Account Migration Prompt */}
        {view === 'guest-migration' && guestMigrationSummary ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/40 p-3.5 text-xs text-slate-700 dark:text-slate-200">
              <FolderInput className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Sync existing local notes to your account?
                </div>
                <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                  You have{' '}
                  <strong className="tabular-nums">
                    {guestMigrationSummary.guestDocCount} document(s)
                  </strong>{' '}
                  {guestMigrationSummary.guestFolderCount > 0 && (
                    <>
                      and{' '}
                      <strong className="tabular-nums">
                        {guestMigrationSummary.guestFolderCount} folder(s)
                      </strong>{' '}
                    </>
                  )}
                  written in Guest Mode on this device. Nothing will be uploaded without your consent.
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Before leaving your device, all migrated documents are encrypted locally with AES-256-GCM
              using your personal Encryption Passphrase.
            </p>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleMigrateClick()}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Preparing Encryption...' : 'Encrypt & Sync Local Notes'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSkipMigration()}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Keep Local Only (Do Not Upload)
              </button>
            </div>
          </div>
        ) : view === 'recovery-reset' ? (
          <form onSubmit={(e) => void handleRecoveryReset(e)} className="mt-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Set New Account Password</span>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                New Password (min. 8 characters)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoFocus
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
            {notice && <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Updating...' : 'Update Account Password'}
            </button>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            {!supabaseAvailable && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/75 dark:bg-amber-950/35 p-3 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Cloud sync is not configured in this environment yet (missing{' '}
                  <code>VITE_SUPABASE_URL</code> / <code>VITE_SUPABASE_ANON_KEY</code>). You can use
                  all editor, vault, and export features immediately in Guest Mode.
                </span>
              </div>
            )}

            {/* Google OAuth */}
            <button
              type="button"
              disabled={busy || !supabaseAvailable}
              onClick={() => void handleGoogle()}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/80 disabled:opacity-45 transition-colors cursor-pointer"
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

            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>or with email</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            {/* Mode Switch */}
            <div className="flex gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => {
                  setView('signin');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                  view === 'signin'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('signup');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                  view === 'signup'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('forgot');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                  view === 'forgot'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Reset
              </button>
            </div>

            {view === 'signin' && (
              <form onSubmit={(e) => void handleSignIn(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    disabled={!supabaseAvailable}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={!supabaseAvailable}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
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
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Resend verification email
                  </button>
                )}

                <button
                  type="submit"
                  disabled={busy || !supabaseAvailable}
                  className="w-full rounded-lg bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
                >
                  {busy ? 'Signing In...' : 'Sign In & Sync'}
                </button>
              </form>
            )}

            {view === 'signup' && (
              <form onSubmit={(e) => void handleSignUp(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    disabled={!supabaseAvailable}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Account Password (min. 8 chars)
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={!supabaseAvailable}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    disabled={!supabaseAvailable}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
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
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Resend verification email
                  </button>
                )}

                <button
                  type="submit"
                  disabled={busy || !supabaseAvailable}
                  className="w-full rounded-lg bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
                >
                  {busy ? 'Creating Account...' : 'Create Encrypted Sync Account'}
                </button>
              </form>
            )}

            {view === 'forgot' && (
              <form onSubmit={(e) => void handleForgot(e)} className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Enter your email to receive a password reset link. Note: resetting your login password
                  does not reset your end-to-end Encryption Passphrase (use your Recovery Key for that).
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    disabled={!supabaseAvailable}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                  />
                </div>
                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                {notice && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>
                )}
                <button
                  type="submit"
                  disabled={busy || !supabaseAvailable}
                  className="w-full rounded-lg bg-slate-900 dark:bg-slate-100 py-2.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-45 cursor-pointer"
                >
                  {busy ? 'Sending...' : 'Send Reset Link'}
                </button>
              </form>
            )}

            {/* Always allow continuing locally */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                <span>Continue Without Account (Guest Mode)</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
