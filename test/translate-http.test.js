import { describe, expect, it } from 'vitest';
import { ProviderError, SYSTEM_PROMPT } from '../src/lib/translate-common.js';
import { translateGemini, translateOpenAI } from '../src/lib/translate-http.js';

const units = [{ id: 'u1', en: 'Fireball now deals more Fire Damage.' }, { id: 'u2', en: 'Added Ice Nova.' }];
const terms = [{ en: 'Fireball', ja: 'ファイヤーボール', category: 'Skill Gems' }];
const translations = [{ id: 'u1', text: 'ファイヤーボールの火ダメージが増加' }, { id: 'u2', text: 'アイスノヴァを追加' }, { id: 'zz', text: 'stray' }];
const expected = { u1: 'ファイヤーボールの火ダメージが増加', u2: 'アイスノヴァを追加' };
const payload = { glossary: terms, items: [{ id: 'u1', text: units[0].en }, { id: 'u2', text: units[1].en }] };

/** A fetch that records the request and answers with the given status and JSON body. */
const fakeFetch = (status, body) => {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return { calls, fetchFn };
};

describe('translateOpenAI', () => {
  const input = { apiKey: 'sk-test', model: 'gpt-6.2-sol', units, terms };
  const ok = (content, extra = {}) => ({ choices: [{ finish_reason: 'stop', message: { content, refusal: null }, ...extra }] });

  it('asks Chat Completions for strict JSON and returns translations by id', async () => {
    const { calls, fetchFn } = fakeFetch(200, ok(JSON.stringify({ translations })));
    expect(await translateOpenAI(fetchFn, input)).toEqual(expected);
    const [{ url, headers, body }] = calls;
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(headers.authorization).toBe('Bearer sk-test');
    expect(body.model).toBe('gpt-6.2-sol');
    expect(body.messages[0]).toEqual({ role: 'developer', content: SYSTEM_PROMPT });
    expect(JSON.parse(body.messages[1].content)).toEqual(payload);
    expect(body.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true } });
    expect(body.response_format.json_schema.schema.additionalProperties).toBe(false);
  });

  it('throws a ProviderError with the status and the API message on an HTTP error', async () => {
    const { fetchFn } = fakeFetch(401, { error: { message: 'Incorrect API key provided', type: 'invalid_request_error' } });
    const error = await translateOpenAI(fetchFn, input).catch((e) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ provider: 'openai', status: 401, message: 'Incorrect API key provided' });
  });

  it('throws a readable error for a refusal, cut-off output or broken JSON', async () => {
    const run = (body) => translateOpenAI(fakeFetch(200, body).fetchFn, input);
    await expect(run({ choices: [{ finish_reason: 'stop', message: { content: null, refusal: 'no' } }] })).rejects.toThrow(/翻訳結果を読み取れませんでした.*refusal/);
    await expect(run(ok('{"translations":[{"id":"u1"', { finish_reason: 'length' }))).rejects.toThrow(/翻訳結果を読み取れませんでした.*length/);
    await expect(run(ok('not json'))).rejects.toThrow(/翻訳結果を読み取れませんでした/);
  });
});

describe('translateGemini', () => {
  const input = { apiKey: 'g-test', model: 'gemini-4-hydrogen', units, terms };
  const ok = (text, status = 'completed') => ({ status, steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text }] }] });

  it('asks the Interactions API for JSON, without storing, and returns translations by id', async () => {
    const { calls, fetchFn } = fakeFetch(200, ok(JSON.stringify({ translations })));
    expect(await translateGemini(fetchFn, input)).toEqual(expected);
    const [{ url, headers, body }] = calls;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(headers['x-goog-api-key']).toBe('g-test');
    expect(headers['Api-Revision']).toBe('2026-05-20');
    expect(body).toMatchObject({ model: 'gemini-4-hydrogen', system_instruction: SYSTEM_PROMPT, store: false });
    expect(JSON.parse(body.input)).toEqual(payload);
    expect(body.response_format).toMatchObject({ type: 'text', mime_type: 'application/json', schema: { type: 'object' } });
  });

  it('throws a ProviderError with the status and the API message on an HTTP error', async () => {
    const { fetchFn } = fakeFetch(429, { error: { code: 'quota_exceeded', message: 'You exceeded your daily quota' } });
    const error = await translateGemini(fetchFn, input).catch((e) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ provider: 'gemini', status: 429, message: 'You exceeded your daily quota' });
  });

  it('reports the invalid-key answer of the real API (400, wrapped in an array) as status 401', async () => {
    // Shape observed from generativelanguage.googleapis.com with a wrong key.
    const body = [{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }] } }];
    const error = await translateGemini(fakeFetch(400, body).fetchFn, input).catch((e) => e);
    expect(error).toMatchObject({ provider: 'gemini', status: 401, message: 'API key not valid. Please pass a valid API key.' });
  });

  it('keeps the status when the error body is not JSON', async () => {
    const error = await translateGemini(fakeFetch(503, 'upstream unavailable').fetchFn, input).catch((e) => e);
    expect(error).toMatchObject({ provider: 'gemini', status: 503 });
  });

  it('throws a readable error for an incomplete interaction or missing text', async () => {
    const run = (body) => translateGemini(fakeFetch(200, body).fetchFn, input);
    await expect(run(ok('{"translations":[', 'incomplete'))).rejects.toThrow(/翻訳結果を読み取れませんでした.*incomplete/);
    await expect(run({ status: 'completed', steps: [] })).rejects.toThrow(/翻訳結果を読み取れませんでした/);
  });
});
