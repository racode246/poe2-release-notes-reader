/**
 * What every translation provider shares: the prompt, the request payload and the result check.
 *
 * @typedef {import('./doc.js').Unit} Unit
 * @typedef {import('./glossary.js').Term} Term
 * @typedef {{ model: string, units: Unit[], terms: Term[] }} ChunkInput
 */
import { MODIFIER_TERMS } from './modifiers.js';

export const SYSTEM_PROMPT = `You translate Path of Exile 2 release notes from English into Japanese for Japanese players.

The user message is JSON: {"glossary": [{"en", "ja", "category"}], "items": [{"id", "text"}]}.
Translate every item's "text" and return one translation per item with the same "id".

Glossary: these are the official Japanese names from the game database (poe2db / poedb). When an item uses the English term as that game concept (skill, item, keyword, passive, monster, area, class ...), you must write exactly the glossary "ja" for it. "category" tells you what the entry is; if the English word is plainly used in an unrelated everyday sense, translate it normally. Proper nouns that are not in the glossary stay in English.

Stat modifiers: the game stacks "increased / reduced" additively and "more / less" multiplicatively, so these four words have fixed Japanese wordings that must never be swapped, varied or transliterated: ${MODIFIER_TERMS.map(({ en, ja }) => `"${en}" = ${ja}`).join(', ')}. Whenever one of them modifies a value ("30% more Damage", "15% less Attack Speed", "20% increased Area of Effect"), write exactly that word, e.g. "gains 30% more damage" → "ダメージが30%上昇する". Never write モア or レス, and never use 増大, 増幅, 上昇 or 増加 for a word other than its own. Everyday uses that modify no value ("no more", "more information") are translated normally.

Style: natural, concise Japanese in the plain patch-note register (である/体言止め, not です・ます). Keep numbers, units, percentages and ranges exactly as written. Keep the inline markers **bold** and [label](url) around the corresponding words, never changing a url. Do not add, drop or merge information, and do not add notes.`;

/** Output budget per chunk, in tokens. */
export const MAX_OUTPUT_TOKENS = 16000;

/** JSON Schema of the reply: {"translations": [{"id", "text"}]}. */
export const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    translations: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, text: { type: 'string' } },
        required: ['id', 'text'],
      },
    },
  },
  required: ['translations'],
};

/** The user message. @param {ChunkInput} input */
export function userContent({ units, terms }) {
  return JSON.stringify({ glossary: terms, items: units.map(({ id, en }) => ({ id, text: en })) });
}

/** The reply could not be used (refused, cut off, not the asked JSON). */
export function unreadable(detail) {
  return new Error(`翻訳結果を読み取れませんでした (出力が途中で切れたか、モデルが翻訳を拒否した可能性があります): ${detail}`);
}

/**
 * @param {unknown} output parsed reply
 * @param {Unit[]} units
 * @returns {Record<string, string>} Japanese markup by unit id (only ids that were asked for)
 */
export function pickTranslations(output, units) {
  const list = /** @type {any} */ (output)?.translations;
  if (!Array.isArray(list)) throw unreadable('translations がありません');
  const wanted = new Set(units.map((u) => u.id));
  /** @type {Record<string, string>} */
  const out = {};
  for (const entry of list) {
    if (wanted.has(entry?.id) && typeof entry.text === 'string' && entry.text.trim()) out[entry.id] = entry.text;
  }
  return out;
}

/** An HTTP error answer from a provider's API. */
export class ProviderError extends Error {
  /** @param {string} provider @param {number} status @param {string} message */
  constructor(provider, status, message) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.status = status;
  }
}
