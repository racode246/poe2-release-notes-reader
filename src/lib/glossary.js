/**
 * EN -> JA game-term glossary built from the poe2db / poedb search indexes.
 *
 * @typedef {{ label: string, value: string, desc: string }} IndexEntry  one autocomplete row
 * @typedef {Record<string, { ja: string, category: string }>} Glossary  keyed by the English term
 * @typedef {{ en: string, ja: string, category: string }} Term
 */

const SKIPPED_CATEGORIES = /^Wiki$|_OLD$/;
// No hyphen: "non-Unique" and "Fire-based" must still find "Unique" and "Fire".
const WORD = /[A-Za-z0-9][A-Za-z0-9'’]*/g;
/** A term ends at a word boundary, optionally after a plural "s" / "es". */
const endsTerm = (text, at) => /^(?:e?s)?(?![A-Za-z0-9])/.test(text.slice(at, at + 3));

/**
 * Join the English and Japanese indexes on the page slug (`value`).
 * @param {IndexEntry[]} us
 * @param {IndexEntry[]} jp
 * @param {string} [categoryPrefix] e.g. "PoE1: " to tell sources apart
 * @returns {Glossary}
 */
export function buildGlossary(us, jp, categoryPrefix = '') {
  const jaByValue = new Map();
  for (const entry of jp) if (!jaByValue.has(entry.value)) jaByValue.set(entry.value, entry.label.trim());
  /** @type {Glossary} */
  const glossary = {};
  for (const entry of us) {
    const en = entry.label.trim();
    const ja = jaByValue.get(entry.value);
    if (!ja || ja === en || en.length < 2 || SKIPPED_CATEGORIES.test(entry.desc)) continue;
    if (!(en in glossary)) glossary[en] = { ja, category: categoryPrefix + entry.desc };
  }
  return glossary;
}

/** Entries of `primary` win. @param {Glossary} primary @param {Glossary} secondary @returns {Glossary} */
export function mergeGlossaries(primary, secondary) {
  return { ...secondary, ...primary };
}

/**
 * @param {Glossary} glossary
 * @returns {(text: string) => Term[]} finds the glossary terms used in a text: case-sensitive,
 *   whole words, longest term first, each term once, in order of first appearance
 */
export function createMatcher(glossary) {
  /** @type {Map<string, string[]>} */
  const byFirstWord = new Map();
  for (const en of Object.keys(glossary)) {
    const first = en.match(WORD);
    if (!first || en.indexOf(first[0]) !== 0) continue;
    const list = byFirstWord.get(first[0]);
    if (list) list.push(en);
    else byFirstWord.set(first[0], [en]);
  }
  for (const list of byFirstWord.values()) list.sort((a, b) => b.length - a.length);

  return (text) => {
    /** @type {Map<string, Term>} */
    const found = new Map();
    const words = new RegExp(WORD.source, 'g');
    let m;
    while ((m = words.exec(text))) {
      // "Kaom's" may start "Kaom's Roots" or be the possessive of "Kaom"; "Warriors" the plural of "Warrior".
      const stems = new Set([m[0], m[0].replace(/['’]s$/, ''), m[0].replace(/e?s$/, ''), m[0].replace(/s$/, '')]);
      const candidates = [...stems].flatMap((stem) => byFirstWord.get(stem) ?? []).sort((a, b) => b.length - a.length);
      const en = candidates.find((c) => text.startsWith(c, m.index) && endsTerm(text, m.index + c.length));
      if (!en) continue;
      if (!found.has(en)) found.set(en, { en, ...glossary[en] });
      words.lastIndex = m.index + en.length;
    }
    return [...found.values()];
  };
}
