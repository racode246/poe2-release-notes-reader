import { describe, expect, it } from 'vitest';
import { fetchGlossary } from '../src/lib/poedb.js';

const pages = {
  'https://poe2db.tw/us/': '<script src="https://cdn.poe2db.tw/js/poedb_header.aaa111.js"></script>',
  'https://cdn.poe2db.tw/js/poedb_header.aaa111.js':
    "'autocomplete_us.json': 'autocomplete_us.111.json', 'autocompletecb_us.json': 'autocompletecb_us.abc.json', 'autocompletecb_jp.json': 'autocompletecb_jp.def.json',",
  'https://cdn.poe2db.tw/json/autocompletecb_us.abc.json': [{ label: 'Fireball', value: 'Fireball', desc: 'Skill Gems' }],
  'https://cdn.poe2db.tw/json/autocompletecb_jp.def.json': [{ label: 'ファイヤーボール', value: 'Fireball', desc: 'x' }],
  'https://poedb.tw/us/': '<script src="https://cdn.poedb.tw/js/poedb_header.bbb222.js"></script>',
  'https://cdn.poedb.tw/js/poedb_header.bbb222.js':
    "'autocomplete_us.json': 'autocomplete_us.123.json', 'autocomplete_jp.json': 'autocomplete_jp.456.json', 'autocompletecb_us.json': 'autocompletecb_us.zzz.json',",
  'https://cdn.poedb.tw/json/autocomplete_us.123.json': [
    { label: 'Fireball', value: 'Fireball', desc: 'Skill Gems' },
    { label: 'Headhunter', value: 'Headhunter', desc: 'Unique' },
  ],
  'https://cdn.poedb.tw/json/autocomplete_jp.456.json': [
    { label: 'ファイアボール', value: 'Fireball', desc: 'x' },
    { label: 'ヘッドハンター', value: 'Headhunter', desc: 'x' },
  ],
};

const fakeFetch = (overrides = {}) => async (url) => {
  const body = { ...pages, ...overrides }[url];
  if (body === undefined) return { ok: false, status: 404 };
  return { ok: true, status: 200, text: async () => body, json: async () => body };
};

describe('fetchGlossary', () => {
  it('prefers poe2db and fills gaps from poedb', async () => {
    const { glossary, errors } = await fetchGlossary(fakeFetch());
    expect(errors).toEqual([]);
    expect(glossary).toEqual({
      Fireball: { ja: 'ファイヤーボール', category: 'Skill Gems' },
      Headhunter: { ja: 'ヘッドハンター', category: 'PoE1: Unique' },
    });
  });

  it('keeps going and reports the error when one site fails', async () => {
    const { glossary, errors } = await fetchGlossary(fakeFetch({ 'https://poedb.tw/us/': undefined }));
    expect(Object.keys(glossary)).toEqual(['Fireball']);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/poedb\.tw.*404/);
  });
});
