import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { dom } from '../../support/ui-fixture.mjs';
import { initializeWaitingTimes } from '../../../dist/lib/ui/pages/settings/panels/waiting-times.js';
import { timingFields } from '../../../dist/lib/ui/pages/settings/settings-model.js';

function setup(t) {
  const { el } = dom(t), calls = [], opened = [];
  const previous = globalThis.Option;
  globalThis.Option = class { constructor(label, value) { this.label = label; this.value = value; } };
  t.after(() => { if (!previous) delete globalThis.Option; else globalThis.Option = previous; });
  for (const { id } of timingFields) {
    const input = el(id), units = el(id + '-unit');
    input.setCustomValidity = error => { input.validationMessage = error; };
    units.options = [];
    units.add = option => units.options.push(option);
  }
  const configuration = {
    accessTiming: { waitMs: 30_000, confirmationWindowMs: 61_002, grantDurationMs: 3_600_000 },
    vaultTiming: { waitMs: 86_400_000, confirmationWindowMs: 86_400_000 },
    journeyLimits: { lifetimeMs: 35_003, maxHops: 4 },
  };
  const state = { configuration, configurationRevision: 7, vaultState: { changes: [{ id: 1, kind: 'SITE' }] } };
  const showGroup = group => {
    el('timing-settings').hidden = group !== 'settings';
    el('advanced-settings').hidden = group !== 'journey';
    el('journey-settings').open = group === 'journey';
  };
  const panel = initializeWaitingTimes(el('settings-workspace'), {
    snapshot: () => state,
    send(command) { const call = Promise.withResolvers(); calls.push({ command, ...call }); return call.promise; },
    openVault: () => opened.push('vault'), showGroup,
  });
  const switchTo = group => { showGroup(group); panel.render(false, 10); };
  const edit = (name, value) => {
    el(name).value = value;
    el(name.startsWith('journey-') ? 'journey-form' : 'settings-form').fire('input');
  };
  function acknowledge(index, id) {
    const { command, resolve } = calls[index];
    state.vaultState.changes = [state.vaultState.changes[0], { id, kind: 'SETTINGS',
      candidateConfiguration: command.candidateConfiguration, readyAt: 100, confirmBy: 200 }];
    panel.render(false, 10);
    resolve({ result: { type: 'COMMITTED', referenceId: id } });
  }
  switchTo('settings');
  return { el, panel, state, calls, opened, switchTo, edit, acknowledge };
}

test('direct protected save keeps committed values, shares Vault with sites and fences rapid clicks', async t => {
  const { el, calls, opened, edit, state, acknowledge, panel } = setup(t);
  assert.equal(el('settings-actions').hidden, true);
  assert.equal(el('vault-wait-unit').options[3].label, 'day');
  edit('vault-wait-unit', 'hours'); edit('vault-wait', '24');
  assert.equal(el('settings-actions').hidden, true);
  edit('vault-wait', '2');
  assert.equal(el('vault-wait-unit').options[2].label, 'hours');
  assert.equal(el('settings-actions').hidden, false);
  assert.match(el('settings-message').textContent, /1 day/);
  el('journey-hops').value = '999';
  el('settings-form').fire('submit');
  el('settings-form').fire('submit');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].command, { kind: 'PROPOSE_SETTINGS', baseConfigurationRevision: 7, candidateConfiguration: {
    ...state.configuration, vaultTiming: { ...state.configuration.vaultTiming, waitMs: 7_200_000 },
  } });
  assert.equal(el('propose-settings').disabled, true);
  assert.equal(el('settings-vault').hidden, true);
  acknowledge(0, 9); await setImmediate();
  assert.equal(el('settings-vault').hidden, false);
  assert.equal(el('settings-actions').hidden, true);
  assert.match(el('active-vault-wait').textContent, /1 day/);
  assert.deepEqual(opened, []);
  el('settings-vault').click();
  assert.deepEqual(opened, ['vault']);
  panel.render(false, 100);
  assert.match(el('settings-message').textContent, /confirm in Vault by/);
  panel.render(false, 200);
  assert.equal(el('settings-notice').hidden, true);
  assert.equal(el('vault-wait').value, '1');
  assert.equal(el('vault-wait-unit').value, 'days');
  assert.equal(state.configuration.vaultTiming.waitMs, 86_400_000);
});

