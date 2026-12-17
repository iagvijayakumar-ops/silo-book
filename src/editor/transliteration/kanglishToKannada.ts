/**
 * Deterministic, zero-AI, 100% offline Kanglish-to-Kannada phonetic transliterator.
 * Runs synchronously in <0.1 ms per word with zero network dependencies.
 */

const VIRAMA = '\u0CCD'; // ್
const ANUSVARA = '\u0C82'; // ಂ
const VISARGA = '\u0C83'; // ಃ

export const COLLOQUIAL_LEXICON: Record<string, string> = {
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
  shivamogga: 'ಶಿವಮೊಗ್ಗ',
  udupi: 'ಉಡುಪಿ',
  belagavi: 'ಬೆಳಗಾವಿ',
  dhanyavada: 'ಧನ್ಯವಾದ',
  dhanyavaada: 'ಧನ್ಯವಾದ',
  dhanyavadagalu: 'ಧನ್ಯವಾದಗಳು',
  swagata: 'ಸ್ವಾಗತ',
  shubhodaya: 'ಶುಭೋದಯ',
  shubharatri: 'ಶುಭರಾತ್ರಿ',
  chennagide: 'ಚೆನ್ನಾಗಿದೆ',
  chennagidira: 'ಚೆನ್ನಾಗಿದ್ದೀರಾ',
  chennagiddini: 'ಚೆನ್ನಾಗಿದ್ದೀನಿ',
  hegiddira: 'ಹೇಗಿದ್ದೀರಾ',
  hegidiya: 'ಹೇಗಿದೀಯಾ',
  hogona: 'ಹೋಗೋಣ',
  banni: 'ಬನ್ನಿ',
  baa: 'ಬಾ',
  hogi: 'ಹೋಗಿ',
  hogo: 'ಹೋಗೋ',
  neevu: 'ನೀವು',
  neenu: 'ನೀನು',
  naanu: 'ನಾನು',
  nanna: 'ನನ್ನ',
  nimma: 'ನಿಮ್ಮ',
  namma: 'ನಮ್ಮ',
  avaru: 'ಅವರು',
  ivaru: 'ಇವರು',
  avlu: 'ಅವಳು',
  avanu: 'ಅವನು',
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
  haalu: 'ಹಾಲು',
  anna: 'ಅನ್ನ',
  madu: 'ಮಾಡು',
  maadu: 'ಮಾಡು',
  maadi: 'ಮಾಡಿ',
  madi: 'ಮಾಡಿ',
  gottilla: 'ಗೊತ್ತಿಲ್ಲ',
  gottide: 'ಗೊತ್ತಿದೆ',
  gottu: 'ಗೊತ್ತು',
  houdu: 'ಹೌದು',
  illa: 'ಇಲ್ಲ',
  beda: 'ಬೇಡ',
  beku: 'ಬೇಕು',
  saku: 'ಸಾಕು',
  elli: 'ಎಲ್ಲಿ',
  yelli: 'ಎಲ್ಲಿ',
  yake: 'ಯಾಕೆ',
  yaake: 'ಯಾಕೆ',
  yaaru: 'ಯಾರು',
  yenu: 'ಏನು',
  enu: 'ಏನು',
  yavaga: 'ಯಾವಾಗ',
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
  amma: 'ಅಮ್ಮ',
  appa: 'ಅಪ್ಪ',
  akka: 'ಅಕ್ಕ',
  thangi: 'ತಂಗಿ',
  tangi: 'ತಂಗಿ',
  thamma: 'ತಮ್ಮ',
  tamma: 'ತಮ್ಮ',
  magu: 'ಮಗು',
  jana: 'ಜನ',
  dina: 'ದಿನ',
  ratre: 'ರಾತ್ರಿ',
  ratri: 'ರಾತ್ರಿ',
  beligge: 'ಬೆಳಿಗ್ಗೆ',
  sanje: 'ಸಂಜೆ',
  madhyahna: 'ಮಧ್ಯಾಹ್ನ',
  ooru: 'ಊರು',
  desha: 'ದೇಶ',
  bhoomi: 'ಭೂಮಿ',
  aakasha: 'ಆಕಾಶ',
  maley: 'ಮಳೆ',
  male: 'ಮಳೆ',
  bisilu: 'ಬಿಸಿಲು',
  chali: 'ಚಳಿ',
  olleya: 'ಒಳ್ಳೆಯ',
  olledu: 'ಒಳ್ಳೇದು',
  sari: 'ಸರಿ',
  thumba: 'ತುಂಬಾ',
  tumba: 'ತುಂಬಾ',
  swalpa: 'ಸ್ವಲ್ಪ',
  bega: 'ಬೇಗ',
  nidhana: 'ನಿಧಾನ',
  nimage: 'ನಿಮಗೆ',
  nanage: 'ನನಗೆ',
  namage: 'ನಮಗೆ',
  avarige: 'ಅವರಿಗೆ',
  mattu: 'ಮತ್ತು',
  adare: 'ಆದರೆ',
  aadare: 'ಆದರೆ',
  athava: 'ಅಥವಾ',
  yellaru: 'ಎಲ್ಲರೂ',
  ellaru: 'ಎಲ್ಲರೂ',
  hegidira: 'ಹೇಗಿದ್ದೀರಾ',
  parvagilla: 'ಪರವಾಗಿಲ್ಲ',
  kshamisi: 'ಕ್ಷಮಿಸಿ',
  dayavittu: 'ದಯವಿಟ್ಟು',
};

