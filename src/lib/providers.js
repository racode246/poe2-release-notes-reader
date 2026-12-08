/**
 * Translation providers the user can pick, and how their settings are stored.
 * No SDK imports: the options page loads this file too.
 *
 * @typedef {'anthropic' | 'openai' | 'gemini'} ProviderId
 * @typedef {{ label: string, keyUrl: string, keyPlaceholder: string, models: string[], defaultModel: string }} Provider
 */

/** @type {Record<ProviderId, Provider>} */
export const PROVIDERS = {
  anthropic: {
    label: 'Claude (Anthropic)',
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyPlaceholder: 'sk-ant-...',
    models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
    defaultModel: 'claude-opus-5-5',
  },
  openai: {
    label: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-...',
    models: ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna'],
    defaultModel: 'gpt-6.2-sol',
  },
  gemini: {
    label: 'Gemini (Google)',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'Gemini API キー',
    models: ['gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    defaultModel: 'gemini-4-hydrogen',
  },
};

export const DEFAULT_PROVIDER = 'anthropic';

/** Storage keys read by `readSettings`. `apiKey` / `model` are the Anthropic settings of older versions. */
export const SETTINGS_KEYS = ['provider', 'apiKeys', 'models', 'apiKey', 'model'];

/**
 * @param {Record<string, any>} stored what chrome.storage.local holds under SETTINGS_KEYS
 * @returns {{ provider: ProviderId, apiKeys: Record<string, string>, models: Record<string, string>, apiKey: string, model: string }}
 *   `apiKey` and `model` are those of the selected provider
 */
export function readSettings(stored) {
  const provider = stored.provider in PROVIDERS ? stored.provider : DEFAULT_PROVIDER;
  const apiKeys = { anthropic: stored.apiKey ?? '', ...stored.apiKeys };
  const models = { ...(stored.model ? { anthropic: stored.model } : {}), ...stored.models };
  return {
    provider,
    apiKeys,
    models,
    apiKey: apiKeys[provider] ?? '',
    model: models[provider] || PROVIDERS[provider].defaultModel,
  };
}