test('hidden invalid Journey fields preserve the edit and provide a return path without submitting it', t => {
  const { el, switchTo, edit, calls, panel } = setup(t);
  switchTo('journey');
  edit('journey-hops', '0');
  assert.equal(el('journey-hops').getAttribute('aria-invalid'), 'true');
  el('journey-settings').open = false;
  el('journey-settings').fire('toggle');
  assert.equal(el('settings-unsaved').hidden, false);
  switchTo('settings');
  assert.equal(el('vault-wait').disabled, true);
  el('settings-form').fire('submit');
  el('journey-form').fire('submit');
  assert.equal(calls.length, 0);
  el('settings-resume').click();
  assert.equal(el('journey-settings').open, true);
  assert.equal(document.activeElement, el('journey-hops'));
  el('discard-journey').click();
  panel.render(false, 20);
  assert.equal(el('journey-hops').value, '4');
  assert.equal(el('vault-wait').disabled, false);
  assert.equal(el('journey-actions').hidden, true);
});

test('replacing protected settings retains the other proposed terms and requires the same proposal ID', async t => {
  const { el, switchTo, edit, state, calls, panel, acknowledge } = setup(t);
  switchTo('journey');
  edit('journey-hops', '5'); el('journey-form').fire('submit');
  acknowledge(0, 10); await setImmediate();
  switchTo('settings');
  panel.editPending(10);
  assert.equal(el('journey-settings').open, true);
  assert.equal(document.activeElement, el('journey-hops'));
  switchTo('settings');
  edit('access-window', '78.321');
  assert.match(el('settings-message').textContent, /restarts.*1 day.*Maximum steps.*5 steps/);
  el('settings-form').fire('submit');
  assert.equal(calls[1].command.replaceId, 10);
  assert.equal(calls[1].command.candidateConfiguration.journeyLimits.maxHops, 5);
  assert.equal(calls[1].command.candidateConfiguration.accessTiming.confirmationWindowMs, 78_321);
  calls[1].resolve({ result: { type: 'BLOCKED', reason: 'WRITE_FAILED' } });
  await setImmediate();
  assert.equal(el('access-window').value, '78.321');
  assert.equal(el('settings-actions').hidden, false);
  assert.equal(el('propose-settings').disabled, false);
  state.vaultState.changes.pop();
  panel.render(false, 40);
  assert.equal(el('propose-settings').disabled, true);
  el('settings-form').fire('submit');
  assert.equal(calls.length, 2);
  assert.equal(el('access-window').value, '78.321');
  el('discard-settings').click();
  assert.equal(el('access-window').value, '61.002');
});

test('unknown outcome keeps fields and cannot replay over a newly observed settings change', async t => {
  const { el, state, calls, panel, edit } = setup(t);
  edit('access-wait', '90');
  el('settings-form').fire('submit');
  calls[0].resolve(undefined);
  await setImmediate();
  assert.equal(el('access-wait').value, '90');
  assert.match(el('settings-message').textContent, /could not be verified/);
  assert.equal(el('propose-settings').disabled, true);
  el('settings-form').fire('submit');
  assert.equal(calls.length, 1);
  state.vaultState.changes.push({ id: 19, kind: 'SETTINGS', candidateConfiguration: calls[0].command.candidateConfiguration, readyAt: 100, confirmBy: 200 });
  panel.render(false, 50);
  assert.equal(el('settings-actions').hidden, true);
  assert.equal(el('settings-vault').hidden, false);
  assert.equal(el('propose-settings').disabled, true);
  el('settings-form').fire('submit');
  assert.equal(calls.length, 1);
});

test('a COMMIT_UNKNOWN result stays locked through housekeeping until a verified matching read', async t => {
  const { el, state, calls, panel, edit } = setup(t);
  edit('vault-window', '2');
  el('settings-form').fire('submit');
  calls[0].resolve({ result: { type: 'BLOCKED', reason: 'COMMIT_UNKNOWN' } });
  await setImmediate();
  assert.match(el('settings-message').textContent, /could not be verified/);
  state.vaultState.changes.push({ id: 21, kind: 'SETTINGS', candidateConfiguration: calls[0].command.candidateConfiguration, readyAt: 100, confirmBy: 200 });
  panel.render(false, 50, false);
  assert.equal(el('settings-actions').hidden, false);
  assert.equal(el('propose-settings').disabled, true);
  panel.render(false, 50, true);
  assert.equal(el('settings-actions').hidden, true);
  assert.equal(el('settings-vault').hidden, false);
  assert.equal(calls.length, 1);
});
