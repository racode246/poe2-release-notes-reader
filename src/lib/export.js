import { TRANSLATION_PREFIX } from './storage-keys.js';

export const EXPORT_FORMAT = 'poe2rn-translations';

/**
 * The saved translations as one JSON document, for use outside the extension.
 * Only `tr:<postId>:<contentHash>` entries are read: settings and API keys never leave.
 *
 * @param {Record<string, any>} stored everything in chrome.storage.local
 * @param {Date} [now]
 * @returns {{ format: string, version: 1, exportedAt: string, posts: { postId: string, contentHash: string, translations: Record<string, string> }[] }}
 */
export function buildExport(stored, now = new Date()) {
  const posts = [];
  for (const [key, translations] of Object.entries(stored)) {
    if (!key.startsWith(TRANSLATION_PREFIX)) continue;
    const [postId, contentHash] = key.slice(TRANSLATION_PREFIX.length).split(':');
    if (!postId || !contentHash || !translations || !Object.keys(translations).length) continue;
    posts.push({ postId, contentHash, translations });
  }
  posts.sort((a, b) => Number(a.postId) - Number(b.postId) || a.contentHash.localeCompare(b.contentHash));
  return { format: EXPORT_FORMAT, version: 1, exportedAt: now.toISOString(), posts };
}
