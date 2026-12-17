import { cp, mkdir, mkdtempDisposable, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { cmd } from 'web-ext';
import { themeKey } from '../dist/lib/ui/theme/theme.js';

const extension = resolve(import.meta.dirname, '..');
const tools = resolve(extension, '../.tools');
await mkdir(tools, { recursive: true });
await using runtime = await mkdtempDisposable(join(tools, 'atlas-ui-'));
await cp(join(extension, 'dist'), runtime.path, { recursive: true });

// Firefox opens its first tab before web-ext installs the add-on. Open Home
// from the installation event in this copy only. Leave the real build intact.
const manifestPath = join(runtime.path, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.background.scripts.push('preview-home.js');
await writeFile(join(runtime.path, 'preview-home.js'), `
  browser.runtime.onInstalled.addListener(() => {
    localStorage.setItem(${JSON.stringify(themeKey)}, 'oppenheimer');
    browser.tabs.update({ url: browser.runtime.getURL(${JSON.stringify(manifest.options_ui.page)}) });
  });
`);
await writeFile(manifestPath, JSON.stringify(manifest));

// With no profile supplied web-ext creates a separate, temporary Firefox profile.
const runner = await cmd.run({
  sourceDir: runtime.path, startUrl: 'about:blank', noReload: true, noInput: true,
});
console.log('Close the preview Firefox window to finish. Reopen Preview Atlas.cmd for a fresh build.');
await new Promise(resolve => runner.registerCleanup(resolve));
