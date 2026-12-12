// The gallery consumes an existing development build. Never write into a runtime.
import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ui = resolve(import.meta.dirname, '../dist/ui');
const output = resolve(import.meta.dirname, '../../.tools/ui-preview');
const shell = await readFile(resolve(ui, 'index.html'), 'utf8');
const styles = shell.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g);
const themePicker = shell.match(/<select id="atlas-theme"[^>]*>[\s\S]*?<\/select>/);
if (!styles || !themePicker) throw new Error('Rebuild the extension and check the production shell and Appearance panel.');
await mkdir(output, { recursive: true });
for (const name of ['fonts', 'themes', 'atlas.svg', 'site.svg', 'fonts.css', 'style.css', 'foundation.css']) {
  await cp(resolve(ui, name), resolve(output, name), { recursive: true, filter: path => !path.endsWith('.js') });
}
for (const name of ['foundation.css.map', 'style.css.map']) {
  const map = JSON.parse(await readFile(resolve(ui, name), 'utf8'));
  // The same repository-relative source names sit one level closer to the gallery.
  map.sourceRoot = '../../';
  await writeFile(resolve(output, name), JSON.stringify(map));
}
const page = await readFile(resolve(import.meta.dirname, 'index.html'), 'utf8');
await writeFile(resolve(output, 'index.html'), page.replace('<!-- styles -->', styles.join('\n'))
  .replace('<!-- theme -->', themePicker[0]));
await cp(resolve(import.meta.dirname, 'preview.css'), resolve(output, 'preview.css'));
await build({
  absWorkingDir: import.meta.dirname, entryPoints: ['frame.js', 'samples.js'], outdir: output,
  bundle: true, platform: 'browser', target: 'firefox140', loader: { '.html': 'text' },
  inject: ['./memory.js'],
});
console.log('Open the offline gallery in Firefox', pathToFileURL(resolve(output, 'index.html')).href);
