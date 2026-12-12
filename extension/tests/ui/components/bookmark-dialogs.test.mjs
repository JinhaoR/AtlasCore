import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { dom, Node } from '../../support/ui-fixture.mjs';
import { initializeBookmarkEditor } from '../../../dist/lib/ui/components/bookmarks/bookmark-editor.js';
import { initializeBookmarkSync } from '../../../dist/lib/ui/components/bookmarks/bookmark-sync.js';
import { presentationCommand } from '../../../dist/lib/ui/presentation/presentation-client.js';

const site = { id: 'host:reading.example', hostname: 'reading.example', hostnames: ['reading.example'], label: 'Reading' };
const saved = (labels = {}) => ({
  pins: [site.id], bookmarks: { value: null, revision: 1 },
  sync: { labels, enabled: true, scope: 'toolbar', issue: 'NONE', warnings: [] },
});

async function dialogs(t, id) {
  const { el } = dom(t), dialog = el(id), requests = [];
  const globals = { browser: globalThis.browser, Option: globalThis.Option };
  t.after(() => {
    for (const [key, value] of Object.entries(globals)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  globalThis.Option = Node;
  globalThis.browser = { runtime: { sendMessage(command) {
    if (command.kind === 'PRESENTATION_READ') return saved();
    const request = Promise.withResolvers();
    requests.push({ ...request, command });
    return request.promise;
  } } };
  await presentationCommand({ kind: 'PRESENTATION_READ' });
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  for (const id of ['save-bookmark-label', 'bookmark-label', 'bookmark-label-status', 'bookmark-sync-feedback', 'bookmark-sync-status', 'disconnect-bookmark-sync']) {
    const node = el(id);
    node.removeAttribute = key => { delete node.attrs[key]; };
  }
  return { el, dialog, requests };
}

test('shortcut saves lock the submitted value, retain a rejected edit and clear the dirty state only on acknowledgement', async t => {
  const { el, dialog, requests } = await dialogs(t, 'bookmark-editor');
  const session = { saved: saved().bookmarks, parentId: site.id, draft: [], edit() {}, discard() {} };
  const editor = initializeBookmarkEditor(dialog, session, () => {}, () => {});
  const name = el('bookmark-label'), save = el('save-bookmark-label'), status = el('bookmark-label-status');
  editor.render([site], [site.id], true);
  await editor.open(site.id);
  name.value = '  ';
  name.fire('input');
  save.click();
  assert.equal(name.getAttribute('aria-invalid'), 'true');
  assert.equal(document.activeElement, name);
  assert.equal(requests.length, 0);

  name.value = 'Reading desk';
  name.fire('input');
  save.click();
  save.click();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].command.label, name.value);
  assert.equal(name.disabled, true);
  assert.equal(save.getAttribute('aria-busy'), 'true');
  assert.equal(el('cancel-bookmarks').disabled, true);
  requests[0].resolve({ error: 'CONFLICT' });
  await setImmediate();
  assert.equal(status.getAttribute('role'), 'alert');
  assert.equal(name.disabled, false);
  assert.equal(name.value, 'Reading desk');
  window.confirm = () => false;
  dialog.fire('cancel');
  assert.equal(dialog.open, true);

  save.click();
  requests[1].resolve(saved({ [site.id]: name.value }));
  await setImmediate();
  assert.match(status.textContent, /name saved/);
  assert.equal(save.getAttribute('aria-busy'), null);
  dialog.fire('cancel');
  assert.equal(dialog.open, false);
});

test('failed bookmark operations keep the external opener for Escape and block duplicate clicks', async t => {
  const { el, dialog, requests } = await dialogs(t, 'bookmark-sync-dialog');
  const trigger = el('settings-connect-bookmarks'), disconnect = el('disconnect-bookmark-sync');
  dialog.querySelectorAll = selector => selector === 'button' ? [disconnect, el('close-bookmark-sync')] : [];
  initializeBookmarkSync(dialog, trigger, el('bookmark-sync-warning'), () => {}).render();
  trigger.focus();
  trigger.click();
  disconnect.focus();
  disconnect.click();
  disconnect.click();
  assert.equal(requests.length, 1);
  assert.equal(disconnect.getAttribute('aria-busy'), 'true');
  assert.equal(el('close-bookmark-sync').disabled, true);
  dialog.fire('cancel');
  assert.equal(dialog.open, true);
  requests[0].reject(new Error('Unavailable'));
  await setImmediate();
  assert.equal(disconnect.disabled, false);
  assert.equal(el('bookmark-sync-feedback').getAttribute('role'), 'alert');
  dialog.fire('cancel');
  assert.equal(dialog.open, false);
  assert.equal(document.activeElement, trigger);
});
