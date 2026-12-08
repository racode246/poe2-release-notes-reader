import { describe, expect, it } from 'vitest';
import { buildExport, EXPORT_FORMAT } from '../src/lib/export.js';
import { translationKey } from '../src/lib/storage-keys.js';

describe('buildExport', () => {
  it('collects every saved translation with its post id and content hash, and nothing else', () => {
    const content = { type: 'doc', content: [] };
    const key = translationKey(683, content);
    const stored = {
      [key]: { u1: 'ファイヤーボール', u2: '修正' },
      'tr:12:abc123': { u0: 'タイトル' },
      'tr:99:empty': {},
      apiKeys: { anthropic: 'secret' },
      glossary: { terms: {} },
    };
    const out = buildExport(stored, new Date('2026-12-08T03:00:00Z'));
    expect(out).toEqual({
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: '2026-12-08T03:00:00.000Z',
      posts: [
        { postId: '12', contentHash: 'abc123', translations: { u0: 'タイトル' } },
        { postId: '683', contentHash: key.split(':')[2], translations: { u1: 'ファイヤーボール', u2: '修正' } },
      ],
    });
    expect(JSON.stringify(out)).not.toContain('secret');
  });
});
