import Anthropic from '@anthropic-ai/sdk';
import { createMatcher } from './lib/glossary.js';
import { fetchGlossary } from './lib/poedb.js';
import { DEFAULT_MODEL } from './lib/models.js';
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
  const { apiKey = '', model = DEFAULT_MODEL } = await chrome.storage.local.get(['apiKey', 'model']);
  return { apiKey, model };
}

function describeError(error) {
  if (error instanceof Anthropic.AuthenticationError) return 'APIキーが無効です。設定を確認してください。';
  if (error instanceof Anthropic.PermissionDeniedError) return 'このAPIキーでは選択中のモデルを使えません。';
  if (error instanceof Anthropic.RateLimitError) return 'APIのレート制限に達しました。少し待ってから再開してください。';
  if (error instanceof Anthropic.APIConnectionError) return 'Claude APIに接続できませんでした。';
  if (error instanceof Anthropic.APIError) return `Claude APIエラー (${error.status}): ${error.message}`;
  return String(error?.message ?? error);
}

const handlers = {
  async status() {
    const { apiKey, model } = await getSettings();
    return { hasKey: Boolean(apiKey), model };
  },

  async glossaryStatus({ refresh }) {
    const { size, builtAt, errors } = await getGlossary(Boolean(refresh));
    return { size, builtAt, errors };
  },

  /** @param {{ units: import('./lib/doc.js').Unit[] }} message */
  async translate({ units }) {
    const { apiKey, model } = await getSettings();
    if (!apiKey) throw new Error('APIキーが設定されていません。');
    const glossary = await getGlossary();
    const terms = glossary.find(units.map((u) => u.en).join('\n'));
    // The key is the user's own and stays in this extension's storage; requests go only to the Claude API.
    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
    const translations = await translateChunk(client, { model, units, terms });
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
