import Anthropic from '@anthropic-ai/sdk';
import { createMatcher } from './lib/glossary.js';
import { fetchGlossary } from './lib/poedb.js';
import { PROVIDERS, SETTINGS_KEYS, readSettings } from './lib/providers.js';
import { ProviderError } from './lib/translate-common.js';
import { translateGemini, translateOpenAI } from './lib/translate-http.js';
import { translateChunk } from './lib/translate.js';

const GLOSSARY_KEY = 'glossary';
const GLOSSARY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** @type {Promise<{ find: ReturnType<typeof createMatcher>, size: number, builtAt: number, errors: string[] }> | null} */
let glossaryPromise = null;

async function loadGlossary(forceRefresh) {
  const stored = (await chrome.storage.local.get(GLOSSARY_KEY))[GLOSSARY_KEY];
  const fresh = stored && Date.now() - stored.builtAt < GLOSSARY_MAX_AGE_MS;
  let record = stored;
  let errors = [];
  if (forceRefresh || !fresh) {
    const fetched = await fetchGlossary(fetch);
    errors = fetched.errors;
    if (!errors.length) {
      record = { builtAt: Date.now(), terms: fetched.glossary };
      await chrome.storage.local.set({ [GLOSSARY_KEY]: record });
    } else if (!stored) {
      // Partial or empty result: usable now, but never saved, so the next load fetches again.
      record = { builtAt: 0, terms: fetched.glossary };
    }
  }
  return { find: createMatcher(record.terms), size: Object.keys(record.terms).length, builtAt: record.builtAt, errors, complete: !errors.length };
}

function getGlossary(forceRefresh = false) {
  if (forceRefresh || !glossaryPromise) {
    const loading = loadGlossary(forceRefresh).then(
      (loaded) => {
        // Do not keep an incomplete glossary in memory either: retry on the next request.
        if (!loaded.complete && glossaryPromise === loading) glossaryPromise = null;
        return loaded;
      },
      (error) => {
        if (glossaryPromise === loading) glossaryPromise = null;
        throw error;
      },
    );
    glossaryPromise = loading;
  }
  return glossaryPromise;
}

async function getSettings() {
  return readSettings(await chrome.storage.local.get(SETTINGS_KEYS));
}

/** @type {Record<import('./lib/providers.js').ProviderId, (input: { apiKey: string, model: string, units: any[], terms: any[] }) => Promise<Record<string, string>>>} */
const translators = {
  anthropic: ({ apiKey, ...input }) => translateChunk(new Anthropic({ apiKey, dangerouslyAllowBrowser: true }), input),
  openai: (input) => translateOpenAI(fetch, input),
  gemini: (input) => translateGemini(fetch, input),
};

const INVALID_KEY = 'APIキーが無効です。設定を確認してください。';
const FORBIDDEN = 'このAPIキーでは選択中のモデルを使えません。';
const RATE_LIMIT = 'APIのレート制限に達しました。少し待ってから再開してください。';

function describeError(error) {
  if (error instanceof Anthropic.AuthenticationError) return INVALID_KEY;
  if (error instanceof Anthropic.PermissionDeniedError) return FORBIDDEN;
  if (error instanceof Anthropic.RateLimitError) return RATE_LIMIT;
  if (error instanceof Anthropic.APIConnectionError) return 'Claude APIに接続できませんでした。';
  if (error instanceof Anthropic.APIError) return `Claude APIエラー (${error.status}): ${error.message}`;
  if (error instanceof ProviderError) {
    const label = PROVIDERS[error.provider].label;
    if (error.status === 0) return `${label} のAPIに接続できませんでした。`;
    if (error.status === 401) return INVALID_KEY;
    if (error.status === 403) return FORBIDDEN;
    if (error.status === 404) return `モデルが見つかりません。設定のモデル名を確認してください。(${error.message})`;
    // 429 covers both "too fast" and "quota or balance used up": the API's own message says which.
    if (error.status === 429) return `APIのレート制限または利用上限に達しました: ${error.message}`;
    return `${label} APIエラー (${error.status}): ${error.message}`;
  }
  return String(error?.message ?? error);
}

const handlers = {
  async status() {
    const { provider, apiKey, model } = await getSettings();
    return { hasKey: Boolean(apiKey), provider, providerLabel: PROVIDERS[provider].label, model };
  },

  async glossaryStatus({ refresh }) {
    const { size, builtAt, errors } = await getGlossary(Boolean(refresh));
    return { size, builtAt, errors };
  },

  /** @param {{ units: import('./lib/doc.js').Unit[] }} message */
  async translate({ units }) {
    const { provider, apiKey, model } = await getSettings();
    if (!apiKey) throw new Error('APIキーが設定されていません。');
    const glossary = await getGlossary();
    const terms = glossary.find(units.map((u) => u.en).join('\n'));
    // The key is the user's own and stays in this extension's storage; it goes only to the selected provider's API.
    const translations = await translators[provider]({ apiKey, model, units, terms });
    return { translations, termCount: terms.length };
  },

  async openOptions() {
    await chrome.runtime.openOptionsPage();
    return {};
  },
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler) return false;
  handler(message).then(
    (result) => sendResponse({ ok: true, ...result }),
    (error) => sendResponse({ ok: false, error: describeError(error) }),
  );
  return true;
});

// The toolbar icon opens the settings (the reader itself lives on the release-note pages).
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
