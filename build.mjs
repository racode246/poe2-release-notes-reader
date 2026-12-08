import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

const out = 'dist';
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const common = { bundle: true, target: 'chrome120', logLevel: 'info', legalComments: 'none' };
await Promise.all([
  build({ ...common, entryPoints: ['src/background.js'], outfile: `${out}/background.js`, format: 'esm' }),
  build({ ...common, entryPoints: ['src/content/main.js'], outfile: `${out}/content.js`, format: 'iife', loader: { '.css': 'text' } }),
  build({ ...common, entryPoints: ['src/options.js'], outfile: `${out}/options.js`, format: 'iife' }),
  cp('src/manifest.json', `${out}/manifest.json`),
  cp('src/options.html', `${out}/options.html`),
]);
