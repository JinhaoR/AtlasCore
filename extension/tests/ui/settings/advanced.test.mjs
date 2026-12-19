import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { dom, Node } from '../../support/ui-fixture.mjs';
import { initializeJourneys } from '../../../dist/lib/ui/pages/settings/panels/journeys.js';
import { initializeDiagnosticsPanel } from '../../../dist/lib/ui/pages/settings/panels/diagnostics.js';

test('End Journey targets one tab, context and journey even when two websites match', t => {
  const { el } = dom(t), calls = [], root = el('journey-settings');
  const summary = new Node('summary');
  root.append(summary);
  const render = initializeJourneys(root, command => calls.push(command));
  const context = (tabId, id) => ({ tabId, contextId: 'session-' + id, journey: {
    id, rootHostname: 'root.example', phase: 'ACTIVE', hopCount: 1, maxHops: 5, expiresAt: 60_000,
  } });
  const a = context(5, 1), b = context(7, 2);
  const view = { controller: { status: 'READY' }, contexts: [a, b], pendingAccess: [], temporaryAccess: [] };
  const list = el('other-journeys');
  render(view, 1000, false);
  assert.equal(list.children.length, 2);
  const end = list.children[1].querySelector('button');
  assert.match(end.getAttribute('aria-label'), /root.example in tab 7/);
  end.focus();
  render(view, 2000, false);
  assert.equal(list.children[1].querySelector('button'), end);
  assert.equal(document.activeElement, end);
  end.click();
  assert.deepEqual(calls, [{ kind: 'CANCEL_JOURNEY', tabId: 7, contextId: 'session-2', journeyId: 2 }]);
  render(view, 2000, true);
  end.fire('click');
  render({ ...view, contexts: [a, context(7, 3)] }, 3000, false);
  end.fire('click');
  assert.equal(calls.length, 1);
  assert.equal(document.activeElement, summary);
  render(view, 60_000, false);
  assert.equal(list.hidden, true);
  assert.equal(list.children.length, 0);
  assert.equal(el('journey-status').textContent, '');
  render(null, 60_000, true);
  assert.match(el('journey-status').textContent, /could not be verified/);
});

test('diagnostic clearing stays scoped and requires deliberate selection of all tabs', async t => {
  const { el } = dom(t), calls = [], previous = globalThis.browser;
  t.after(() => { if (!previous) delete globalThis.browser; else globalThis.browser = previous; });
  globalThis.browser = { runtime: {
    getManifest: () => ({ version: 'test' }),
    async sendMessage(command) { calls.push(command); return { entries: [] }; },
  } };
  let tab = '17';
  const diagnostics = initializeDiagnosticsPanel(el('advanced-settings'), {
    visible: () => true, selected: () => tab, feedback: assert.fail,
  });
  el('diagnostics').open = true;
  el('diagnostic-scope').value = 'selected';
  const clear = el('clear-diagnostics');
  await diagnostics.refresh();
  clear.click();
  await setImmediate();
  tab = '';
  await diagnostics.refresh();
  assert.equal(clear.disabled, true);
  clear.fire('click');
  el('diagnostic-scope').value = 'all';
  await diagnostics.refresh();
  assert.equal(clear.textContent, 'Clear all logs');
  clear.click();
  await setImmediate();
  assert.deepEqual(calls.filter(c => c.kind === 'CLEAR_DIAGNOSTICS'), [
    { kind: 'CLEAR_DIAGNOSTICS', tabId: 17 }, { kind: 'CLEAR_DIAGNOSTICS', tabId: null },
  ]);
});