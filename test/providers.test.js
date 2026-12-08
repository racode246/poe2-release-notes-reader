import { describe, expect, it } from 'vitest';
import { PROVIDERS, readSettings } from '../src/lib/providers.js';

describe('readSettings', () => {
  it('defaults to Anthropic with its default model and no key', () => {
    expect(readSettings({})).toMatchObject({ provider: 'anthropic', apiKey: '', model: PROVIDERS.anthropic.defaultModel });
  });

  it('returns the key and model of the selected provider', () => {
    const stored = { provider: 'openai', apiKeys: { anthropic: 'a', openai: 'o' }, models: { openai: 'custom-model' } };
    expect(readSettings(stored)).toMatchObject({ provider: 'openai', apiKey: 'o', model: 'custom-model' });
    expect(readSettings({ ...stored, provider: 'gemini' })).toMatchObject({ provider: 'gemini', apiKey: '', model: PROVIDERS.gemini.defaultModel });
  });

  it('reads the settings saved before providers existed as Anthropic settings', () => {
    expect(readSettings({ apiKey: 'old', model: 'claude-haiku-5-5' })).toMatchObject({ provider: 'anthropic', apiKey: 'old', model: 'claude-haiku-5-5' });
  });

  it('falls back to Anthropic for an unknown provider', () => {
    expect(readSettings({ provider: 'nope' }).provider).toBe('anthropic');
  });
});
