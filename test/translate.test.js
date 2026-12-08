import { describe, expect, it } from 'vitest';
import { chunkUnits } from '../src/lib/chunk.js';
import { translateChunk, SYSTEM_PROMPT } from '../src/lib/translate.js';

describe('chunkUnits', () => {
  it('packs units up to the character budget without splitting or dropping any', () => {
    const units = Array.from({ length: 10 }, (_, i) => ({ id: `u${i}`, en: 'x'.repeat(400) }));
    const chunks = chunkUnits(units, 1000);
    expect(chunks.map((c) => c.length)).toEqual([2, 2, 2, 2, 2]);
    expect(chunks.flat()).toEqual(units);
  });

  it('puts an oversized unit in its own chunk', () => {
    const chunks = chunkUnits([{ id: 'a', en: 'x'.repeat(5000) }, { id: 'b', en: 'y' }], 1000);
    expect(chunks.map((c) => c.map((u) => u.id))).toEqual([['a'], ['b']]);
  });
});

describe('translateChunk', () => {
  const units = [{ id: 'u1', en: 'Fireball now deals more Fire Damage.' }, { id: 'u2', en: 'Added Ice Nova.' }];
  const terms = [{ en: 'Fireball', ja: 'ファイヤーボール', category: 'Skill Gems' }];

  const fakeClient = (response) => {
    const calls = [];
    return {
      calls,
      beta: { messages: { parse: async (params) => (calls.push(params), response) } },
    };
  };

  it('sends units and glossary terms, and returns translations by id', async () => {
    const client = fakeClient({
      stop_reason: 'end_turn',
      parsed_output: { translations: [{ id: 'u1', text: 'ファイヤーボールの火ダメージが増加' }, { id: 'u2', text: 'アイスノヴァを追加' }, { id: 'zz', text: 'stray' }] },
    });
    const out = await translateChunk(client, { model: 'claude-opus-5-5', units, terms });
    expect(out).toEqual({ u1: 'ファイヤーボールの火ダメージが増加', u2: 'アイスノヴァを追加' });
    const [params] = client.calls;
    expect(params.model).toBe('claude-opus-5-5');
    expect(params.system).toBe(SYSTEM_PROMPT);
    const payload = JSON.parse(params.messages[0].content);
    expect(payload.glossary).toEqual(terms);
    expect(payload.items).toEqual([{ id: 'u1', text: units[0].en }, { id: 'u2', text: units[1].en }]);
  });

  it('throws a readable error when the SDK cannot parse the output (refusal, cut-off)', async () => {
    const failing = { beta: { messages: { parse: async () => { throw new Error('Failed to parse structured output: SyntaxError'); } } } };
    await expect(translateChunk(failing, { model: 'm', units, terms })).rejects.toThrow(/翻訳結果を読み取れませんでした/);
    await expect(translateChunk(fakeClient({ stop_reason: 'refusal', parsed_output: null }), { model: 'm', units, terms })).rejects.toThrow(/翻訳結果を読み取れませんでした.*refusal/);
  });

  it('passes API errors through unchanged', async () => {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const apiError = new Anthropic.APIError(401, { error: { message: 'bad key' } }, 'bad key', new Headers());
    const failing = { beta: { messages: { parse: async () => { throw apiError; } } } };
    await expect(translateChunk(failing, { model: 'm', units, terms })).rejects.toBe(apiError);
  });
});
