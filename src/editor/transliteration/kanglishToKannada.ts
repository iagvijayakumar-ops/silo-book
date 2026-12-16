/**
 * Deterministic, zero-AI, 100% offline Kanglish-to-Kannada phonetic transliterator.
 * Runs synchronously in <0.1 ms per word with zero network dependencies.
 */

const VIRAMA = '\u0CCD'; // ್
const ANUSVARA = '\u0C82'; // ಂ
const VISARGA = '\u0C83'; // ಃ

const COLLOQUIAL_LEXICON: Record<string, string> = {
  namaskara: 'ನಮಸ್ಕಾರ',
  namaste: 'ನಮಸ್ತೆ',
  bengaluru: 'ಬೆಂಗಳೂರು',
  bangalore: 'ಬೆಂಗಳೂರು',
  karnataka: 'ಕರ್ನಾಟಕ',
  kannada: 'ಕನ್ನಡ',
  mysuru: 'ಮೈಸೂರು',
  mysore: 'ಮೈಸೂರು',
  mangaluru: 'ಮಂಗಳೂರು',
  hubballi: 'ಹುಬ್ಬಳ್ಳಿ',
  dharwad: 'ಧಾರವಾಡ',
  dhanyavada: 'ಧನ್ಯವಾದ',
  dhanyavaada: 'ಧನ್ಯವಾದ',
  dhanyavadagalu: 'ಧನ್ಯವಾದಗಳು',
  swagata: 'ಸ್ವಾಗತ',
  shubhodaya: 'ಶುಭೋದಯ',
  shubharatri: 'ಶುಭರಾತ್ರಿ',
  chennagide: 'ಚೆನ್ನಾಗಿದೆ',
  chennagidira: 'ಚೆನ್ನಾಗಿದ್ದೀರಾ',
  hegiddira: 'ಹೇಗಿದ್ದೀರಾ',
  hogona: 'ಹೋಗೋಣ',
  banni: 'ಬನ್ನಿ',
  hogi: 'ಹೋಗಿ',
  neevu: 'ನೀವು',
  naanu: 'ನಾನು',
  nanna: 'ನನ್ನ',
  nimma: 'ನಿಮ್ಮ',
  avaru: 'ಅವರು',
  ivaru: 'ಇವರು',
  haage: 'ಹಾಗೆ',
  hege: 'ಹೇಗೆ',
  naale: 'ನಾಳೆ',
  ivattu: 'ಇವತ್ತು',
  ninne: 'ನಿನ್ನೆ',
  mane: 'ಮನೆ',
  kelasa: 'ಕೆಲಸ',
  kelsa: 'ಕೆಲಸ',
  oota: 'ಊಟ',
  neeru: 'ನೀರು',
  kaapi: 'ಕಾಫಿ',
  chaha: 'ಚಹಾ',
  madu: 'ಮಾಡು',
  maadu: 'ಮಾಡು',
  maadi: 'ಮಾಡಿ',
  gottilla: 'ಗೊತ್ತಿಲ್ಲ',
  gottide: 'ಗೊತ್ತಿದೆ',
  houdu: 'ಹೌದು',
  illa: 'ಇಲ್ಲ',
  elli: 'ಎಲ್ಲಿ',
  yelli: 'ಎಲ್ಲಿ',
  yake: 'ಯಾಕೆ',
  yaake: 'ಯಾಕೆ',
  yaaru: 'ಯಾರು',
  yenu: 'ಏನು',
  enu: 'ಏನು',
  preeti: 'ಪ್ರೀತಿ',
  bhashe: 'ಭಾಷೆ',
  pustaka: 'ಪುಸ್ತಕ',
  lekha: 'ಲೇಖ',
  lekhana: 'ಲೇಖನ',
  privasi: 'ಪ್ರೈವಸಿ',
  suraksha: 'ಸುರಕ್ಷಾ',
  surakshe: 'ಸುರಕ್ಷೆ',
  bhadrate: 'ಭದ್ರತೆ',
  metro: 'ಮೆಟ್ರೋ',
  raya: 'ರಾಯ',
  sneha: 'ಸ್ನೇಹ',
  mitra: 'ಮಿತ್ರ',
  kushi: 'ಖುಷಿ',
  khushi: 'ಖುಷಿ',
  santhosha: 'ಸಂತೋಷ',
  santosha: 'ಸಂತೋಷ',
  vidya: 'ವಿದ್ಯಾ',
  shanti: 'ಶಾಂತಿ',
  ananda: 'ಆನಂದ',
  bharata: 'ಭಾರತ',
};

const INDEPENDENT_VOWELS: Array<[string, string]> = [
  ['aa', 'ಆ'],
  ['ee', 'ಈ'],
  ['ii', 'ಈ'],
  ['oo', 'ಊ'],
  ['uu', 'ಊ'],
  ['Ru', 'ಋ'],
  ['ae', 'ಏ'],
  ['ey', 'ಏ'],
  ['ai', 'ಐ'],
  ['oa', 'ಓ'],
  ['au', 'ಔ'],
  ['ou', 'ಔ'],
  ['A', 'ಆ'],
  ['I', 'ಈ'],
  ['U', 'ಊ'],
  ['E', 'ಏ'],
  ['O', 'ಓ'],
  ['a', 'ಅ'],
  ['i', 'ಇ'],
  ['u', 'ಉ'],
  ['e', 'ಎ'],
  ['o', 'ಒ'],
];

