import nspell from 'nspell';
import enAffRaw from '../../public/assets/dict/en.aff?raw';
import enDicRaw from '../../public/assets/dict/en.dic?raw';
import freqEnRaw from '../../public/assets/dict/freq-en.txt?raw';
import { FAST_PATH_MAP } from '../editor/autocorrect/fastPathMap';
import { preserveCase } from '../editor/autocorrect/engine';
import { SymSpellIndex } from '../editor/autocorrect/symspell';
import { getKannadaCandidates } from '../editor/transliteration/kanglishToKannada';

type WorkerRequest =
  | { type: 'INIT_DICTIONARIES'; requestId: string }
  | { type: 'SET_PERSONAL_DICT'; requestId: string; words: string[] }
  | { type: 'CHECK_WORD'; requestId: string; word: string }
  | { type: 'GET_SUGGESTIONS'; requestId: string; word: string }
  | { type: 'TRANSLITERATE_CANDIDATES'; requestId: string; word: string; limit?: number };

const symspell = new SymSpellIndex(2, 7);
let spellchecker: ReturnType<typeof nspell> | null = null;
let personalWords = new Set<string>();
let initialized = false;

function ensureInitialized() {
  if (initialized) return;
  try {
    if (enAffRaw && enDicRaw) {
      spellchecker = nspell(enAffRaw, enDicRaw);
    }
    if (freqEnRaw) {
      const lines = freqEnRaw.split('\n');
      for (let rank = 0; rank < lines.length; rank++) {
        const w = lines[rank].trim();
        if (!w) continue;
        const freq = Math.round(1_000_000_000 / Math.pow(rank + 10, 1.1));
        symspell.addEntry(w, freq, rank < 16000);
      }
    }
  } finally {
    initialized = true;
  }
}

function checkWordOffThread(rawWord: string): {
  valid: boolean;
  replacement: string | null;
  suggestions: string[];
} {
  ensureInitialized();
  const lower = rawWord.toLowerCase();
  if (!rawWord || lower.length > 32 || personalWords.has(lower)) {
    return { valid: true, replacement: null, suggestions: [] };
  }
  const fastMatch = FAST_PATH_MAP.get(lower);
  if (fastMatch) {
    const fixed = preserveCase(rawWord, fastMatch);
    return { valid: false, replacement: fixed, suggestions: [fixed] };
  }
  if (symspell.hasWord(lower) || spellchecker?.correct(rawWord) || spellchecker?.correct(lower)) {
    return { valid: true, replacement: null, suggestions: [] };
  }
  if (lower.length <= 2) {
    return { valid: true, replacement: null, suggestions: [] };
  }
  const maxDist = lower.length <= 4 ? 1 : 2;
  const candidates = symspell.lookup(lower, maxDist).filter((c) => {
    if (c.distance === 0) return false;
    return spellchecker ? spellchecker.correct(c.term) : c.frequency >= 15_000;
  });
  const suggestions = candidates.slice(0, 4).map((c) => preserveCase(rawWord, c.term));
  const top = candidates[0];
  const second = candidates[1];
  const replacement =
    top &&
    (top.distance === 1 ? top.frequency >= 12_000 : top.frequency >= 35_000) &&
    (!second || second.distance > top.distance || top.frequency >= second.frequency * 5)
      ? preserveCase(rawWord, top.term)
      : null;

  return { valid: false, replacement, suggestions };
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  try {
    switch (msg.type) {
      case 'INIT_DICTIONARIES': {
        ensureInitialized();
        self.postMessage({ type: 'DICTIONARIES_READY', requestId: msg.requestId });
        break;
      }
      case 'SET_PERSONAL_DICT': {
        personalWords = new Set(msg.words.map((w) => w.toLowerCase()));
        self.postMessage({ type: 'PERSONAL_DICT_SET', requestId: msg.requestId });
        break;
      }
      case 'CHECK_WORD': {
        const result = checkWordOffThread(msg.word);
        self.postMessage({ type: 'WORD_CHECKED', requestId: msg.requestId, ...result });
        break;
      }
      case 'GET_SUGGESTIONS': {
        ensureInitialized();
        const checked = checkWordOffThread(msg.word);
        const suggestions =
          checked.suggestions.length > 0
            ? checked.suggestions
            : spellchecker
              ? spellchecker.suggest(msg.word).slice(0, 4)
              : [];
        self.postMessage({ type: 'SUGGESTIONS_READY', requestId: msg.requestId, suggestions });
        break;
      }
      case 'TRANSLITERATE_CANDIDATES': {
        const candidates = getKannadaCandidates(msg.word, msg.limit ?? 3);
        self.postMessage({
          type: 'TRANSLITERATED_CANDIDATES',
          requestId: msg.requestId,
          candidates,
        });
        break;
      }
    }
  } catch (err) {
    self.postMessage({
      type: 'SPELL_WORKER_ERROR',
      requestId: msg.requestId,
      error: err instanceof Error ? err.message : 'Dictionary worker failed',
    });
  }
};
