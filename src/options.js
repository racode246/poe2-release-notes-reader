import { buildExport } from './lib/export.js';
import { PROVIDERS, SETTINGS_KEYS, readSettings } from './lib/providers.js';
import { TRANSLATION_PREFIX } from './lib/storage-keys.js';

const $ = (id) => document.getElementById(id);

async function showGlossary(refresh) {
  $('glossary-status').textContent = '取得中…';
  const res = await chrome.runtime.sendMessage({ type: 'glossaryStatus', refresh });
  if (!res?.ok) {
    $('glossary-status').textContent = `取得に失敗しました: ${res?.error ?? '不明なエラー'}`;
    return;
  }
  const date = res.builtAt ? new Date(res.builtAt).toLocaleString('ja-JP') : '未保存';
  const warning = res.errors.length ? ` / 一部取得できず: ${res.errors.join('; ')}` : '';
  $('glossary-status').textContent = `${res.size.toLocaleString()} 語 (${date} 取得)${warning}`;
}

async function showCache() {
  const all = await chrome.storage.local.get(null);
  const count = Object.keys(all).filter((k) => k.startsWith(TRANSLATION_PREFIX)).length;
  $('cache-status').textContent = `${count} 件の記事の翻訳を保存中`;
}

async function init() {
  const stored = await chrome.storage.local.get([...SETTINGS_KEYS, 'autoOpen']);
  // Keys and models of every service are kept, so switching the service does not lose them.
  const { provider, apiKeys, models } = readSettings(stored);
  let shown = provider;

  /** Keep what is typed for the service on screen. */
  const remember = () => {
    apiKeys[shown] = $('api-key').value.trim();
    models[shown] = $('model').value.trim();
  };
  const show = (id) => {
    shown = id;
    const { label, keyUrl, keyPlaceholder, models: suggestions, defaultModel } = PROVIDERS[id];
    $('provider-name').textContent = label;
    $('key-link').href = keyUrl;
    $('api-key').placeholder = keyPlaceholder;
    $('api-key').value = apiKeys[id] ?? '';
    $('model').placeholder = defaultModel;
    $('model').value = models[id] || defaultModel;
    $('model-list').replaceChildren(...suggestions.map((model) => new Option(model, model)));
  };

  for (const [id, { label }] of Object.entries(PROVIDERS)) $('provider').append(new Option(label, id));
  $('provider').value = provider;
  $('provider').addEventListener('change', () => {
    remember();
    show($('provider').value);
  });
  show(provider);
  $('auto-open').checked = stored.autoOpen ?? true;

  $('save').addEventListener('click', async () => {
    remember();
    await chrome.storage.local.set({ provider: shown, apiKeys, models, autoOpen: $('auto-open').checked });
    // Settings of older versions now live in apiKeys / models.
    await chrome.storage.local.remove(['apiKey', 'model']);
    $('saved').textContent = '保存しました';
    setTimeout(() => ($('saved').textContent = ''), 2000);
  });
  $('refresh-glossary').addEventListener('click', () => showGlossary(true));
  $('export-cache').addEventListener('click', async () => {
    const data = buildExport(await chrome.storage.local.get(null));
    if (!data.posts.length) {
      $('cache-status').textContent = '書き出せる翻訳がありません';
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'poe2rn-translations.json' });
    link.click();
    URL.revokeObjectURL(url);
    $('cache-status').textContent = `${data.posts.length} 件の記事の翻訳を書き出しました`;
  });
  $('clear-cache').addEventListener('click', async () => {
    const all = await chrome.storage.local.get(null);
    await chrome.storage.local.remove(Object.keys(all).filter((k) => k.startsWith(TRANSLATION_PREFIX)));
    showCache();
  });

  showGlossary(false);
  showCache();
}

init();
