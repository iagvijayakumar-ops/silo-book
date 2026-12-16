import { describe, expect, it } from 'vitest';
import {
  transliterateKanglishText,
  transliterateKanglishWord,
} from '../src/editor/transliteration/kanglishToKannada';
import { normalizeAppPath } from '../src/router/navigation';
import { isSupabaseConfigured, resolveSupabaseEnv } from '../src/services/supabaseClient';

describe('Offline Kanglish-to-Kannada transliteration', () => {
  it('converts common Kanglish words to Kannada Unicode cleanly', () => {
    expect(transliterateKanglishWord('namaskara')).toBe('ನಮಸ್ಕಾರ');
    expect(transliterateKanglishWord('bengaluru')).toBe('ಬೆಂಗಳೂರು');
    expect(transliterateKanglishWord('kannada')).toBe('ಕನ್ನಡ');
    expect(transliterateKanglishWord('dhanyavada')).toBe('ಧನ್ಯವಾದ');
  });

  it('transliterates arbitrary phonetic syllables deterministically', () => {
    expect(transliterateKanglishWord('bharata')).toBe('ಭಾರತ');
    expect(transliterateKanglishWord('kamala')).toBe('ಕಮಲ');
    expect(transliterateKanglishWord('nagara')).toBe('ನಗರ');
    expect(transliterateKanglishWord('pustaka')).toBe('ಪುಸ್ತಕ');
    expect(transliterateKanglishWord('katha')).toBe('ಕಥ');
  });

  it('preserves whitespace and punctuation across sentences', () => {
    const out = transliterateKanglishText('namaskara bengaluru, hege?');
    expect(out).toBe('ನಮಸ್ಕಾರ ಬೆಂಗಳೂರು, ಹೇಗೆ?');
  });
});

describe('Supabase NEXT_PUBLIC_ & VITE_ env resolution', () => {
  it('supports NEXT_PUBLIC_SUPABASE_* variables when VITE_* are omitted', () => {
    const env = resolveSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example-project.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.samplekeypayload123',
    });
    expect(env.url).toBe('https://example-project.supabase.co');
    expect(isSupabaseConfigured(env.url, env.anonKey)).toBe(true);
  });

  it('falls back cleanly to VITE_SUPABASE_* variables and rejects placeholders', () => {
    const fallback = resolveSupabaseEnv({
      VITE_SUPABASE_URL: 'https://fallback.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.validtokenpayload456',
    });
    expect(isSupabaseConfigured(fallback.url, fallback.anonKey)).toBe(true);
    expect(isSupabaseConfigured('MY_SUPABASE_URL', 'short')).toBe(false);
  });
});

describe('App routing normalization', () => {
  it('resolves /, /editor, /login, /signup cleanly', () => {
    expect(normalizeAppPath('/')).toBe('/');
    expect(normalizeAppPath('/editor')).toBe('/editor');
    expect(normalizeAppPath('/editor/')).toBe('/editor');
    expect(normalizeAppPath('/login')).toBe('/login');
    expect(normalizeAppPath('/signup')).toBe('/signup');
    expect(normalizeAppPath('/unknown-route')).toBe('/');
  });
});
