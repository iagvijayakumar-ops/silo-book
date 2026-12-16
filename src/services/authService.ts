import type { AuthChangeEvent, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabaseClient, supabaseConfig } from './supabaseClient';

export interface AuthResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  needsEmailConfirmation?: boolean;
}

export interface AuthAccountSummary {
  userId: string;
  email: string | null;
  provider: string;
  emailConfirmed: boolean;
}

export function toAccountSummary(user: User | null | undefined): AuthAccountSummary | null {
  if (!user) return null;
  const provider =
    (user.app_metadata?.provider as string | undefined) ||
    user.identities?.[0]?.provider ||
    'email';
  return {
    userId: user.id,
    email: user.email ?? null,
    provider,
    emailConfirmed: Boolean(user.email_confirmed_at || user.confirmed_at),
  };
}

export function formatAuthError(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Authentication request failed';

  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Verify your email address before signing in. Check your inbox or resend verification.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Sign in or continue with Google instead.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'Google sign-in is not enabled in Supabase yet. Enable Google under Authentication → Providers in your Supabase Dashboard, or sign in with email.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Offline or unable to reach authentication server. You can keep writing locally.';
  }
  return raw;
}

export class AuthService {
  constructor(private readonly client: SupabaseClient | null = supabaseClient) {}

  isAvailable(): boolean {
    return this.client !== null && isSupabaseConfigured();
  }

  private getClient(): SupabaseClient {
    if (!this.client) {
      throw new Error(
        'Cloud sync is not available right now. You can continue writing locally on this device.',
      );
    }
    return this.client;
  }

  private getRedirectUrl(): string {
    if (typeof window === 'undefined') return 'http://localhost:3000/';
    return `${window.location.origin}/`;
  }

  async restoreSession(): Promise<AuthResult<Session | null>> {
    if (!this.client) {
      return { ok: true, data: null };
    }
    try {
      const { data, error } = await this.client.auth.getSession();
      if (error) {
        return { ok: false, error: formatAuthError(error), data: null };
      }
      return { ok: true, data: data.session };
    } catch (err) {
      return { ok: false, error: formatAuthError(err), data: null };
    }
  }

  async signInWithGoogle(): Promise<AuthResult> {
    try {
      const client = this.getClient();

      // Preflight provider status on live Supabase client so we stay inside the app
      // with a clear message instead of redirecting to a raw 400 JSON error page.
      if (
        this.client === supabaseClient &&
        isSupabaseConfigured() &&
        typeof fetch === 'function'
      ) {
        try {
          const settingsUrl = `${supabaseConfig.url.replace(/\/+$/, '')}/auth/v1/settings`;
          const res = await fetch(settingsUrl, {
            headers: { apikey: supabaseConfig.anonKey },
          });
          if (res.ok) {
            const settings = (await res.json()) as { external?: { google?: boolean } };
            if (settings?.external?.google === false) {
              return {
                ok: false,
                error:
                  'Google sign-in is not enabled in Supabase yet. Enable Google under Authentication → Providers in your Supabase Dashboard, or sign in with email.',
              };
            }
          }
        } catch {
          // Ignore preflight network errors and let standard OAuth handle it
        }
      }

      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: this.getRedirectUrl(),
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  }

  async signUpWithEmail(email: string, password: string): Promise<AuthResult<Session | null>> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Enter a valid email address.' };
    }
    if (password.length < 8) {
      return { ok: false, error: 'Password must be at least 8 characters.' };
    }

    try {
      const client = this.getClient();
      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: this.getRedirectUrl(),
        },
      });
      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }
      const needsEmailConfirmation = !data.session;
      return {
        ok: true,
        data: data.session ?? null,
        needsEmailConfirmation,
      };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  }

  async signInWithEmail(email: string, password: string): Promise<AuthResult<Session | null>> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Enter both email and password.' };
    }

    try {
      const client = this.getClient();
      const { data, error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }
      return { ok: true, data: data.session };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  }

  async resendVerificationEmail(email: string): Promise<AuthResult> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { ok: false, error: 'Enter your email address first.' };
    }
    try {
      const client = this.getClient();
      const { error } = await client.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo: this.getRedirectUrl(),
        },
      });
      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  }

  async sendPasswordReset(email: string): Promise<AuthResult> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Enter a valid email address.' };
    }
    try {
      const client = this.getClient();
      const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: this.getRedirectUrl(),
      });
      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  }

  async updatePassword(newPassword: string): Promise<AuthResult> {
    if (newPassword.length < 8) {
      return { ok: false, error: 'New password must be at least 8 characters.' };
    }
    try {
      const client = this.getClient();
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  }

  async signOut(): Promise<AuthResult> {
    if (!this.client) return { ok: true };
    try {
      const { error } = await this.client.auth.signOut();
      if (error) {
        return { ok: false, error: formatAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  }

  onAuthStateChange(
    callback: (event: AuthChangeEvent, session: Session | null) => void,
  ): () => void {
    if (!this.client) return () => {};
    const { data } = this.client.auth.onAuthStateChange(callback);
    return () => {
      data.subscription.unsubscribe();
    };
  }
}

export const authService = new AuthService();
