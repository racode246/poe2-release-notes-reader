import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';

/** @typedef {import('./doc.js').Unit} Unit */
/** @typedef {import('./glossary.js').Term} Term */

/** Models that accept the server-side refusal fallback. */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']);

export const SYSTEM_PROMPT = `You translate Path of Exile 2 release notes from English into Japanese for Japanese players.

The user message is JSON: {"glossary": [{"en", "ja", "category"}], "items": [{"id", "text"}]}.
Translate every item's "text" and return one translation per item with the same "id".

Glossary: these are the official Japanese names from the game database (poe2db / poedb). When an item uses the English term as that game concept (skill, item, keyword, passive, monster, area, class ...), you must write exactly the glossary "ja" for it. "category" tells you what the entry is; if the English word is plainly used in an unrelated everyday sense, translate it normally. Proper nouns that are not in the glossary stay in English.

Style: natural, concise Japanese in the plain patch-note register (である/体言止め, not です・ます). Keep numbers, units, percentages and ranges exactly as written. Keep the inline markers **bold** and [label](url) around the corresponding words, never changing a url. Do not add, drop or merge information, and do not add notes.`;

const Output = z.object({ translations: z.array(z.object({ id: z.string(), text: z.string() })) });

/**
 * Translate one chunk.
 * @param {import('@anthropic-ai/sdk').default} client
 * @param {{ model: string, units: Unit[], terms: Term[] }} input
 * @returns {Promise<Record<string, string>>} Japanese markup by unit id (only ids that were asked for)
 */
export async function translateChunk(client, { model, units, terms }) {
  const fallback = FALLBACK_MODELS.has(model)
    ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }
    : {};
  const unreadable = (detail) =>
    new Error(`翻訳結果を読み取れませんでした (出力が途中で切れたか、モデルが翻訳を拒否した可能性があります): ${detail}`);
  let message;
  try {
    message = await client.beta.messages.parse({
      model,
      max_tokens: 16000,
      ...fallback,
      system: SYSTEM_PROMPT,
      output_config: { effort: 'low', format: betaZodOutputFormat(Output) },
      messages: [
        {
          role: 'user',
          content: JSON.stringify({ glossary: terms, items: units.map(({ id, en }) => ({ id, text: en })) }),
        },
      ],
    });
  } catch (error) {
    // HTTP-level failures keep their type for the caller; what is left is the SDK failing to
    // parse a refused or cut-off response.
    if (error instanceof Anthropic.APIError) throw error;
    throw unreadable(error.message);
  }
  if (!message.parsed_output) throw unreadable(`stop_reason: ${message.stop_reason}`);

  const wanted = new Set(units.map((u) => u.id));
  /** @type {Record<string, string>} */
  const out = {};
  for (const { id, text } of message.parsed_output.translations) if (wanted.has(id) && text.trim()) out[id] = text;
  return out;
}
