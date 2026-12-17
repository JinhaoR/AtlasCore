import { build } from 'esbuild';
import { mkdir, copyFile, cp, readFile, writeFile, rm, realpath, lstat } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { uiText } from './dist/lib/ui/ui-text.js';
import { themeIds } from './dist/lib/ui/theme/theme.js';
import { orbitalSources } from './scripts/oppenheimer-sources.mjs';
import { verifyBundledFeed, verifyDistribution } from './scripts/verify-bundle.mjs';

const release = process.argv.slice(2);
if (release.length > 1 || (release.length === 1 && release[0] !== '--release')) throw new Error('Unknown build option');
const { version } = JSON.parse(await readFile('manifest.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid release version');
const outdir = release.length ? `release/${version}/addon` : 'dist';
await verifyBundledFeed('.');
await mkdir(outdir, { recursive: true });
await build({
  entryPoints: { background: 'src/background/main.ts', 'ui/main': 'src/ui/main.ts', 'ui/startup': 'src/ui/startup.ts', 'ui/theme-startup': 'src/ui/theme-startup.ts', 'ui/popup': 'src/ui/pages/popup/popup.ts', 'journey-indicator': 'src/content/journey-indicator.ts' },
  outdir, bundle: true, platform: 'browser', format: 'iife', target: 'firefox140',
  // Maps are local development artifacts; neither maps nor bundles contain user data.
  sourcemap: !release.length,
});
await copyFile('manifest.json', `${outdir}/manifest.json`);
await copyFile('THIRD-PARTY-NOTICES.txt', `${outdir}/THIRD-PARTY-NOTICES.txt`);
for (const name of ['atlas.svg', 'site.svg']) await copyFile(`src/ui/assets/${name}`, `${outdir}/ui/${name}`);
// Source map v3 encodes signed deltas in base64, five bits per digit.
function vlq(delta) {
  let value = 2 * Math.abs(delta) + Number(delta < 0), encoded = '';
  do {
    const digit = (value & 31) | (value >= 32 ? 32 : 0);
    encoded += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[digit];
    value >>>= 5;
  } while (value);
  return encoded;
}

// Keep the CSS verbatim, including order, whitespace and asset URLs. Each
// source starts on a new line. Inside a line both columns advance together.
async function writeStyles(file, paths) {
  const output = `${outdir}/ui/${file}`;
  const sourcesContent = await Promise.all(paths.map(path => readFile(path, 'utf8')));
  let css = sourcesContent.join('\n');
  if (!release.length) {
    const lines = [];
    let lastSource = 0, lastLine = 0, lastColumn = 0;
    for (const [source, text] of sourcesContent.entries()) {
      for (const [line, content] of text.split(/\r\n?|\n/).entries()) {
        const start = [0, source - lastSource, line - lastLine, -lastColumn].map(vlq).join('');
        lines.push(start + ',CAAC'.repeat(content.length)); // +1 generated and original UTF-16 column
        lastSource = source;
        lastLine = line;
        lastColumn = content.length;
      }
    }
    const sources = paths.map(path => relative('..', path).replaceAll('\\', '/'));
    await writeFile(`${output}.map`, JSON.stringify({
      version: 3, file, sourceRoot: '../../../', sources, sourcesContent, names: [], mappings: lines.join(';'),
    }));
    css += `\n/*# sourceMappingURL=${file}.map */\n`;
  }
  await writeFile(output, css);
}

// Both entry points load the same tokens, patterns and native controls before feature styles.
await writeStyles('foundation.css', ['src/ui/components/foundation.css', 'src/ui/components/controls.css']);
for (const name of ['popup.html', 'popup.css']) await copyFile(`src/ui/pages/popup/${name}`, `${outdir}/ui/${name}`);
// Source ownership is independent of Firefox's stable runtime asset URLs.
// Remove only this generated subtree so retired artwork cannot survive rebuilds.
const themeOutput = resolve(outdir, 'ui/themes');
await mkdir(themeOutput, { recursive: true });
if ((await lstat(themeOutput)).isSymbolicLink() || await realpath(themeOutput) !== themeOutput
  || await realpath(resolve(outdir)) !== resolve(outdir)) throw new Error('Invalid theme output directory');
await rm(themeOutput, { recursive: true });
await mkdir(themeOutput);
await copyFile('../themes/ARTWORK.md', `${themeOutput}/ARTWORK.md`);
await copyFile('../themes/shared/fonts.css', `${outdir}/ui/fonts.css`);
await cp('../themes/shared/fonts', `${outdir}/ui/fonts`, { recursive: true });
for (const id of themeIds) {
  const folder=id==='oppenheimer' ? 'Oppenheimer' : id;
  await copyFile(`../themes/${folder}/theme.css`, `${themeOutput}/${id}.css`);
  await cp(`../themes/${folder}/assets`, `${themeOutput}/${id}`, { recursive: true });
}
const orbitalCode=await Promise.all(orbitalSources.map(path=>readFile(resolve('..',path),'utf8')));
await build({stdin:{contents:["import {savePresentation} from './src/ui/presentation/presentation-storage.ts';",
  "import {mountHomeArt} from '../themes/Oppenheimer/layers/home-art.js';",...orbitalCode].join('\n'),
  resolveDir:resolve('.'),sourcefile:'oppenheimer-home.js'},outfile:`${themeOutput}/oppenheimer/home.js`,
  bundle:true,platform:'browser',format:'iife',target:'firefox140'});
// The static shell is complete before Firefox starts. Feature markup and CSS
// live beside their TypeScript; no runtime includes or stylesheet requests.
async function assembleHtml(file, parents = []) {
  if (parents.includes(file)) throw new Error(`Circular HTML include: ${file}`);
  const source = await readFile(file, 'utf8');
  const pieces = source.split(/<!-- include: ([\w./-]+\.html) -->/g);
  return (await Promise.all(pieces.map((piece, index) => index % 2 === 0 ? piece
    : assembleHtml(resolve(dirname(file), piece), [...parents, file])))).join('');
}
const uiRoot = resolve('src/ui');
const html = await assembleHtml(resolve(uiRoot, 'app/shell.html'));
if (html.includes('<!-- include:')) throw new Error('Unresolved UI markup include');
const escape = value => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
await writeFile(`${outdir}/ui/index.html`, html.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!Object.hasOwn(uiText, key)) throw new Error(`Unknown interface text: ${key}`);
  return escape(uiText[key]);
}));
const styles = [
  'app/shell', 'app/top-navigation', 'app/setup',
  'components/icon/icon', 'components/site-mark/site-mark', 'components/search-results',
  'pages/home/home', 'pages/home/search', 'pages/home/compass', 'pages/home/pin-chooser',
  'components/bookmarks/bookmark-editor', 'components/bookmarks/bookmark-sync',
  'pages/access/access', 'pages/sites/site-directory', 'pages/sites/category-grid', 'pages/sites/site-row',
  'pages/sites/site-details', 'pages/sites/site-editor', 'components/destination-change/destination-change',
  'pages/sites/site-review', 'pages/sites/draft-problem', 'pages/sites/pending-changes',
  'pages/vault/vault', 'pages/settings/settings',
  'pages/settings/panels/waiting-times', 'pages/settings/panels/diagnostics',
  'components/icon-picker/icon-picker', 'components/action-menu/action-menu',
];
await writeStyles('style.css', [...styles.map(name => `src/ui/${name}.css`), '../themes/Oppenheimer/home.css']);
await cp('data', `${outdir}/data`, { recursive: true });
await verifyDistribution(outdir);
