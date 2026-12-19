import test from 'node:test';
import assert from 'node:assert/strict';
import { compileManagedBlacklist } from '@atlas/core';
import { decisions, readyCount } from '../dist/lib/ui/pages/vault/vault-presentation.js';
import { initializeVault } from '../dist/lib/ui/pages/vault/vault.js';
import { dom } from './support/ui-fixture.mjs';
import { fixture, configuration, policy } from './support/fixture.mjs';

const site = host => ({ kind:'PROPOSE_SITE', basePolicyRevision:0,
  candidatePolicy:{...policy, whitelist:[...policy.whitelist, host]}, scopeHostnames:[host], submissionId:host.replace('.', '-') });

test('Firefox forwards exactly the reviewed sites once, preserving later changes and settings', async t => {
  const { firefox, clock, controller, repository } = await fixture(t);
  const items = [];
  for (const host of ['one.example','two.example','three.example']) {
    const response = await firefox.send(site(host));
    assert.equal(response.result?.type, 'COMMITTED');
    items.push(response.result.referenceId);
    clock.time += 5;
  }
  const settings = await firefox.send({kind:'PROPOSE_SETTINGS', baseConfigurationRevision:0,
    candidateConfiguration:{...configuration, vaultTiming:{waitMs:15,confirmationWindowMs:60}}});
  assert.equal(settings.result.type,'COMMITTED');
  const batch = {kind:'CONFIRM_SITES', proposalIds:items.slice(0,2)};
  clock.time = 1034;
  assert.notEqual((await firefox.send(batch)).result?.type,'COMMITTED');
  assert.deepEqual(controller.getView().snapshot.policy,policy);
  clock.time = 1045; // third site and settings are now also ready
  const ack = await firefox.send(batch);
  assert.equal(ack.result.type,'COMMITTED');
  const state = (await repository.load()).envelope.snapshot;
  assert.equal(state.policyRevision,1);
  assert.deepEqual(state.policy.whitelist.slice().sort(), ['one.example','root.example','two.example']);
  assert.deepEqual(state.vaultState.changes.map(c=>c.id),[items[2],settings.result.referenceId]);
  assert.deepEqual(state.configuration,configuration);
  assert.notEqual((await firefox.send(batch)).result?.type,'COMMITTED');
  assert.equal(controller.getView().snapshot.policyRevision,1);
});

test('Firefox rejects unsolicited fields, caller-supplied restoration plans and untrusted senders', async t => {
  const { firefox, controller } = await fixture(t);
  for (const cmd of [site('one.example'), {kind:'CONFIRM_SITES',proposalIds:[1,2]},
    {kind:'PROPOSE_SETTINGS', baseConfigurationRevision:0, candidateConfiguration:configuration}]) {
    assert.equal(await firefox.send(cmd,{id:firefox.runtime.id,url:'https://example.net/',frameId:0}),false);
    assert.equal((await firefox.send({...cmd,readyAt:0})).error,'INVALID_COMMAND');
  }
  assert.equal((await firefox.send({kind:'PROPOSE_RESTORE',candidatePolicy:policy,basePolicyRevision:0})).error,'INVALID_COMMAND');
  assert.equal(controller.getView().snapshot.vaultState.nextProposalId,1);
});

test('a managed update excludes a newly conflicting site from the badge and rejects a previously reviewed bulk set', async t => {
  let list = compileManagedBlacklist([]);
  const { firefox, clock, adapter, repository } = await fixture(t, true, { managedBlacklist: () => list });
  const a = (await firefox.send(site('one.example'))).result.referenceId;
  const b = (await firefox.send(site('two.example'))).result.referenceId;
  clock.time += configuration.vaultTiming.waitMs;
  const reviewed = { kind: 'CONFIRM_SITES', proposalIds: [a, b] };
  const initial = adapter.view();
  assert.equal(readyCount(initial.controller.snapshot, clock.time, initial.vaultConflicts), 2);

  await adapter.publishManagedUpdate(async () => {
    list = compileManagedBlacklist(['two.example']);
    return true;
  });
  const { view } = await firefox.send({ kind: 'GET_VIEW' });
  assert.deepEqual(view.vaultConflicts, [b]);
  assert.equal(readyCount(view.controller.snapshot, clock.time, view.vaultConflicts), 1);
  const rows = decisions(view.controller.snapshot, clock.time, view.vaultConflicts, () => undefined);
  assert.deepEqual(rows.map(row => [row.id, row.phase]), [[a, 'ready'], [b, 'conflict']]);
  assert.equal((await firefox.send(reviewed)).result.reason, 'PROPOSAL_CONFLICT');
  const failed = (await repository.load()).envelope.snapshot;
  assert.equal(failed.policyRevision, 0);
  assert.deepEqual(failed.policy, policy);
  assert.deepEqual(failed.vaultState.applied, []);

  const replacement = await firefox.send({ ...site('two.example'), replaceId: b, submissionId: 'updated' });
  assert.equal(replacement.result.type, 'COMMITTED');
  const updated = replacement.view.controller.snapshot.vaultState.changes.at(-1);
  assert.notEqual(updated.id, b);
  assert.deepEqual(updated.managedExceptions, ['two.example']);
  assert.equal(updated.readyAt, clock.time + configuration.vaultTiming.waitMs);
  assert.deepEqual(replacement.view.vaultConflicts, []);
  assert.equal((await firefox.send({ kind: 'CONFIRM_POLICY', proposalId: a })).result.type, 'COMMITTED');
  assert.equal((await firefox.send({ kind: 'CONFIRM_POLICY', proposalId: updated.id })).result.reason, 'NOT_READY');
  clock.time = updated.readyAt;
  assert.equal((await firefox.send({ kind: 'CONFIRM_POLICY', proposalId: updated.id })).result.type, 'COMMITTED');
  const saved = (await repository.load()).envelope.snapshot;
  assert.deepEqual(saved.vaultState.applied.map(c => c.submissionId), ['one-example', 'updated']);
  assert.deepEqual(saved.policy.whitelist, ['root.example', 'one.example', 'two.example']);
});

