/**
 * The four stat-modifier words. In Path of Exile "increased / reduced" add up with each other while
 * "more / less" multiply, so the Japanese wording must tell them apart exactly as the game does.
 * These plain words are not in the poe2db / poedb glossary, so they are fixed here.
 */
export const MODIFIER_TERMS = [
  { en: 'increased', ja: '増加' },
  { en: 'reduced', ja: '減少' },
  { en: 'more', ja: '上昇' },
  { en: 'less', ja: '低下' },
];

/** "30% more", "(20-30)% less": the word used as a stat modifier, right after a percentage. */
const asModifier = (word) => new RegExp(`\\d\\)?%\\s+${word}\\b`, 'i');
const CHECKS = MODIFIER_TERMS.map(({ en, ja }) => ({ pattern: asModifier(en), ja }));

/**
 * A translated line whose English has "N% more" (or increased / reduced / less) but whose Japanese
 * lacks the fixed word for it, e.g. "30%モア" or "20%増大" for "more".
 * @param {string} en English markup of a unit
 * @param {string | undefined} ja its Japanese markup
 */
export function hasWrongModifier(en, ja) {
  if (!ja) return false;
  const plain = en.replaceAll('**', '');
  return CHECKS.some((check) => check.pattern.test(plain) && !ja.includes(check.ja));
}
