import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { dom, Node } from '../../support/ui-fixture.mjs';
import { initializeBookmarkEditor } from '../../../dist/lib/ui/components/bookmarks/bookmark-editor.js';
import { initializeBookmarkSync } from '../../../dist/lib/ui/components/bookmarks/bookmark-sync.js';
import { presentationCommand } from '../../../dist/lib/ui/presentation/presentation-client.js';
import { BookmarkSession } from '../../../dist/lib/ui/presentation/home-bookmarks.js';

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
  return { el, dialog, requests };
}

async function pagesDialog(t, togglePin = () => {}) {
  const { el, dialog } = await dialogs(t, 'bookmark-editor');
  document.createElement = tag => {
    const node = new Node(tag);
    if (tag === 'li') {
      const inputs = () => node.children.slice(0, 2).map(label => label.querySelector('input'));
      const find = node.querySelector.bind(node);
      node.querySelector = selector => selector.startsWith('[data-field=')
        ? inputs().find(i => selector.includes(i.dataset.field)) : find(selector);
      node.querySelectorAll = selector => selector === 'input' ? inputs()
        : selector === 'button' ? node.children.find(n => n.className?.includes('bookmark-row-actions')).children : [];
    }
    return node;
  };
  const repository = { load: async () => saved().bookmarks, save: async () => ({ type: 'FAILED' }) };
  const session = new BookmarkSession(repository, () => render());
  const editor = initializeBookmarkEditor(dialog, session, togglePin, () => {});
  const render = () => editor.render([site], [site.id], true);
  render(); await editor.open(site.id);
  const page = el('bookmark-pages').children[0];
  return { el, dialog, repository, session, name: page.querySelector('[data-field="label"]'), url: page.querySelector('[data-field="url"]') };
}

test('invalid bookmark pages point to their own field and keep edits through correction', async t => {
  const { el, dialog, name, url } = await pagesDialog(t);
  name.value = ' '; name.fire('input');
  url.value = 'bad-address'; url.fire('input');
  const save = el('save-bookmarks');
  save.click(); await setImmediate();
  assert.equal(document.activeElement, name);
  assert.equal(name.getAttribute('aria-invalid'), 'true');
  assert.match(name.getAttribute('aria-describedby'), /bookmark-page-error/);
  assert.match(el('bookmark-page-error').textContent, /name/i);
  name.value = 'Retained label'; name.fire('input');
  assert.equal(name.getAttribute('aria-invalid'), 'false');
  save.click(); await setImmediate();
  assert.equal(document.activeElement, url);
  assert.equal(url.getAttribute('aria-invalid'), 'true');
  assert.match(url.getAttribute('aria-describedby'), /bookmark-page-error/);
  assert.match(el('bookmark-page-error').textContent, /https/i);
  assert.equal(dialog.open, true);
  assert.equal(name.value, 'Retained label');
});

test('a pending refresh cannot leave Save pages editable, dismissible or repeatable', async t => {
  const { el, dialog, name, repository, session } = await pagesDialog(t);
  name.value = 'New draft'; name.fire('input');
  const refreshing = Promise.withResolvers(), saving = Promise.withResolvers();
  repository.load = () => refreshing.promise;
  let saves = 0;
  repository.save = () => { ++saves; return saving.promise; };
  const read = session.refresh();
  const save = el('save-bookmarks');
  save.focus(); save.click(); save.fire('click');
  assert.equal(name.disabled, true);
  assert.equal(save.getAttribute('aria-busy'), 'true');
  dialog.fire('cancel');
  assert.equal(dialog.open, true);
  refreshing.resolve(saved().bookmarks); await read; await setImmediate();
  assert.equal(saves, 1);
  saving.resolve({ type: 'FAILED' }); await setImmediate();
  assert.equal(name.value, 'New draft');
  assert.equal(dialog.open, true);
  assert.equal(save.disabled, false);
  assert.equal(save.getAttribute('aria-busy'), null);
  assert.equal(el('bookmark-status').getAttribute('role'), 'alert');
  assert.equal(session.dirty, true);
});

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

test('toolbar unpin discloses deletion before writing and disconnected shortcuts stay local', async t => {
  const toggles = [], warnings = [];
  const { el } = await pagesDialog(t, id => toggles.push(id));
  const pin = el('pin-bookmark-parent');
  window.confirm = text => { warnings.push(text); return false; };
  pin.click();
  await setImmediate();
  assert.match(warnings[0], /deletes its synced Firefox toolbar bookmarks.*Folders stay in Firefox/);
  assert.deepEqual(toggles, []);
  window.confirm = text => { warnings.push(text); return true; };
  pin.click();
  await setImmediate();
  assert.deepEqual(toggles, [site.id]);
  assert.equal(warnings.length, 2);

  const local = saved();
  local.sync.enabled = false;
  browser.runtime.sendMessage = async () => local;
  await presentationCommand({ kind: 'PRESENTATION_READ' });
  pin.click();
  await setImmediate();
  assert.deepEqual(toggles, [site.id, site.id]);
  assert.equal(warnings.length, 2);
});