const COLLOQUIAL_ALTS: Record<string, string[]> = {
  namaskara: ['ನಮಸ್ಕಾರ', 'ನಮಸ್ಕರ', 'ನಮಸ್ಕಾರಾ'],
  namaste: ['ನಮಸ್ತೆ', 'ನಮಸ್ತೇ'],
  bengaluru: ['ಬೆಂಗಳೂರು', 'ಬೆಂಗಳೂರ್'],
  kannada: ['ಕನ್ನಡ', 'ಕನ್ನಡಾ'],
  dhanyavada: ['ಧನ್ಯವಾದ', 'ಧನ್ಯವಾದಗಳು', 'ದನ್ಯವಾದ'],
  chennagide: ['ಚೆನ್ನಾಗಿದೆ', 'ಚೆನ್ನಾಗಿದೆಯೇ'],
  hegiddira: ['ಹೇಗಿದ್ದೀರಾ', 'ಹೇಗಿದೀರ'],
  gottilla: ['ಗೊತ್ತಿಲ್ಲ', 'ಗೊತ್ತಿಲ್ಲಾ'],
  tumba: ['ತುಂಬಾ', 'ತುಂಬ'],
  thumba: ['ತುಂಬಾ', 'ತುಂಬ'],
  swagata: ['ಸ್ವಾಗತ', 'ಸ್ವಾಗತಂ'],
  dayavittu: ['ದಯವಿಟ್ಟು', 'ದಯವಿಟು'],
  kshamisi: ['ಕ್ಷಮಿಸಿ', 'ಕ್ಷಮಿಸು'],
  maadi: ['ಮಾಡಿ', 'ಮಡಿ'],
  madi: ['ಮಾಡಿ', 'ಮಡಿ'],
  sari: ['ಸರಿ', 'ಸರೀ'],
  banni: ['ಬನ್ನಿ', 'ಬನಿ'],
  hogi: ['ಹೋಗಿ', 'ಹೋಗೀ'],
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

function phoneticTransliterate(word: string): string {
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

  return phoneticTransliterate(word);
}

/**
 * Generates up to `limit` deterministic Kannada candidates for a Latin word,
 * supporting long-vowel, retroflex/dental, and colloquial phonetic variations.
 */
export function getKannadaCandidates(word: string, limit = 3): string[] {
  if (!word || !/^[A-Za-z]+$/.test(word)) return [];

  const lower = word.toLowerCase();
  const seen = new Set<string>();
  const add = (val: string) => {
    if (val && !seen.has(val) && seen.size < limit) {
      seen.add(val);
    }
  };

  if (COLLOQUIAL_ALTS[lower]) {
    for (const c of COLLOQUIAL_ALTS[lower]) add(c);
  }

  add(transliterateKanglishWord(word));

  const variants: string[] = [];

  // Long vowel variation on final 'a'/'i'/'u'
  if (lower.endsWith('a')) variants.push(`${word}a`);
  if (lower.endsWith('i')) variants.push(`${word.slice(0, -1)}ee`);
  if (lower.endsWith('u')) variants.push(`${word.slice(0, -1)}oo`);

  // Dental <-> Retroflex consonant variations (t <-> T, d <-> D, n <-> N, l <-> L)
  if (/t/i.test(word)) variants.push(word.replace(/t/g, 'T'));
  if (/d/i.test(word)) variants.push(word.replace(/d/g, 'D'));
  if (/n/i.test(word)) variants.push(word.replace(/n/g, 'N'));
  if (/l/i.test(word)) variants.push(word.replace(/l/g, 'L'));
  if (/sh/i.test(word)) variants.push(word.replace(/sh/gi, 'Sh'));
  if (/s/i.test(word) && !/sh/i.test(word)) variants.push(word.replace(/s/g, 'sh'));

  // Trailing inherent vowel drop / virama vs full vowel
  if (/[bcdfghjklmnpqrstvwxyz]$/i.test(word)) {
    variants.push(`${word}u`);
    variants.push(`${word}a`);
  }

  for (const variant of variants) {
    if (seen.size >= limit) break;
    add(phoneticTransliterate(variant));
  }

  // Always offer original Latin spelling as final fallback option if fewer than 3
  if (seen.size < limit) {
    add(word);
  }

  return Array.from(seen).slice(0, limit);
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
