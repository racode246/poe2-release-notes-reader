import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { MAX_OUTPUT_TOKENS, SYSTEM_PROMPT, pickTranslations, unreadable, userContent } from './translate-common.js';

export { SYSTEM_PROMPT };

/** Models that accept the server-side refusal fallback. */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']);

const Output = z.object({ translations: z.array(z.object({ id: z.string(), text: z.string() })) });

/**
 * Translate one chunk with the Claude API.
 * @param {import('@anthropic-ai/sdk').default} client
 * @param {import('./translate-common.js').ChunkInput} input
 * @returns {Promise<Record<string, string>>} Japanese markup by unit id (only ids that were asked for)
 */
export async function translateChunk(client, input) {
  const fallback = FALLBACK_MODELS.has(input.model)
    ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }
    : {};
  let message;
  try {
    message = await client.beta.messages.parse({
      model: input.model,
      max_tokens: MAX_OUTPUT_TOKENS,
      ...fallback,
      system: SYSTEM_PROMPT,
      output_config: { effort: 'low', format: betaZodOutputFormat(Output) },
      messages: [{ role: 'user', content: userContent(input) }],
    });
  } catch (error) {
    // HTTP-level failures keep their type for the caller; what is left is the SDK failing to
    // parse a refused or cut-off response.
    if (error instanceof Anthropic.APIError) throw error;
    throw unreadable(error.message);
  }
  if (!message.parsed_output) throw unreadable(`stop_reason: ${message.stop_reason}`);
  return pickTranslations(message.parsed_output, input.units);
}
