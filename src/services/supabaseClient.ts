import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function resolveSupabaseEnv(env: {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
}): { url: string; anonKey: string } {
  const url = (env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
  return { url, anonKey };
}

const { url: rawUrl, anonKey: rawAnonKey } = resolveSupabaseEnv(import.meta.env);
export const supabaseConfig = { url: rawUrl, anonKey: rawAnonKey };

export function isValidSupabaseUrl(url: string): boolean {
  if (!url || url === 'MY_SUPABASE_URL') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function isSupabaseConfigured(url = rawUrl, anonKey = rawAnonKey): boolean {
  return (
    isValidSupabaseUrl(url) &&
    anonKey.length > 20 &&
    anonKey !== 'MY_SUPABASE_ANON_KEY'
  );
}

export const supabaseClient: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
