import { describe, expect, it } from 'vitest';
import {
  getKannadaCandidates,
  transliterateKanglishText,
  transliterateKanglishWord,
} from '../src/editor/transliteration/kanglishToKannada';
import { OfflineAutocorrectEngine } from '../src/editor/autocorrect/engine';

describe('Offline Kanglish-to-Kannada transliteration & candidates', () => {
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

  it('returns up to 3 Kannada candidates for live picker strip', () => {
    const namaskaraCandidates = getKannadaCandidates('namaskara', 3);
    expect(namaskaraCandidates.length).toBeGreaterThan(0);
    expect(namaskaraCandidates.length).toBeLessThanOrEqual(3);
    expect(namaskaraCandidates[0]).toBe('ನಮಸ್ಕಾರ');

    const bengaluruCandidates = getKannadaCandidates('bengaluru', 3);
    expect(bengaluruCandidates.length).toBeGreaterThan(0);
    expect(bengaluruCandidates.length).toBeLessThanOrEqual(3);
    expect(bengaluruCandidates[0]).toBe('ಬೆಂಗಳೂರು');

    const fallbackCandidates = getKannadaCandidates('pustaka', 3);
    expect(fallbackCandidates.length).toBe(3);
  });

  it('preserves whitespace and punctuation across sentences', () => {
    const out = transliterateKanglishText('namaskara bengaluru, hege?');
    expect(out).toBe('ನಮಸ್ಕಾರ ಬೆಂಗಳೂರು, ಹೇಗೆ?');
  });
});

describe('Offline deterministic autocorrect engine (Zero AI)', () => {
  it('fixes common typos, leaves valid words intact, and respects personal dictionary', async () => {
    const engine = new OfflineAutocorrectEngine();
    await engine.initialize();
    expect(engine.isReady).toBe(true);

    const typo = engine.checkWord('teh');
    expect(typo.valid).toBe(false);
    expect(typo.replacement).toBe('the');

    const casedTypo = engine.checkWord('Teh');
    expect(casedTypo.replacement).toBe('The');

    const valid = engine.checkWord('privacy');
    expect(valid.valid).toBe(true);
    expect(valid.replacement).toBeNull();

    engine.addPersonalWord('NammaCafe');
    expect(engine.hasPersonalWord('nammacafe')).toBe(true);
    const personal = engine.checkWord('NammaCafe');
    expect(personal.valid).toBe(true);
    expect(personal.replacement).toBeNull();
  }, 15_000);
});
