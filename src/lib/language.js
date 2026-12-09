const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/;
const WORDS = /[A-Za-z\u3040-\u30ff\u4e00-\u9fff]/;

/**
 * Is the post itself written in Japanese? Decided from its text, not from the locale it is served
 * under: a page of the Japanese site can still hold the English text until the official
 * translation is published.
 * @param {{ en: string }[]} units every text unit of the post (`en` is the source text)
 */
export function isJapanese(units) {
  const lines = units.filter((u) => WORDS.test(u.en));
  if (!lines.length) return false;
  return lines.filter((u) => JAPANESE.test(u.en)).length * 2 > lines.length;
}
