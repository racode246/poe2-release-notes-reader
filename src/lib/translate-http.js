import { MAX_OUTPUT_TOKENS, OUTPUT_SCHEMA, ProviderError, SYSTEM_PROMPT, pickTranslations, unreadable, userContent } from './translate-common.js';

/** @typedef {import('./translate-common.js').ChunkInput & { apiKey: string }} HttpInput */

/** POST JSON; an HTTP error becomes a ProviderError carrying the API's own message. */
async function postJson(fetchFn, provider, url, headers, body) {
  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }).catch((error) => {
    throw new ProviderError(provider, 0, String(error?.message ?? error)); // status 0: no answer at all
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON (gateway error page, empty body): handled below
  }
  if (!response.ok) {
    // Google wraps its error in an array and answers a wrong key with 400 + reason API_KEY_INVALID.
    const error = (Array.isArray(json) ? json[0] : json)?.error;
    const invalidKey = JSON.stringify(error?.details ?? '').includes('API_KEY_INVALID');
    throw new ProviderError(provider, invalidKey ? 401 : response.status, error?.message ?? text.slice(0, 200));
  }
  if (!json) throw unreadable('応答が JSON ではありません');
  return json;
}

function parseOutput(text, units, detail) {
  let output;
  try {
    output = JSON.parse(text);
  } catch {
    throw unreadable(detail);
  }
  return pickTranslations(output, units);
}

/**
 * OpenAI Chat Completions with a strict JSON schema.
 * @param {typeof fetch} fetchFn
 * @param {HttpInput} input
 */
export async function translateOpenAI(fetchFn, input) {
  // Strict mode wants additionalProperties: false on every object.
  const item = { ...OUTPUT_SCHEMA.properties.translations.items, additionalProperties: false };
  const schema = { ...OUTPUT_SCHEMA, properties: { translations: { type: 'array', items: item } }, additionalProperties: false };
  const json = await postJson(
    fetchFn,
    'openai',
    'https://api.openai.com/v1/chat/completions',
    { authorization: `Bearer ${input.apiKey}` },
    {
      model: input.model,
      max_completion_tokens: MAX_OUTPUT_TOKENS,
      messages: [
        { role: 'developer', content: SYSTEM_PROMPT },
        { role: 'user', content: userContent(input) },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'translations', strict: true, schema } },
    },
  );
  const choice = json.choices?.[0];
  if (choice?.message?.refusal) throw unreadable(`refusal: ${choice.message.refusal}`);
  if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string') {
    throw unreadable(`finish_reason: ${choice?.finish_reason}`);
  }
  return parseOutput(choice.message.content, input.units, 'JSON として読めません');
}

/**
 * Gemini Interactions API with a JSON response format. `store: false` keeps the request stateless.
 * @param {typeof fetch} fetchFn
 * @param {HttpInput} input
 */
export async function translateGemini(fetchFn, input) {
  const json = await postJson(
    fetchFn,
    'gemini',
    'https://generativelanguage.googleapis.com/v1beta/interactions',
    { 'x-goog-api-key': input.apiKey, 'Api-Revision': '2026-05-20' },
    {
      model: input.model,
      system_instruction: SYSTEM_PROMPT,
      input: userContent(input),
      response_format: { type: 'text', mime_type: 'application/json', schema: OUTPUT_SCHEMA },
      generation_config: { max_output_tokens: MAX_OUTPUT_TOKENS },
      store: false,
    },
  );
  if (json.status !== 'completed') throw unreadable(`status: ${json.status}`);
  const text = (json.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('');
  if (!text) throw unreadable('本文がありません');
  return parseOutput(text, input.units, 'JSON として読めません');
}
