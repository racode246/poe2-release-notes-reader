import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const out = 'dist';
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

// package.json is the one place the version is written.
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const manifest = { ...JSON.parse(await readFile('src/manifest.json', 'utf8')), version };

const common = { bundle: true, target: 'chrome120', logLevel: 'info', legalComments: 'none' };
await Promise.all([
  build({ ...common, entryPoints: ['src/background.js'], outfile: `${out}/background.js`, format: 'esm' }),
  build({ ...common, entryPoints: ['src/content/main.js'], outfile: `${out}/content.js`, format: 'iife', loader: { '.css': 'text' } }),
  build({ ...common, entryPoints: ['src/options.js'], outfile: `${out}/options.js`, format: 'iife' }),
  writeFile(`${out}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n'),
  cp('src/options.html', `${out}/options.html`),
  cp('src/icons', `${out}/icons`, { recursive: true }),
]);
