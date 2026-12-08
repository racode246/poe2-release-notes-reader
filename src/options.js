import { DEFAULT_MODEL, MODELS } from './lib/models.js';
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
  for (const model of MODELS) $('model').append(new Option(model, model));
  const { apiKey = '', model = DEFAULT_MODEL, autoOpen = true } = await chrome.storage.local.get(['apiKey', 'model', 'autoOpen']);
  $('api-key').value = apiKey;
  $('model').value = model;
  $('auto-open').checked = autoOpen;

  $('save').addEventListener('click', async () => {
    await chrome.storage.local.set({
      apiKey: $('api-key').value.trim(),
      model: $('model').value,
      autoOpen: $('auto-open').checked,
    });
    $('saved').textContent = '保存しました';
    setTimeout(() => ($('saved').textContent = ''), 2000);
  });
  $('refresh-glossary').addEventListener('click', () => showGlossary(true));
  $('clear-cache').addEventListener('click', async () => {
    const all = await chrome.storage.local.get(null);
    await chrome.storage.local.remove(Object.keys(all).filter((k) => k.startsWith(TRANSLATION_PREFIX)));
    showCache();
  });

  showGlossary(false);
  showCache();
}

init();