const VOWEL_MATRAS: Array<[string, string]> = [
  ['aa', 'ಾ'],
  ['ee', 'ೀ'],
  ['ii', 'ೀ'],
  ['oo', 'ೂ'],
  ['uu', 'ೂ'],
  ['Ru', 'ೃ'],
  ['ae', 'ೇ'],
  ['ey', 'ೇ'],
  ['ai', 'ೈ'],
  ['oa', 'ೋ'],
  ['au', 'ೌ'],
  ['ou', 'ೌ'],
  ['A', 'ಾ'],
  ['I', 'ೀ'],
  ['U', 'ೂ'],
  ['E', 'ೇ'],
  ['O', 'ೋ'],
  ['a', ''],
  ['i', 'ಿ'],
  ['u', 'ು'],
  ['e', 'ೆ'],
  ['o', 'ೊ'],
];

const CONSONANTS: Array<[string, string]> = [
  ['chh', 'ಛ'],
  ['shh', 'ಷ'],
  ['kh', 'ಖ'],
  ['gh', 'ಘ'],
  ['ch', 'ಚ'],
  ['Ch', 'ಛ'],
  ['jh', 'ಝ'],
  ['Th', 'ಠ'],
  ['Dh', 'ಢ'],
  ['th', 'ಥ'],
  ['dh', 'ಧ'],
  ['ph', 'ಫ'],
  ['bh', 'ಭ'],
  ['Sh', 'ಷ'],
  ['sh', 'ಶ'],
  ['K', 'ಖ'],
  ['G', 'ಘ'],
  ['c', 'ಚ'],
  ['J', 'ಝ'],
  ['T', 'ಟ'],
  ['D', 'ಡ'],
  ['N', 'ಣ'],
  ['P', 'ಫ'],
  ['B', 'ಭ'],
  ['S', 'ಶ'],
  ['L', 'ಳ'],
  ['k', 'ಕ'],
  ['q', 'ಕ'],
  ['g', 'ಗ'],
  ['j', 'ಜ'],
  ['z', 'ಜ'],
  ['t', 'ತ'],
  ['d', 'ದ'],
  ['n', 'ನ'],
  ['p', 'ಪ'],
  ['f', 'ಫ'],
  ['b', 'ಬ'],
  ['m', 'ಮ'],
  ['y', 'ಯ'],
  ['r', 'ರ'],
  ['l', 'ಲ'],
  ['v', 'ವ'],
  ['w', 'ವ'],
  ['s', 'ಸ'],
  ['h', 'ಹ'],
];

function matchPrefix(
  input: string,
  index: number,
  table: Array<[string, string]>,
): [string, string] | null {
  for (const [latin, kannada] of table) {
    if (input.startsWith(latin, index)) {
      return [latin, kannada];
    }
  }
  return null;
}

const KANNADA_DIGITS = ['೦', '೧', '೨', '೩', '೪', '೫', '೬', '೭', '೮', '೯'];

export function transliterateKanglishWord(word: string, options?: { convertDigits?: boolean }): string {
  if (!word) return word;

  if (/^[0-9]+$/.test(word)) {
    if (!options?.convertDigits) return word;
    return word.replace(/[0-9]/g, (d) => KANNADA_DIGITS[Number(d)] ?? d);
  }

  if (!/^[A-Za-z]+$/.test(word)) {
    return word;
  }

  const lower = word.toLowerCase();
  if (COLLOQUIAL_LEXICON[lower]) {
    return COLLOQUIAL_LEXICON[lower];
  }

  let out = '';
  let i = 0;

  while (i < word.length) {
    const ch = word[i];

    // Special cluster: x / ksh -> ಕ್ + ಷ
    if (ch === 'x' || ch === 'X') {
      out += `ಕ${VIRAMA}ಷ`;
      i += 1;
      const matra = matchPrefix(word, i, VOWEL_MATRAS);
      if (matra) {
        out += matra[1];
        i += matra[0].length;
      } else if (i < word.length) {
        out += VIRAMA;
      }
      continue;
    }

    // Explicit anusvara / visarga
    if (ch === 'M') {
      out += ANUSVARA;
      i += 1;
      continue;
    }
    if (ch === 'H') {
      out += VISARGA;
      i += 1;
      continue;
    }

    // Nasal-before-stop heuristic (e.g., bank/bengaluru/shankara/kamba)
    const nextChar = word[i + 1];
    if (
      (ch === 'n' && nextChar && /[kgcjTDtdpb]/.test(nextChar) && word[i + 1] !== 'n') ||
      (ch === 'm' && nextChar && /[pb]/.test(nextChar))
    ) {
      out += ANUSVARA;
      i += 1;
      continue;
    }

    // Consonant syllable
    const cons = matchPrefix(word, i, CONSONANTS);
    if (cons) {
      out += cons[1];
      i += cons[0].length;

      const matra = matchPrefix(word, i, VOWEL_MATRAS);
      if (matra) {
        out += matra[1];
        i += matra[0].length;
      } else {
        out += VIRAMA;
      }
      continue;
    }

    // Independent vowel
    const vowel = matchPrefix(word, i, INDEPENDENT_VOWELS);
    if (vowel) {
      out += vowel[1];
      i += vowel[0].length;
      continue;
    }

    // Fallback: preserve character
    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Translates an entire sentence/paragraph of Latin Kanglish words into Kannada,
 * preserving spaces, punctuation, and existing non-Latin characters.
 */
export function transliterateKanglishText(
  text: string,
  options?: { convertDigits?: boolean },
): string {
  return text.replace(/[A-Za-z0-9]+/g, (token) => transliterateKanglishWord(token, options));
}
