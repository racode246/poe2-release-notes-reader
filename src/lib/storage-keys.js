/** chrome.storage.local key prefix of saved translations: `tr:<postId>:<contentHash>`. */
export const TRANSLATION_PREFIX = 'tr:';

/** Small stable hash (FNV-1a) so an edited post gets a fresh translation. */
export function contentHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

export const translationKey = (postId, content) => `${TRANSLATION_PREFIX}${postId}:${contentHash(JSON.stringify(content))}`;
