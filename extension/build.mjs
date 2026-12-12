import { build } from 'esbuild';
import { mkdir, copyFile, cp, readFile, writeFile, rm, realpath, lstat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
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
// Both entry points load the same tokens, patterns and native controls before feature styles.
const foundation = await Promise.all(['foundation', 'controls'].map(name =>
  readFile(`src/ui/components/${name}.css`, 'utf8')));
await writeFile(`${outdir}/ui/foundation.css`, foundation.join('\n'));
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
await build({stdin:{contents:["import {savePresentation} from './src/ui/presentation/presentation-storage.ts';",...orbitalCode].join('\n'),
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
const css = await Promise.all(styles.map(name => readFile(resolve(uiRoot, `${name}.css`), 'utf8')));
css.push(await readFile('../themes/Oppenheimer/home.css','utf8'));
await writeFile(`${outdir}/ui/style.css`, css.join('\n'));
await cp('data', `${outdir}/data`, { recursive: true });
await verifyDistribution(outdir);