function vaultPage(t) {
  const { el } = dom(t);
  const commands = [];
  let recoveries = 0;
  const page = initializeVault(el('vault-section'), {
    send: async command => { commands.push(command); return { result: {type:'COMMITTED'} }; },
    label: () => undefined, settled() {}, recover() { recoveries++; },
  });
  return { page, el, commands, recoveries: () => recoveries };
}

test('Vault reserves the empty state for verified data and offers recovery only on failure', async t => {
  const { adapter } = await fixture(t);
  const { page, el, recoveries } = vaultPage(t);
  assert.equal(page.render(null, 1000, false, false, true), 0);
  assert.ok(el('vault-empty').hidden && el('vault-recovery').hidden);
  assert.match(el('vault-unavailable').textContent, /Checking/);
  const view = adapter.view();
  page.render({ ...view, controller: { ...view.controller, status: 'UNAVAILABLE' } }, 1000, false, true, true);
  assert.ok(el('vault-empty').hidden && !el('vault-recovery').hidden);
  el('vault-recovery').click();
  assert.equal(recoveries(), 1);
  page.render(view, 1000, false, true, true);
  assert.ok(!el('vault-empty').hidden && el('vault-recovery').hidden && el('vault-unavailable').hidden);
});

test('bulk pointer selection, focusable controls and announcements remain stable across a newly ready row', async t => {
  const { adapter, firefox, clock } = await fixture(t);
  const ids = [];
  for (const host of ['one.example','two.example','three.example']) {
    ids.push((await firefox.send(site(host))).result.referenceId);
    clock.time += 5;
  }
  const { page, el, commands } = vaultPage(t);
  const view = adapter.view();
  const paint = now => page.render(view, now, false, true, true);
  assert.equal(paint(1035), 2);
  const bulk = el('confirm-sites'), phase = el('vault-phase');
  const original = el('ready-list').children[0], moving = el('waiting-list').children[0];
  const edit = moving.querySelector('.vault-actions').children[1];
  const message = phase.textContent;
  bulk.fire('pointerdown');
  assert.equal(paint(1039), 2);
  assert.equal(phase.textContent, message);
  assert.equal(paint(1040), 3);
  assert.notEqual(phase.textContent, message);
  assert.equal(bulk.textContent, 'Confirm all (2)');
  assert.equal(el('ready-list').children[0], original);
  assert.equal(el('ready-list').children[2].querySelector('.vault-actions').children[1], edit);
  bulk.click();
  bulk.click();
  assert.deepEqual(commands, [{kind:'CONFIRM_SITES', proposalIds:ids.slice(0,2)}]);
  assert.equal(paint(1100), 0);
  assert.ok(el('vault-bulk').hidden && !el('vault-empty').hidden);
});

test('a bulk control that disappears mid-gesture cannot confirm a replacement selection', async t => {
  const { adapter, firefox, clock } = await fixture(t);
  for (const host of ['one.example','two.example','three.example']) {
    await firefox.send(site(host));
    clock.time += 5;
  }
  const { page, el, commands } = vaultPage(t);
  const view = adapter.view(), bulk = el('confirm-sites');
  page.render(view, 1035, false, true, true);
  bulk.fire('pointerdown');
  const replaced = { ...view, vaultConflicts:[1] };
  page.render(replaced, 1036, false, true, true);
  assert.ok(bulk.disabled);
  bulk.fire('blur');
  page.render(replaced, 1040, false, true, true);
  bulk.click();
  assert.deepEqual(commands, []);
  bulk.fire('pointerdown');
  bulk.click();
  assert.deepEqual(commands, [{kind:'CONFIRM_SITES', proposalIds:[2,3]}]);
});
