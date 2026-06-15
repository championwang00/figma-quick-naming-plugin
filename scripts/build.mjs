import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
await mkdir(dist, { recursive: true });

await build({
  entryPoints: [resolve(root, 'src/code.js')],
  outfile: resolve(dist, 'code.js'),
  bundle: true,
  format: 'iife',
  target: 'es2017',
  logLevel: 'info',
});

const [template, tokens, icon] = await Promise.all([
  readFile(resolve(root, 'src/ui.html'), 'utf8'),
  readFile(resolve(root, 'src/tokens.css'), 'utf8'),
  readFile(resolve(root, 'assets/icon-1024.png')),
]);

const html = template
  .replace('__PLUGIN_TOKENS__', tokens)
  .replace('__ICON_DATA_URI__', `data:image/png;base64,${icon.toString('base64')}`);

await writeFile(resolve(dist, 'ui.html'), html);
