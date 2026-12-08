import { buildGlossary, mergeGlossaries } from './glossary.js';

/**
 * Both sites publish their search index as hashed JSON files, one per language. The hashed file
 * names are listed in the site's header script, whose own hashed URL is in the home page.
 * poe2db comes first: its names win over poedb (PoE1) names for the same English term.
 */
const SOURCES = [
  { home: 'https://poe2db.tw/us/', cdn: 'https://cdn.poe2db.tw/', index: 'autocompletecb', categoryPrefix: '' },
  { home: 'https://poedb.tw/us/', cdn: 'https://cdn.poedb.tw/', index: 'autocomplete', categoryPrefix: 'PoE1: ' },
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function get(fetchFn, url, as) {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res[as]();
}

async function fetchSource(fetchFn, { home, cdn, index, categoryPrefix }) {
  const html = await get(fetchFn, home, 'text');
  const header = html.match(new RegExp(`${escapeRe(cdn)}js/poedb_header\\.[0-9a-f]+\\.js`));
  if (!header) throw new Error(`${home} -> header script not found`);
  const script = await get(fetchFn, header[0], 'text');
  const file = (lang) => {
    const m = script.match(new RegExp(`\\b${index}_${lang}\\.[0-9a-f]+\\.json`));
    if (!m) throw new Error(`${home} -> ${index}_${lang} not listed`);
    return `${cdn}json/${m[0]}`;
  };
  const [us, jp] = await Promise.all([get(fetchFn, file('us'), 'json'), get(fetchFn, file('jp'), 'json')]);
  return buildGlossary(us, jp, categoryPrefix);
}

/**
 * @param {typeof fetch} fetchFn
 * @returns {Promise<{ glossary: import('./glossary.js').Glossary, errors: string[] }>}
 */
export async function fetchGlossary(fetchFn) {
  const results = await Promise.allSettled(SOURCES.map((source) => fetchSource(fetchFn, source)));
  let glossary = {};
  const errors = [];
  for (const result of results) {
    if (result.status === 'fulfilled') glossary = mergeGlossaries(glossary, result.value);
    else errors.push(String(result.reason?.message ?? result.reason));
  }
  return { glossary, errors };
}
