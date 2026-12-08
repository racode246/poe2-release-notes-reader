// Manual integration check (needs network): builds the glossary from the live poe2db / poedb
// sites and sends one chunk of the sample post through the real SDK to a local stand-in for
// the Claude API, printing the request the extension would send.
//   node scripts/check-live.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { chunkUnits } from '../src/lib/chunk.js';
import { allUnits, buildDoc } from '../src/lib/doc.js';
import { createMatcher } from '../src/lib/glossary.js';
import { fetchGlossary } from '../src/lib/poedb.js';
import { translateChunk } from '../src/lib/translate.js';

const { glossary, errors } = await fetchGlossary(fetch);
const names = Object.keys(glossary);
console.log('glossary terms:', names.length, '| errors:', errors);
console.log('poe1-only terms:', names.filter((n) => glossary[n].category.startsWith('PoE1')).length);
for (const term of ['Fireball', 'Divine Orb', 'Energy Shield', 'Headhunter']) console.log(' ', term, '->', glossary[term]);

const post = JSON.parse(readFileSync(new URL('../test/fixtures/sample-post.json', import.meta.url), 'utf8')).data;
const chunks = chunkUnits(allUnits(buildDoc(post.content)));
const units = chunks.find((c) => c.some((u) => u.en.startsWith('Fireball:')));
const terms = createMatcher(glossary)(units.map((u) => u.en).join('\n'));
console.log('chunks:', chunks.length, '| units in chunk:', units.length, '| terms in chunk:', terms.length);
console.log('sample terms:', terms.slice(0, 8).map((t) => `${t.en}=${t.ja}`).join(', '));

let seen;
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const json = JSON.parse(body);
    seen = { url: req.url, beta: req.headers['anthropic-beta'], key: req.headers.authorization, json };
    const items = JSON.parse(json.messages[0].content).items;
    const text = JSON.stringify({ translations: items.map((i) => ({ id: i.id, text: `訳:${i.text.slice(0, 10)}` })) });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: json.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }));
  });
}).listen(0);
const client = new Anthropic({ apiKey: 'test-key', baseURL: `http://127.0.0.1:${server.address().port}` });
const out = await translateChunk(client, { model: 'claude-opus-5-5', units, terms });
server.close();
console.log('request:', seen.url, '| anthropic-beta:', seen.beta, '| key sent:', seen.key === 'Bearer test-key');
console.log('body keys:', Object.keys(seen.json).join(','), '| fallbacks:', seen.json.fallbacks, '| output_config:', JSON.stringify(seen.json.output_config).slice(0, 200));
console.log('translated:', Object.keys(out).length, 'of', units.length);
