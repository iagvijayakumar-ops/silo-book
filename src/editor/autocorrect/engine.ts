import nspell from 'nspell';
import { FAST_PATH_MAP } from './fastPathMap';
import { SymSpellIndex } from './symspell';

export interface AutocorrectCheckResult {
  valid: boolean;
  replacement: string | null;
  source?: 'fast-path' | 'symspell' | 'split';
  suggestions: string[];
}

function isNonProseToken(token: string): boolean {
  if (!token || token.length > 32) return true;
  // Digits, alphanumeric codes, symbols (_, /, @, #, $, +, =)
  if (/[0-9_/@#$+=\\|<>~`*]/.test(token)) return true;
  // Must consist solely of ASCII letters and optional internal apostrophe
  if (!/^[A-Za-z]+(?:'[A-Za-z]+)?$/.test(token)) return true;
  // Short ALL-CAPS acronyms (e.g. NDA, AES, PWA, API, USA)
  if (token.length <= 4 && token === token.toUpperCase()) return true;
  // CamelCase / PascalCase technical identifiers (e.g. EditorState, usePrivacyStore)
  if (/^[a-z]+[A-Z]/.test(token) || /^[A-Z][a-z]+[A-Z]/.test(token)) return true;
  return false;
}

export function preserveCase(original: string, replacement: string): string {
  // Don't lowercase contractions like "I'm", "I've", "I'll", "I'd"
  if (replacement.startsWith("I'")) {
    if (original === original.toUpperCase() && original.length > 1) {
      return replacement.toUpperCase();
    }
    return replacement;
  }

  if (original === original.toUpperCase() && original.length > 1) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

class OfflineAutocorrectEngine {
  private readonly symspell = new SymSpellIndex(2, 7);
  private spellchecker: ReturnType<typeof nspell> | null = null;
  private personalWords = new Set<string>();
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  get isReady(): boolean {
    return this.initialized;
  }

  setPersonalDictionary(words: Iterable<string>) {
    this.personalWords = new Set(Array.from(words, (w) => w.toLowerCase()));
  }

  addPersonalWord(word: string) {
    this.personalWords.add(word.toLowerCase());
  }

  removePersonalWord(word: string) {
    this.personalWords.delete(word.toLowerCase());
  }

  hasPersonalWord(word: string): boolean {
    return this.personalWords.has(word.toLowerCase());
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const [freqRes, affRes, dicRes] = await Promise.all([
          fetch('/assets/dict/freq-en.txt'),
          fetch('/assets/dict/en.aff'),
          fetch('/assets/dict/en.dic'),
        ]);

        if (affRes.ok && dicRes.ok) {
          const [affBuf, dicBuf] = await Promise.all([
            affRes.arrayBuffer(),
            dicRes.arrayBuffer(),
          ]);
          const decoder = new TextDecoder();
          this.spellchecker = nspell(decoder.decode(affBuf), decoder.decode(dicBuf));
        }

        if (freqRes.ok) {
          const text = await freqRes.text();
          const lines = text.split('\n');
          const total = lines.length;
          const CHUNK_SIZE = 1000;

          // Build SymSpell index in non-blocking ~4ms time slices (zero 50ms Long Tasks)
          for (let i = 0; i < total; i += CHUNK_SIZE) {
            const end = Math.min(total, i + CHUNK_SIZE);
            for (let rank = i; rank < end; rank++) {
              const word = lines[rank].trim();
              if (!word) continue;
              // Zipf-weighted frequency score so common words cleanly beat obscure tail entries
              const freq = Math.round(1_000_000_000 / Math.pow(rank + 10, 1.1));
              const generateDist2 = rank < 16000;
              this.symspell.addEntry(word, freq, generateDist2);
            }
            if (end < total) {
              await new Promise<void>((r) => window.setTimeout(r, 0));
            }
          }
        }
      } catch {
        // Fast-Path Map remains available even if dictionary assets fail to load
      } finally {
        this.initialized = true;
      }
    })();

    return this.initPromise;
  }

  private isKnownValidWord(word: string): boolean {
    const lower = word.toLowerCase();
    if (this.personalWords.has(lower)) return true;
    if (this.symspell.hasWord(lower)) return true;
    if (this.spellchecker) {
      if (this.spellchecker.correct(word) || this.spellchecker.correct(lower)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Synchronous check for a word immediately before a delimiter (< 0.5 ms).
   */
  checkWord(rawWord: string): AutocorrectCheckResult {
    if (!rawWord || isNonProseToken(rawWord)) {
      return { valid: true, replacement: null, suggestions: [] };
    }

    const lower = rawWord.toLowerCase();
    if (this.personalWords.has(lower)) {
      return { valid: true, replacement: null, suggestions: [] };
    }

    // 1. Synchronous Fast-Path Map (< 0.05 ms)
    const fastMatch = FAST_PATH_MAP.get(lower);
    if (fastMatch) {
      return {
        valid: false,
        replacement: preserveCase(rawWord, fastMatch),
        source: 'fast-path',
        suggestions: [preserveCase(rawWord, fastMatch)],
      };
    }

    // 2. If valid English word, leave untouched
    if (this.isKnownValidWord(rawWord)) {
      return { valid: true, replacement: null, suggestions: [] };
    }

    // Words <= 2 chars never guessed beyond Fast-Path Map
    if (lower.length <= 2) {
      return { valid: true, replacement: null, suggestions: [] };
    }

    // 3. SymSpell lookup with length-based edit distance threshold
    const maxDist = lower.length <= 4 ? 1 : 2;
    const rawCandidates = this.initialized ? this.symspell.lookup(lower, maxDist) : [];

    // Filter candidates through nspell when available so obscure corpus tokens aren't suggested
    const verified = rawCandidates.filter((c) => {
      if (c.distance === 0) return false;
      if (this.spellchecker) {
        return this.spellchecker.correct(c.term);
      }
      return c.frequency >= 15_000;
    });

    const suggestions = verified.slice(0, 4).map((c) => preserveCase(rawWord, c.term));

    if (verified.length > 0) {
      const top = verified[0];
      const second = verified[1];

      // Ambiguity & confidence gating:
      // - Top match must have >= 5x higher frequency than runner-up at same distance
      // - Distance 2 matches require high frequency (>= 35,000) to avoid aggressive over-correction
      const passesDistanceFloor = top.distance === 1 ? top.frequency >= 12_000 : top.frequency >= 35_000;
      const passesAmbiguity =
        !second ||
        second.distance > top.distance ||
        top.frequency >= second.frequency * 5;

      if (passesDistanceFloor && passesAmbiguity) {
        return {
          valid: false,
          replacement: preserveCase(rawWord, top.term),
          source: 'symspell',
          suggestions,
        };
      }
    }

    // 4. Missing-space split check (e.g. "whereis" -> "where is")
    if (this.initialized && lower.length >= 5) {
      const splitRes = this.symspell.lookupCompoundSplit(lower);
      if (splitRes) {
        const splitCased = preserveCase(rawWord, splitRes.split);
        return {
          valid: false,
          replacement: splitCased,
          source: 'split',
          suggestions: [splitCased, ...suggestions].slice(0, 4),
        };
      }
    }

    // Notice: Never call expensive nspell.suggest() on the hot typing/decoration path (< 0.5 ms target).
    // Click-to-correct popover calls getSuggestions(word) lazily on click.
    return { valid: false, replacement: null, suggestions };
  }

  /**
   * Lazy suggestion lookup used only when clicking an underlined typo in Underline mode.
   */
  getSuggestions(rawWord: string): string[] {
    const base = this.checkWord(rawWord);
    if (base.suggestions.length > 0) return base.suggestions;
    if (this.spellchecker) {
      return this.spellchecker.suggest(rawWord).slice(0, 4);
    }
    return [];
  }
}

export const autocorrectEngine = new OfflineAutocorrectEngine();
